/*
 * Usage:
 *   npx tsx scripts/enrich-site.ts <url> [--html-file <path>] [--prompts-file <csv|json>] [--out-dir <dir>] [--json]
 *
 * Self-owned local Agent Backend Enrichment & 36-Check Enterprise Parity CLI.
 * Runs deterministic archetype classification (shadow ML), extracts verified facts,
 * scores BigQuery/Semrush/Ahrefs/Cloud-LLM/Local-LLM parity, and optionally writes
 * drop-in backend artifacts (`entity-graph.jsonld`, `llms.txt`, `llms-full.txt`,
 * `llms-chunks.jsonl`, `agent.json`, `api-catalog.json`, `webmcp-tools.js`,
 * `robots.txt`, `edge-fast-path.ts`, `bigquery-warehouse.sql`, `enriched-preview.html`,
 * `client-report.html`, verified `client-report.pdf`, `site-audit-results.sql`,
 * `required-findings.json`, and `required-findings.md`).
 * Pass `--prompts-file` with CSV or JSON reviewer-labelled buyer-prompt answers to
 * score the 25 GEO visibility checkpoints without any paid API call.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { enrichSiteForAgents } from "../api/lib/enterprise/agent-enrichment";
import {
  GeoPromptImportError,
  parseGeoPromptImportText,
  type GeoPromptImportFormat,
  type GeoPromptImportResult,
} from "../api/lib/enterprise/geo-prompt-import";
import type { GeoPromptRunInput } from "../api/lib/enterprise/types";
import { generatePerSiteSql, renderClientReportHtml } from "../api/lib/enterprise/client-report";
import { auditHtmlOffline } from "../api/lib/seo-audit";
import { renderPdfFromHtml } from "./pdf-export";
import { MAX_HTML_BYTES, MAX_ROBOTS_BYTES, probeAiBotAccess, safeFetchText, validatePublicAuditUrl } from "../api/lib/url-guard";

interface CliConfig {
  url: string;
  htmlFile?: string;
  promptsFile?: string;
  outDir?: string;
  asJson: boolean;
  markdownOnly: boolean;
}

function parseArgs(argv: string[]): CliConfig {
  let url = "";
  let htmlFile: string | undefined;
  let promptsFile: string | undefined;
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
    } else if (arg === "--prompts-file") {
      promptsFile = argv[++i];
    } else if (arg === "--out-dir") {
      outDir = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: npx tsx scripts/enrich-site.ts <url> [--html-file <path>] [--prompts-file <csv|json>] [--out-dir <dir>] [--json] [--markdown-only]",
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
  return { url, htmlFile, promptsFile, outDir, asJson, markdownOnly };
}

function promptImportFormatForPath(filePath: string): GeoPromptImportFormat {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".json") return "json";
  if (ext === ".csv") return "csv";
  return "auto";
}

async function loadPromptImport(filePath: string): Promise<GeoPromptImportResult> {
  const content = await readFile(filePath, "utf8");
  try {
    return parseGeoPromptImportText(content, promptImportFormatForPath(filePath));
  } catch (err) {
    if (err instanceof GeoPromptImportError) {
      throw new Error(`${err.message}\nSource: ${filePath}`);
    }
    throw err;
  }
}

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function fetchWithRetry(
  url: string,
  opts: Parameters<typeof safeFetchText>[1],
  attempts = 3,
): ReturnType<typeof safeFetchText> {
  let last!: Awaited<ReturnType<typeof safeFetchText>>;
  for (let i = 0; i < attempts; i += 1) {
    last = await safeFetchText(url, opts);
    if (last.ok && last.status !== null) return last;
    if (i + 1 < attempts) {
      await new Promise((r) => setTimeout(r, 250 * (i + 1)));
    }
  }
  return last;
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  let html = "";
  let robotsTxt: string | undefined;
  let sitemapXml: string | undefined;
  let llmsTxt: string | undefined;
  let headers: Record<string, string> | undefined;
  let ttfbMs: number | undefined;
  let mobileHtml: string | undefined;
  let mobileTtfbMs: number | undefined;
  let botProbes: Awaited<ReturnType<typeof probeAiBotAccess>> | undefined;
  let geoPromptRuns: GeoPromptRunInput[] | undefined;
  let promptImport: GeoPromptImportResult | undefined;

  if (cfg.promptsFile) {
    promptImport = await loadPromptImport(cfg.promptsFile);
    geoPromptRuns = promptImport.runs;
  }

  if (cfg.htmlFile) {
    html = await readFile(cfg.htmlFile, "utf8");
  } else {
    const validation = validatePublicAuditUrl(cfg.url);
    if (!validation.ok || !validation.origin || !validation.url) {
      throw new Error(validation.reason || "Blocked URL.");
    }
    const targetUrl = validation.url.toString();
    const mobileUserAgent =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 WebReadyAG-MobileAudit/1.0";
    const [pageRes, mobilePageRes, robRes, smRes, llmsRes, botProbeRes] = await Promise.all([
      fetchWithRetry(targetUrl, { maxBytes: MAX_HTML_BYTES }),
      fetchWithRetry(targetUrl, { maxBytes: MAX_HTML_BYTES, userAgent: mobileUserAgent }),
      safeFetchText(`${validation.origin}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
      safeFetchText(`${validation.origin}/sitemap.xml`, { maxBytes: MAX_ROBOTS_BYTES * 2 }),
      safeFetchText(`${validation.origin}/llms.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
      probeAiBotAccess(targetUrl),
    ]);
    // Measure warm edge TTFB sequentially (3 lightweight probes after initial fetch)
    // so concurrent TLS/socket contention does not inflate live TTFB variance.
    const warmSamples: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const probe = await safeFetchText(targetUrl, { maxBytes: 4096 });
      if (probe.status !== null && Number.isFinite(probe.ttfbMs)) {
        warmSamples.push(probe.ttfbMs);
      }
    }
    html = pageRes.text;
    headers = pageRes.headers;
    const ttfbSamples =
      warmSamples.length > 0
        ? warmSamples
        : pageRes.status !== null && Number.isFinite(pageRes.ttfbMs)
          ? [pageRes.ttfbMs]
          : [];
    ttfbMs = median(ttfbSamples);
    mobileHtml = mobilePageRes.ok ? mobilePageRes.text : undefined;
    mobileTtfbMs = mobilePageRes.status === null ? undefined : mobilePageRes.ttfbMs;
    robotsTxt = robRes.ok ? robRes.text : undefined;
    sitemapXml = smRes.ok ? smRes.text : undefined;
    llmsTxt = llmsRes.ok ? llmsRes.text : undefined;
    botProbes = botProbeRes;
  }

  const classicReport = auditHtmlOffline({
    url: cfg.url,
    html,
    headers,
    robotsTxt,
    hasLlmsTxt: Boolean(llmsTxt),
    ttfbMs,
  });

  const enrichmentInput = {
    url: cfg.url,
    html,
    headers,
    robotsTxt,
    sitemapXml,
    llmsTxt,
    ttfbMs,
    mobileHtml,
    mobileTtfbMs,
    botProbes,
    geoPromptRuns,
    classicReport,
  };
  const firstPass = enrichSiteForAgents(enrichmentInput);
  const classicReportAfter = auditHtmlOffline({
    url: firstPass.extractedFacts.canonicalUrl,
    html: firstPass.artifacts.enrichedHtmlPreview,
    robotsTxt: firstPass.artifacts.robotsTxt,
    hasLlmsTxt: true,
    ttfbMs,
  });
  const pkg = enrichSiteForAgents({
    ...enrichmentInput,
    classicReportAfter,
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
      writeFile(path.join(outRoot, "site-audit-results.sql"), siteResultsSql, "utf8"),
      writeFile(path.join(outRoot, "checkpoint-graph.json"), pkg.artifacts.checkpointGraphJson, "utf8"),
      writeFile(path.join(outRoot, "agent-checkpoints.csv"), pkg.artifacts.agentCheckpointsCsv, "utf8"),
      writeFile(path.join(outRoot, "agent-runbook.md"), pkg.artifacts.agentRunbookMd, "utf8"),
      writeFile(path.join(outRoot, "required-findings.json"), pkg.artifacts.requiredFindingsJson, "utf8"),
      writeFile(path.join(outRoot, "required-findings.md"), pkg.artifacts.requiredFindingsMd, "utf8"),
      writeFile(path.join(outRoot, "enriched-preview.html"), pkg.artifacts.enrichedHtmlPreview, "utf8"),
      writeFile(htmlReportPath, clientReportHtml, "utf8"),
    ]);
    const pdfRes = await renderPdfFromHtml(htmlReportPath, pdfReportPath);
    if (!pdfRes.ok && pdfRes.browser) {
      throw new Error(`PDF export failed verification: ${pdfRes.error}`);
    }
    if (!cfg.asJson && !cfg.markdownOnly) {
      console.log(
        pdfRes.ok
          ? `- PDF Export: ${pdfReportPath} (via ${pdfRes.browser}, ${pdfRes.bytes} bytes, %PDF- verified)`
          : `- PDF Export: skipped (${pdfRes.error})`,
      );
      console.log(`- Required Findings JSON: ${path.join(outRoot, "required-findings.json")}`);
      console.log(`- Required Findings Markdown: ${path.join(outRoot, "required-findings.md")}`);
      console.log(`- Per-Site SQL: ${path.join(outRoot, "site-audit-results.sql")}`);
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
  if (promptImport) {
    const promptRows = g.rows.filter((r) => r.suite === "geo_prompt_25");
    const count = (status: string) => promptRows.filter((r) => r.status === status).length;
    console.log(
      `- Buyer-Prompt Import: ${promptImport.runs.length} answer(s), ${promptImport.uniquePromptCount} unique prompt(s), ${promptImport.enginesCovered.length} engine(s); GEO checkpoints: ${count("pass")} pass, ${count("warn")} warn, ${count("fail")} fail, ${count("not_applicable")} n/a`,
    );
  }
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
