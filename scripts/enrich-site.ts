/*
 * Usage:
 *   npx tsx scripts/enrich-site.ts <url> [--html-file <path>] [--out-dir <dir>] [--json]
 *
 * Self-owned local Agent Backend Enrichment & 36-Check Enterprise Parity CLI.
 * Runs deterministic archetype classification (shadow ML), extracts verified facts,
 * scores BigQuery/Semrush/Ahrefs/Cloud-LLM/Local-LLM parity, and optionally writes
 * drop-in backend artifacts (`entity-graph.jsonld`, `llms.txt`, `llms-full.txt`,
 * `llms-chunks.jsonl`, `agent.json`, `api-catalog.json`, `webmcp-tools.js`,
 * `robots.txt`, `edge-fast-path.ts`, `bigquery-warehouse.sql`, `enriched-preview.html`).
 */
import { execFile } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { enrichSiteForAgents } from "../api/lib/enterprise/agent-enrichment";
import { generatePerSiteSql, renderClientReportHtml } from "../api/lib/enterprise/client-report";
import { auditHtmlOffline } from "../api/lib/seo-audit";
import { MAX_HTML_BYTES, MAX_ROBOTS_BYTES, safeFetchText, validatePublicAuditUrl } from "../api/lib/url-guard";

const execFileAsync = promisify(execFile);

async function findBrowserBinary(): Promise<string | null> {
  for (const bin of ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"]) {
    try {
      await access(bin);
      return bin;
    } catch {
      // try next
    }
  }
  return null;
}

async function renderPdfFromHtml(htmlPath: string, pdfPath: string): Promise<{ ok: boolean; browser?: string; error?: string }> {
  const browser = await findBrowserBinary();
  if (!browser) {
    return { ok: false, error: "No installed chromium/google-chrome binary found." };
  }
  try {
    await execFileAsync(
      browser,
      [
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        `--print-to-pdf=${pdfPath}`,
        `file://${htmlPath}`,
      ],
      { timeout: 30_000 },
    );
    return { ok: true, browser };
  } catch (err) {
    return { ok: false, browser, error: err instanceof Error ? err.message : String(err) };
  }
}

interface CliConfig {
  url: string;
  htmlFile?: string;
  outDir?: string;
  asJson: boolean;
  markdownOnly: boolean;
}

function parseArgs(argv: string[]): CliConfig {
  let url = "";
  let htmlFile: string | undefined;
  let outDir: string | undefined;
  let asJson = false;
  let markdownOnly = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") {
      asJson = true;
    } else if (arg === "--markdown" || arg === "--markdown-only") {
      markdownOnly = true;
    } else if (arg === "--html-file") {
      htmlFile = argv[++i];
    } else if (arg === "--out-dir") {
      outDir = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: npx tsx scripts/enrich-site.ts <url> [--html-file <path>] [--out-dir <dir>] [--json] [--markdown-only]",
      );
      process.exit(0);
    } else if (!arg.startsWith("-") && !url) {
      url = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  if (!url) {
    throw new Error("A target URL is required. Pass --help for usage.");
  }
  return { url, htmlFile, outDir, asJson, markdownOnly };
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  let html = "";
  let robotsTxt: string | undefined;
  let sitemapXml: string | undefined;
  let llmsTxt: string | undefined;
  let headers: Record<string, string> | undefined;

  if (cfg.htmlFile) {
    html = await readFile(cfg.htmlFile, "utf8");
  } else {
    const validation = validatePublicAuditUrl(cfg.url);
    if (!validation.ok || !validation.origin || !validation.url) {
      throw new Error(validation.reason || "Blocked URL.");
    }
    const [pageRes, robRes, smRes, llmsRes] = await Promise.all([
      safeFetchText(validation.url.toString(), { maxBytes: MAX_HTML_BYTES }),
      safeFetchText(`${validation.origin}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
      safeFetchText(`${validation.origin}/sitemap.xml`, { maxBytes: MAX_ROBOTS_BYTES * 2 }),
      safeFetchText(`${validation.origin}/llms.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
    ]);
    html = pageRes.text;
    headers = pageRes.headers;
    robotsTxt = robRes.ok ? robRes.text : undefined;
    sitemapXml = smRes.ok ? smRes.text : undefined;
    llmsTxt = llmsRes.ok ? llmsRes.text : undefined;
  }

  const classicReport = auditHtmlOffline({
    url: cfg.url,
    html,
    robotsTxt,
    hasLlmsTxt: Boolean(llmsTxt),
  });

  const pkg = enrichSiteForAgents({
    url: cfg.url,
    html,
    headers,
    robotsTxt,
    sitemapXml,
    llmsTxt,
    classicReport,
  });

  if (cfg.outDir) {
    const outRoot = path.resolve(cfg.outDir);
    await mkdir(outRoot, { recursive: true });
    const clientReportHtml = renderClientReportHtml(pkg);
    const siteResultsSql = generatePerSiteSql(pkg);
    const htmlReportPath = path.join(outRoot, "client-report.html");
    const pdfReportPath = path.join(outRoot, "client-report.pdf");
    await Promise.all([
      writeFile(path.join(outRoot, "entity-graph.jsonld"), pkg.artifacts.jsonLdGraph, "utf8"),
      writeFile(path.join(outRoot, "clean-content.md"), pkg.artifacts.cleanContentMd, "utf8"),
      writeFile(path.join(outRoot, "llms.txt"), pkg.artifacts.llmsTxt, "utf8"),
      writeFile(path.join(outRoot, "llms-full.txt"), pkg.artifacts.llmsFullTxt, "utf8"),
      writeFile(path.join(outRoot, "llms-chunks.jsonl"), pkg.artifacts.llmsChunksJsonl, "utf8"),
      writeFile(path.join(outRoot, "agent.json"), pkg.artifacts.agentCardJson, "utf8"),
      writeFile(path.join(outRoot, "api-catalog.json"), pkg.artifacts.apiCatalogJson, "utf8"),
      writeFile(path.join(outRoot, "webmcp-tools.js"), pkg.artifacts.webmcpToolsJs, "utf8"),
      writeFile(path.join(outRoot, "robots.txt"), pkg.artifacts.robotsTxt, "utf8"),
      writeFile(path.join(outRoot, "edge-fast-path.ts"), pkg.artifacts.edgeMiddlewareTs, "utf8"),
      writeFile(path.join(outRoot, "bigquery-warehouse.sql"), pkg.artifacts.bigquerySqlPack, "utf8"),
      writeFile(path.join(outRoot, "site-results.sql"), siteResultsSql, "utf8"),
      writeFile(path.join(outRoot, "checkpoint-graph.json"), pkg.artifacts.checkpointGraphJson, "utf8"),
      writeFile(path.join(outRoot, "agent-checkpoints.csv"), pkg.artifacts.agentCheckpointsCsv, "utf8"),
      writeFile(path.join(outRoot, "agent-runbook.md"), pkg.artifacts.agentRunbookMd, "utf8"),
      writeFile(path.join(outRoot, "enriched-preview.html"), pkg.artifacts.enrichedHtmlPreview, "utf8"),
      writeFile(htmlReportPath, clientReportHtml, "utf8"),
    ]);
    const pdfRes = await renderPdfFromHtml(htmlReportPath, pdfReportPath);
    if (!cfg.asJson && !cfg.markdownOnly) {
      console.log(
        pdfRes.ok
          ? `- PDF Export: ${pdfReportPath} (via ${pdfRes.browser})`
          : `- PDF Export: skipped (${pdfRes.error})`,
      );
    }
  }

  if (cfg.markdownOnly) {
    process.stdout.write(pkg.artifacts.cleanContentMd);
    return;
  }

  if (cfg.asJson) {
    console.log(JSON.stringify(pkg, null, 2));
    return;
  }

  const g = pkg.unifiedGraphBefore;
  const gAfter = pkg.unifiedGraphAfterPreview;
  console.log(
    `Enterprise Parity & Unified ${g.totalCheckpoints}-Checkpoint Enrichment for ${pkg.extractedFacts.canonicalUrl}:`,
  );
  console.log(
    `- Archetype (rule): ${pkg.archetype.ruleArchetype} | Shadow ML (${pkg.archetype.shadow?.modelId ?? "off"}): ${pkg.archetype.shadow?.predictedArchetype ?? "off"} (p=${pkg.archetype.shadow?.topProbability ?? 0})`,
  );
  console.log(
    `- Enterprise Parity Score (53 Checks): ${pkg.parityBefore.overallScore}/100 (${pkg.parityBefore.grade}) -> Post-Enrichment Preview: ${pkg.parityAfterPreview.overallScore}/100 (${pkg.parityAfterPreview.grade})`,
  );
  console.log(
    `- Unified Graph (${g.totalCheckpoints} Checkpoints, ${g.graph.nodeCount} Nodes, cycleFree=${g.cycleFree}): ${g.overallScore}/100 (${g.grade}) -> Preview ${gAfter.overallScore}/100 (${gAfter.grade})`,
  );
  console.log(
    `- 4-Engine Benchmarks (Preview): SEO=${gAfter.engineBenchmarks.seo.score} AEO=${gAfter.engineBenchmarks.aeo.score} GEO=${gAfter.engineBenchmarks.geo.score} AIO=${gAfter.engineBenchmarks.aio.score}`,
  );
  console.log(
    `- Clean Markdown Extraction: ${pkg.cleanMarkdownExtracted.metrics.wordCount} words, ${pkg.cleanMarkdownExtracted.metrics.markdownTokenEstimate} tokens (${pkg.cleanMarkdownExtracted.metrics.tokenSavingsPct}% token savings), ${pkg.cleanMarkdownExtracted.metrics.chunkCount} local-LLM chunks`,
  );
  console.log(
    `- Missing Required Fact Slots (never fabricated): ${pkg.missingRequiredFactSlots.length}`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
