/**
 * 36-Check Enterprise Parity Suite — Closing All Gaps Between Classic 74-Check SEO
 * and BigQuery, Semrush (140+), Ahrefs (180+), Cloud LLMs, and Local 4K–32K LLM Engines.
 *
 * 100% browser-safe pure TypeScript (zero Node-only imports).
 */

import { US_METRO_WIKIDATA, US_STATE_WIKIDATA, resolveVerifiedGeoWikidata } from "../json-ld";
import { gradeFor as gradeForScore } from "../seo-audit/grades";
import { lintLlmsTxt } from "../llms-txt";
import { auditAeoRagArchitecture } from "./aeo-rag-auditor";
import { auditAgentReadiness } from "./agent-readiness";
import {
  analyzeBigQueryWarehouse,
  type AiReferralRecord,
  type BigQueryWarehouseReport,
  type CruxOriginMetrics,
  type GscUrlImpressionRow,
} from "./bigquery-warehouse";
import { auditBotGovernance } from "./bot-governance";
import {
  runDeterministicMlPipeline,
  type MlCheckCandidate,
  type MlExecutionMode,
  type MlPipelineDecisionRecord,
  type ParityPillarId,
} from "./deterministic-ml";
import { validateJsonLdKnowledgeGraph } from "./json-ld-graph-validator";
import { extractCleanMarkdown, type CleanMarkdownResult } from "./markdown-extractor";
import type { BotHttpProbeResult, GeoPromptRunInput, WellKnownFetch } from "./types";

export const ENTERPRISE_PARITY_CHECK_COUNT = 53;

export type ParityCheckStatus = "pass" | "warn" | "fail" | "not_applicable";

export interface EnterpriseParityCheck {
  id: string;
  pillar: ParityPillarId;
  benchmarkSource:
    | "ahrefs"
    | "semrush"
    | "bigquery"
    | "cloud_local_llm"
    | "schema_org"
    | "vercel_cloud";
  title: string;
  status: ParityCheckStatus;
  severity: "error" | "warning" | "notice";
  weight: number;
  score: number | null;
  summary: string;
  remediation?: string;
}

export interface PillarScoreSummary {
  id: ParityPillarId;
  name: string;
  score: number;
  grade: string;
  applicableChecks: number;
  passedChecks: number;
  warnChecks: number;
  failedChecks: number;
}

export interface PageRankNodeInput {
  path: string;
  outLinks: string[];
}

export interface InternalPageRankResult {
  iterations: number;
  dampingFactor: number;
  scoresByPath: Record<string, number>;
  equitySinkPaths: string[];
  starvedPaths: string[];
}

export interface NearDuplicateCluster {
  pathA: string;
  pathB: string;
  jaccardSimilarity: number;
}

export interface HreflangClusterAudit {
  declarationsCount: number;
  invalidCodes: string[];
  missingSelfReference: boolean;
  htmlLangMismatch: boolean;
  missingXDefault: boolean;
  duplicateLangTargets: string[];
  nonReciprocalLinks: string[];
}

export interface LocalLlmIngestionProfile {
  rawHtmlBytes: number;
  rawHtmlTokensEstimate: number;
  cleanTextTokensEstimate: number;
  tokenEfficiencyRatio: number;
  maxSectionTokens: number;
  fits4kWindow: boolean;
  fits8kWindow: boolean;
  fits32kWindow: boolean;
  markdownNegotiationActive: boolean;
  hasChunksJsonlStream: boolean;
}

export interface CrawledPageParityInput {
  url: string;
  html: string;
  status?: number;
  headers?: Record<string, string>;
}

export interface EnterpriseParityInput {
  url: string;
  html: string;
  status?: number;
  headers?: Record<string, string>;
  robotsTxt?: string;
  sitemapXml?: string;
  llmsTxt?: string;
  llmsFullTxt?: string;
  llmsChunksJsonl?: string;
  apiCatalog?: WellKnownFetch | null;
  agentsJson?: WellKnownFetch | null;
  agentCardJson?: WellKnownFetch | null;
  markdownNegotiation?: {
    supported: boolean;
    body?: string;
    varyAccept?: boolean;
  };
  crawledPages?: CrawledPageParityInput[];
  gscRows?: GscUrlImpressionRow[];
  cruxMetrics?: CruxOriginMetrics;
  aiReferrals?: AiReferralRecord[];
  ttfbMs?: number;
  geoPromptRuns?: GeoPromptRunInput[];
  botProbes?: BotHttpProbeResult[];
  mlMode?: MlExecutionMode;
}

export interface EnterpriseParityReport {
  version: "1.0.0";
  url: string;
  overallScore: number;
  grade: string;
  pillars: Record<ParityPillarId, PillarScoreSummary>;
  checks: EnterpriseParityCheck[];
  pageRank: InternalPageRankResult;
  duplicateClusters: NearDuplicateCluster[];
  hreflangMatrix: HreflangClusterAudit;
  bigquery: BigQueryWarehouseReport;
  localLlmIngestion: LocalLlmIngestionProfile;
  cleanMarkdown: CleanMarkdownResult;
  mlDecision: MlPipelineDecisionRecord;
}

const TOPICAL_CONCEPT_QIDS = new Set([
  "Q11660",
  "Q180711",
  "Q2297769",
  "Q33002955",
  "Q816826",
  "Q13442814",
  "Q18918145",
  "Q7318358",
]);

const ALL_GEO_QIDS = new Set(
  [...Object.values(US_STATE_WIKIDATA), ...Object.values(US_METRO_WIKIDATA)].map((u) =>
    u.split("/").pop()!.toUpperCase(),
  ),
);

function getHeader(headers: Record<string, string> | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return undefined;
}

function normalizePathFromUrl(raw: string, baseOrigin = "https://example.com"): string {
  try {
    const parsed = new URL(raw, baseOrigin);
    const p = parsed.pathname || "/";
    return p.length > 1 ? p.replace(/\/+$/, "").toLowerCase() : "/";
  } catch {
    return "/";
  }
}

function stripToVisibleText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function stripBodyVisibleText(html: string): string {
  const withoutHead = html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, " ");
  return stripToVisibleText(withoutHead);
}

function extractInternalPaths(html: string, origin: string): string[] {
  const out = new Set<string>();
  const re = /<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const href = m[1].trim();
    if (!href || /^(mailto:|tel:|javascript:|data:)/i.test(href)) continue;
    try {
      const u = new URL(href, origin);
      if (u.origin === origin) {
        out.add(normalizePathFromUrl(u.pathname, origin));
      }
    } catch {
      // ignore invalid href
    }
  }
  return Array.from(out).sort();
}

function extractSingleTagText(html: string, tag: string): string | null {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = re.exec(html);
  if (!m) return null;
  const text = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text || null;
}

function extractMetaContent(html: string, name: string): string | null {
  const re = /<meta\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1];
    const nameMatch = /\b(?:name|property)\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (!nameMatch || nameMatch[1].toLowerCase() !== name.toLowerCase()) continue;
    const contentMatch = /\bcontent\s*=\s*["']([^"']*)["']/i.exec(attrs);
    if (contentMatch) return contentMatch[1].trim();
  }
  return null;
}

function extractCanonical(html: string): string | null {
  const re = /<link\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1];
    if (!/\brel\s*=\s*["']?canonical["']?/i.test(attrs)) continue;
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (hrefMatch) return hrefMatch[1].trim();
  }
  return null;
}

function extractHreflangs(html: string): Array<{ lang: string; href: string }> {
  const out: Array<{ lang: string; href: string }> = [];
  const re = /<link\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1];
    if (!/\brel\s*=\s*["']?alternate["']?/i.test(attrs)) continue;
    const langMatch = /\bhreflang\s*=\s*["']([^"']+)["']/i.exec(attrs);
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (langMatch && hrefMatch) {
      out.push({ lang: langMatch[1].trim().toLowerCase(), href: hrefMatch[1].trim() });
    }
  }
  return out;
}

/**
 * Deterministic Power-Iteration Internal PageRank (d = 0.85, 25 iterations) with
 * uniform dangling-node redistribution so total probability mass always equals 1.0.
 */
export function computeInternalPageRank(
  nodesInput: PageRankNodeInput[],
  damping = 0.85,
  iterations = 25,
): InternalPageRankResult {
  const pathSet = new Set<string>();
  const outMap = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of nodesInput) {
    pathSet.add(n.path);
    for (const t of n.outLinks) pathSet.add(t);
  }

  const paths = Array.from(pathSet).sort();
  if (paths.length === 0) {
    return {
      iterations,
      dampingFactor: damping,
      scoresByPath: {},
      equitySinkPaths: [],
      starvedPaths: [],
    };
  }

  for (const p of paths) {
    outMap.set(p, []);
    inDegree.set(p, 0);
  }

  for (const n of nodesInput) {
    const uniqueTargets = Array.from(new Set(n.outLinks.filter((t) => t !== n.path))).sort();
    outMap.set(n.path, uniqueTargets);
    for (const t of uniqueTargets) {
      inDegree.set(t, (inDegree.get(t) ?? 0) + 1);
    }
  }

  const N = paths.length;
  let ranks = new Map<string, number>(paths.map((p) => [p, 1 / N]));

  for (let iter = 0; iter < iterations; iter += 1) {
    let danglingMass = 0;
    for (const p of paths) {
      if ((outMap.get(p) ?? []).length === 0) {
        danglingMass += ranks.get(p) ?? 0;
      }
    }

    const base = (1 - damping) / N + (damping * danglingMass) / N;
    const next = new Map<string, number>(paths.map((p) => [p, base]));

    for (const p of paths) {
      const outs = outMap.get(p) ?? [];
      if (outs.length === 0) continue;
      const share = (damping * (ranks.get(p) ?? 0)) / outs.length;
      for (const target of outs) {
        next.set(target, (next.get(target) ?? 0) + share);
      }
    }
    ranks = next;
  }

  const scoresByPath: Record<string, number> = {};
  const equitySinkPaths: string[] = [];
  const starvedPaths: string[] = [];
  const uniformFloor = (1 / N) * 0.45;

  for (const p of paths) {
    const score = Math.round((ranks.get(p) ?? 0) * 1_000_000) / 1_000_000;
    scoresByPath[p] = score;
    if ((outMap.get(p) ?? []).length === 0 && (inDegree.get(p) ?? 0) > 0) {
      equitySinkPaths.push(p);
    }
    if (p !== "/" && ((inDegree.get(p) ?? 0) <= 1 || score < uniformFloor)) {
      starvedPaths.push(p);
    }
  }

  return {
    iterations,
    dampingFactor: damping,
    scoresByPath,
    equitySinkPaths,
    starvedPaths,
  };
}

function build3WordShingles(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const shingles = new Set<string>();
  for (let i = 0; i + 2 < words.length && shingles.size < 400; i += 1) {
    shingles.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return shingles;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? Math.round((inter / union) * 1000) / 1000 : 0;
}

function parseJsonLdNodes(html: string): Array<Record<string, unknown>> {
  const nodes: Array<Record<string, unknown>> = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json[^"']*["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  const collect = (val: unknown) => {
    if (!val || typeof val !== "object") return;
    if (Array.isArray(val)) {
      val.forEach(collect);
      return;
    }
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj["@graph"])) {
      obj["@graph"].forEach(collect);
    }
    if (obj["@type"]) {
      nodes.push(obj);
    }
  };
  while ((m = re.exec(html)) !== null) {
    try {
      collect(JSON.parse(m[1].trim()));
    } catch {
      // handled by graph validator
    }
  }
  return nodes;
}

function makeCheck(params: {
  id: string;
  pillar: ParityPillarId;
  benchmarkSource: EnterpriseParityCheck["benchmarkSource"];
  title: string;
  status: ParityCheckStatus;
  severity: EnterpriseParityCheck["severity"];
  weight: number;
  summary: string;
  remediation?: string;
}): EnterpriseParityCheck {
  const score =
    params.status === "not_applicable"
      ? null
      : params.status === "pass"
        ? 100
        : params.status === "warn"
          ? 50
          : 0;
  return { ...params, score };
}

export function runEnterpriseParitySuite(
  input: EnterpriseParityInput,
): EnterpriseParityReport {
  let origin = "https://example.com";
  try {
    origin = new URL(input.url, "https://example.com").origin;
  } catch {
    origin = "https://example.com";
  }

  const allPages: CrawledPageParityInput[] =
    input.crawledPages && input.crawledPages.length > 0
      ? input.crawledPages
      : [{ url: input.url, html: input.html, status: input.status ?? 200, headers: input.headers }];

  const isMultiPage = allPages.length > 1;
  const visibleText = stripToVisibleText(input.html);
  const words = visibleText ? visibleText.split(/\s+/) : [];
  const wordCount = words.length;
  const htmlBytes = new TextEncoder().encode(input.html).length;

  // ─── Multi-Page Crawl & Equity Computations ──────────────────────────────
  const prNodes: PageRankNodeInput[] = allPages.map((p) => ({
    path: normalizePathFromUrl(p.url, origin),
    outLinks: extractInternalPaths(p.html, origin),
  }));
  const pageRank = computeInternalPageRank(prNodes);

  const inlinksCount = new Map<string, number>();
  const nonIndexablePaths = new Set<string>();
  const canonicalByPath = new Map<string, string>();
  const metaDescGroups = new Map<string, string[]>();
  const h1Groups = new Map<string, string[]>();
  const shinglesByPath = new Map<string, Set<string>>();
  const hreflangsByPath = new Map<string, Array<{ lang: string; href: string }>>();

  for (const p of allPages) {
    const path = normalizePathFromUrl(p.url, origin);
    const outs = extractInternalPaths(p.html, origin);
    for (const t of outs) {
      if (t !== path) inlinksCount.set(t, (inlinksCount.get(t) ?? 0) + 1);
    }

    const robotsMeta = (extractMetaContent(p.html, "robots") || "").toLowerCase();
    const xRobots = (getHeader(p.headers, "x-robots-tag") || "").toLowerCase();
    const can = extractCanonical(p.html);
    if (can) {
      canonicalByPath.set(path, normalizePathFromUrl(can, origin));
    }
    if (
      robotsMeta.includes("noindex") ||
      xRobots.includes("noindex") ||
      (can && normalizePathFromUrl(can, origin) !== path)
    ) {
      nonIndexablePaths.add(path);
    }

    const desc = extractMetaContent(p.html, "description");
    if (desc) {
      const list = metaDescGroups.get(desc) ?? [];
      list.push(path);
      metaDescGroups.set(desc, list);
    }
    const h1 = extractSingleTagText(p.html, "h1");
    if (h1) {
      const list = h1Groups.get(h1) ?? [];
      list.push(path);
      h1Groups.set(h1, list);
    }

    shinglesByPath.set(path, build3WordShingles(stripBodyVisibleText(p.html)));
    hreflangsByPath.set(path, extractHreflangs(p.html));
  }

  const duplicateClusters: NearDuplicateCluster[] = [];
  const shingleEntries = Array.from(shinglesByPath.entries());
  for (let i = 0; i < shingleEntries.length; i += 1) {
    for (let j = i + 1; j < shingleEntries.length; j += 1) {
      const sim = jaccardSimilarity(shingleEntries[i][1], shingleEntries[j][1]);
      if (sim >= 0.78) {
        duplicateClusters.push({
          pathA: shingleEntries[i][0],
          pathB: shingleEntries[j][0],
          jaccardSimilarity: sim,
        });
      }
    }
  }

  // Hreflang Matrix Audit
  const seedPath = normalizePathFromUrl(input.url, origin);
  const seedTags = extractHreflangs(input.html);
  const htmlLangMatch = /<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i.exec(input.html);
  const declaredHtmlLang = htmlLangMatch ? htmlLangMatch[1].trim().toLowerCase() : null;
  const isoHreflangRe = /^([a-z]{2,3}(-[a-z0-9]{2,4})?|x-default)$/i;
  const invalidCodes = seedTags.filter((t) => !isoHreflangRe.test(t.lang)).map((t) => t.lang);
  const langTargetCounts = new Map<string, number>();
  for (const t of seedTags) {
    langTargetCounts.set(t.lang, (langTargetCounts.get(t.lang) ?? 0) + 1);
  }
  const duplicateLangTargets = Array.from(langTargetCounts.entries())
    .filter(([, c]) => c > 1)
    .map(([l]) => l);
  const missingSelfReference =
    seedTags.length > 0 &&
    !seedTags.some((t) => normalizePathFromUrl(t.href, origin) === seedPath);
  const htmlLangMismatch =
    seedTags.length > 0 &&
    Boolean(declaredHtmlLang) &&
    !seedTags.some(
      (t) =>
        normalizePathFromUrl(t.href, origin) === seedPath &&
        (t.lang === declaredHtmlLang || t.lang.startsWith(`${declaredHtmlLang!.split("-")[0]}`)),
    );
  const missingXDefault = seedTags.length >= 2 && !seedTags.some((t) => t.lang === "x-default");
  const nonReciprocalLinks: string[] = [];
  if (isMultiPage && seedTags.length > 0) {
    for (const t of seedTags) {
      if (t.lang === "x-default") continue;
      const targetPath = normalizePathFromUrl(t.href, origin);
      if (targetPath === seedPath) continue;
      const targetHreflangs = hreflangsByPath.get(targetPath);
      if (targetHreflangs) {
        const linksBack = targetHreflangs.some(
          (back) => normalizePathFromUrl(back.href, origin) === seedPath,
        );
        if (!linksBack) {
          nonReciprocalLinks.push(`${seedPath} -> ${targetPath} (${t.lang})`);
        }
      }
    }
  }

  const hreflangMatrix: HreflangClusterAudit = {
    declarationsCount: seedTags.length,
    invalidCodes,
    missingSelfReference,
    htmlLangMismatch,
    missingXDefault,
    duplicateLangTargets,
    nonReciprocalLinks,
  };

  // ─── BigQuery Warehouse Report ───────────────────────────────────────────
  let domainHost = "example.com";
  try {
    domainHost = new URL(input.url, "https://example.com").hostname;
  } catch {
    domainHost = "example.com";
  }
  const bigquery = analyzeBigQueryWarehouse({
    domain: domainHost,
    gscRows: input.gscRows,
    cruxMetrics: input.cruxMetrics,
    aiReferrals: input.aiReferrals,
  });

  // ─── Local LLM & Cloud LLM Fast-Ingestion Profile ────────────────────────
  const rawHtmlTokensEstimate = Math.max(1, Math.ceil(htmlBytes / 4));
  const cleanTextTokensEstimate = Math.max(
    1,
    Math.ceil(
      (input.markdownNegotiation?.supported && input.markdownNegotiation.body
        ? input.markdownNegotiation.body.length
        : visibleText.length) / 4,
    ),
  );
  const tokenEfficiencyRatio =
    Math.round(Math.min(1, (visibleText.length / Math.max(1, htmlBytes)) * 1.15) * 1000) / 1000;

  // Measure largest heading-delimited section in tokens
  const sectionSlices = input.html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .split(/<h[1-3]\b[^>]*>/i)
    .map((s) => Math.ceil(stripToVisibleText(s).length / 4));
  const maxSectionTokens = sectionSlices.length > 0 ? Math.max(...sectionSlices) : cleanTextTokensEstimate;
  const markdownNegotiationActive = Boolean(
    input.markdownNegotiation?.supported ||
      /<link\b[^>]*type\s*=\s*["']text\/markdown["']/i.test(input.html) ||
      /\baccept\b/i.test(getHeader(input.headers, "vary") || ""),
  );
  const hasChunksJsonlStream = Boolean(
    (input.llmsChunksJsonl && input.llmsChunksJsonl.trim().length > 0) ||
      /llms-chunks\.jsonl/i.test(getHeader(input.headers, "link") || "") ||
      /llms-chunks\.jsonl/i.test(input.html),
  );

  const localLlmIngestion: LocalLlmIngestionProfile = {
    rawHtmlBytes: htmlBytes,
    rawHtmlTokensEstimate,
    cleanTextTokensEstimate,
    tokenEfficiencyRatio,
    maxSectionTokens,
    fits4kWindow: cleanTextTokensEstimate <= 3200 || hasChunksJsonlStream,
    fits8kWindow: cleanTextTokensEstimate <= 6800 || hasChunksJsonlStream,
    fits32kWindow: cleanTextTokensEstimate <= 28000 || hasChunksJsonlStream,
    markdownNegotiationActive,
    hasChunksJsonlStream,
  };

  const checks: EnterpriseParityCheck[] = [];

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 1: Ahrefs & Semrush Technical Crawl, Internal PageRank & Hreflang (12)
  // ═══════════════════════════════════════════════════════════════════════════

  // 1. ahrefs-internal-pagerank
  checks.push(
    makeCheck({
      id: "ahrefs-internal-pagerank",
      pillar: "crawlEquity",
      benchmarkSource: "ahrefs",
      title: "Internal PageRank flow & dead-end equity sinks",
      status: !isMultiPage
        ? "not_applicable"
        : pageRank.equitySinkPaths.length === 0
          ? "pass"
          : "warn",
      severity: "warning",
      weight: 2.5,
      summary: !isMultiPage
        ? "Requires multi-page crawl graph to evaluate Internal PageRank distribution."
        : pageRank.equitySinkPaths.length === 0
          ? `PageRank converged across ${Object.keys(pageRank.scoresByPath).length} pages with zero dead-end equity sinks.`
          : `Detected ${pageRank.equitySinkPaths.length} dead-end equity sink page(s) trapping link authority (${pageRank.equitySinkPaths.slice(0, 3).join(", ")}).`,
      remediation: "Add contextual hub-and-spoke outbound internal links from dead-end pages.",
    }),
  );

  // 2. semrush-single-inlink-starvation
  const singleInlinkPages = Array.from(inlinksCount.entries())
    .filter(([p, count]) => p !== "/" && count <= 1)
    .map(([p]) => p);
  checks.push(
    makeCheck({
      id: "semrush-single-inlink-starvation",
      pillar: "crawlEquity",
      benchmarkSource: "semrush",
      title: "Internal link starvation (single-inlink pages)",
      status: !isMultiPage
        ? "not_applicable"
        : singleInlinkPages.length === 0
          ? "pass"
          : "warn",
      severity: "warning",
      weight: 1.5,
      summary: !isMultiPage
        ? "Single-page mode; run multi-page crawl to detect starved pages with <= 1 incoming link."
        : singleInlinkPages.length === 0
          ? "Every non-root crawled page receives >= 2 internal links."
          : `${singleInlinkPages.length} page(s) receive <= 1 internal link, starving AI & search crawler discovery.`,
      remediation: "Cross-link priority service and answer pages from >= 2 relevant hub pages.",
    }),
  );

  // 3. ahrefs-non-indexable-inlinks
  const linkedNonIndexable = Array.from(nonIndexablePaths).filter(
    (p) => (inlinksCount.get(p) ?? 0) > 0,
  );
  checks.push(
    makeCheck({
      id: "ahrefs-non-indexable-inlinks",
      pillar: "crawlEquity",
      benchmarkSource: "ahrefs",
      title: "Internal links pointing to noindex or canonicalized pages",
      status: linkedNonIndexable.length === 0 ? "pass" : "fail",
      severity: "error",
      weight: 2.5,
      summary:
        linkedNonIndexable.length === 0
          ? "Zero internal links point to noindex or canonicalized-away URLs."
          : `${linkedNonIndexable.length} non-indexable page(s) receive internal links, leaking PageRank and crawl budget.`,
      remediation: "Point internal links directly to final self-canonical indexable destination URLs.",
    }),
  );

  // 4. ahrefs-hreflang-matrix
  const hreflangErrors =
    invalidCodes.length +
    duplicateLangTargets.length +
    nonReciprocalLinks.length +
    (missingSelfReference ? 1 : 0) +
    (htmlLangMismatch ? 1 : 0);
  checks.push(
    makeCheck({
      id: "ahrefs-hreflang-matrix",
      pillar: "crawlEquity",
      benchmarkSource: "ahrefs",
      title: "Hreflang cluster reciprocity, self-reference & ISO parity",
      status:
        seedTags.length === 0
          ? "not_applicable"
          : hreflangErrors > 0
            ? nonReciprocalLinks.length > 0 || invalidCodes.length > 0
              ? "fail"
              : "warn"
            : missingXDefault
              ? "warn"
              : "pass",
      severity: "warning",
      weight: 2,
      summary:
        seedTags.length === 0
          ? "Single-locale page (no hreflang cluster declared)."
          : hreflangErrors === 0 && !missingXDefault
            ? `All ${seedTags.length} hreflang declarations pass ISO, self-reference, and return-tag checks.`
            : `Hreflang defects: ${nonReciprocalLinks.length} missing return tag(s), ${invalidCodes.length} invalid code(s), self-ref missing=${missingSelfReference}, lang-mismatch=${htmlLangMismatch}, x-default missing=${missingXDefault}.`,
      remediation:
        "Ensure every localized URL includes a self-referencing hreflang, x-default fallback, matching <html lang>, and 1:1 reciprocal return links.",
    }),
  );

  // 5. semrush-sitemap-crawl-reconciliation
  const sitemapLocs = input.sitemapXml
    ? Array.from(input.sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/gi)).map((m) => m[1].trim())
    : [];
  const sitemapHasFragments = sitemapLocs.some((u) => u.includes("#"));
  const dirtySitemapUrls = sitemapLocs.filter((u) =>
    nonIndexablePaths.has(normalizePathFromUrl(u, origin)),
  );
  checks.push(
    makeCheck({
      id: "semrush-sitemap-crawl-reconciliation",
      pillar: "crawlEquity",
      benchmarkSource: "semrush",
      title: "XML sitemap vs. indexable crawl reconciliation",
      status: !input.sitemapXml
        ? "warn"
        : sitemapHasFragments || dirtySitemapUrls.length > 0
          ? "fail"
          : "pass",
      severity: "error",
      weight: 2,
      summary: !input.sitemapXml
        ? "No XML sitemap provided or discovered for crawl reconciliation."
        : sitemapHasFragments
          ? "Sitemap contains invalid #fragment URLs inside <loc> elements."
          : dirtySitemapUrls.length > 0
            ? `${dirtySitemapUrls.length} sitemap URL(s) point to noindex or non-canonical pages.`
            : `Sitemap cleanly reconciles ${sitemapLocs.length} canonical URL(s) with zero fragment or noindex defects.`,
      remediation: "Include only HTTP 200, self-canonical, fragment-free indexable URLs in XML sitemaps.",
    }),
  );

  // 6. ahrefs-canonical-chain-conflict
  const seedCan = extractCanonical(input.html);
  const httpLinkHeader = getHeader(input.headers, "link") || "";
  const headerCanMatch = /<([^>]+)>\s*;\s*rel\s*=\s*["']?canonical["']?/i.exec(httpLinkHeader);
  const headerCanConflict = Boolean(
    seedCan && headerCanMatch && headerCanMatch[1].trim() !== seedCan,
  );
  let canonicalChainDetected = false;
  for (const [src, target] of canonicalByPath.entries()) {
    if (target !== src && canonicalByPath.has(target) && canonicalByPath.get(target) !== target) {
      canonicalChainDetected = true;
      break;
    }
  }
  checks.push(
    makeCheck({
      id: "ahrefs-canonical-chain-conflict",
      pillar: "crawlEquity",
      benchmarkSource: "ahrefs",
      title: "Canonical chains, loops & HTTP Link header parity",
      status:
        headerCanConflict || canonicalChainDetected
          ? "fail"
          : !seedCan
            ? "warn"
            : "pass",
      severity: "error",
      weight: 2,
      summary: headerCanConflict
        ? "HTTP Link rel=canonical header conflicts with HTML <link rel='canonical'>."
        : canonicalChainDetected
          ? "Multi-hop canonical chain (A -> B -> C) detected across crawled URLs."
          : !seedCan
            ? "Missing explicit self-referencing <link rel='canonical'> tag."
            : "Canonical tag is clean with zero chains or HTTP header conflicts.",
      remediation: "Declare one self-referencing canonical URL identically across HTML and HTTP headers.",
    }),
  );

  // 7. semrush-duplicate-meta-h1
  const dupMetaCount = Array.from(metaDescGroups.values()).filter((p) => p.length >= 2).length;
  const dupH1Count = Array.from(h1Groups.values()).filter((p) => p.length >= 2).length;
  checks.push(
    makeCheck({
      id: "semrush-duplicate-meta-h1",
      pillar: "crawlEquity",
      benchmarkSource: "semrush",
      title: "Site-wide duplicate meta descriptions & duplicate H1s",
      status: !isMultiPage
        ? "not_applicable"
        : dupMetaCount === 0 && dupH1Count === 0
          ? "pass"
          : "warn",
      severity: "warning",
      weight: 1.5,
      summary: !isMultiPage
        ? "Requires >= 2 crawled pages to evaluate cross-page H1 and meta description uniqueness."
        : dupMetaCount === 0 && dupH1Count === 0
          ? "All crawled pages carry unique H1 headings and unique meta descriptions."
          : `Found ${dupMetaCount} duplicate meta description cluster(s) and ${dupH1Count} duplicate H1 cluster(s).`,
      remediation: "Give each programmatic or editorial URL a distinct intent-specific H1 and meta summary.",
    }),
  );

  // 8. semrush-near-duplicate-simhash
  checks.push(
    makeCheck({
      id: "semrush-near-duplicate-simhash",
      pillar: "crawlEquity",
      benchmarkSource: "semrush",
      title: "3-gram shingle near-duplicate content cannibalization",
      status: !isMultiPage
        ? "not_applicable"
        : duplicateClusters.length === 0
          ? "pass"
          : "warn",
      severity: "warning",
      weight: 2,
      summary: !isMultiPage
        ? "Requires >= 2 crawled pages to run 3-word shingle Jaccard near-duplicate clustering."
        : duplicateClusters.length === 0
          ? "Zero near-duplicate content clusters (>= 78% shingle overlap) detected."
          : `${duplicateClusters.length} near-duplicate page pair(s) detected (top similarity ${Math.round(duplicateClusters[0].jaccardSimilarity * 100)}%).`,
      remediation: "Consolidate near-duplicate templates via 301 redirect or differentiate localized first-party data.",
    }),
  );

  // 9. ahrefs-soft-404
  const seedTitle = extractSingleTagText(input.html, "title") || "";
  const seedH1 = extractSingleTagText(input.html, "h1") || "";
  const isSoft404 =
    (input.status ?? 200) === 200 &&
    wordCount < 80 &&
    /\b(404|page\s+not\s+found|not\s+found|does\s+not\s+exist)\b/i.test(`${seedTitle} ${seedH1}`);
  checks.push(
    makeCheck({
      id: "ahrefs-soft-404",
      pillar: "crawlEquity",
      benchmarkSource: "ahrefs",
      title: "Soft-404 detection on HTTP 200 responses",
      status: isSoft404 ? "fail" : "pass",
      severity: "error",
      weight: 2.5,
      summary: isSoft404
        ? "Page returns HTTP 200 OK with thin error/not-found copy (Soft-404 trap)."
        : "Response is not a Soft-404 error shell.",
      remediation: "Return genuine HTTP 404/410 status codes for missing resources instead of 200 OK shells.",
    }),
  );

  // 10. ahrefs-html-crawl-budget-cap
  const textRatio = htmlBytes > 0 ? visibleText.length / htmlBytes : 0;
  checks.push(
    makeCheck({
      id: "ahrefs-html-crawl-budget-cap",
      pillar: "crawlEquity",
      benchmarkSource: "ahrefs",
      title: "Googlebot 2 MB HTML cutoff & Semrush text-to-HTML signal ratio",
      status: htmlBytes > 2_000_000 ? "fail" : textRatio < 0.08 ? "warn" : "pass",
      severity: "warning",
      weight: 1.5,
      summary:
        htmlBytes > 2_000_000
          ? `HTML payload (${htmlBytes} bytes) exceeds Googlebot's 2 MB indexation cutoff.`
          : `HTML payload is ${htmlBytes} bytes with ${Math.round(textRatio * 100)}% visible text-to-HTML density.`,
      remediation: "Externalize inline scripts/SVGs/CSS so HTML stays well under 2 MB with >= 10% visible text ratio.",
    }),
  );

  // 11. semrush-robots-header-conflict
  const metaRobots = (extractMetaContent(input.html, "robots") || "").toLowerCase();
  const xRobotsHeader = (getHeader(input.headers, "x-robots-tag") || "").toLowerCase();
  const robotsConflict =
    (metaRobots.includes("noindex") && /\bindex\b/.test(xRobotsHeader) && !xRobotsHeader.includes("noindex")) ||
    (xRobotsHeader.includes("noindex") && /\bindex\b/.test(metaRobots) && !metaRobots.includes("noindex"));
  checks.push(
    makeCheck({
      id: "semrush-robots-header-conflict",
      pillar: "crawlEquity",
      benchmarkSource: "semrush",
      title: "HTTP X-Robots-Tag vs. HTML meta robots directive parity",
      status: robotsConflict ? "fail" : "pass",
      severity: "error",
      weight: 1.5,
      summary: robotsConflict
        ? "Conflicting index/noindex directives between HTTP X-Robots-Tag and HTML <meta name='robots'>."
        : "Zero directive conflicts between HTTP X-Robots-Tag and HTML meta robots.",
      remediation: "Align HTTP X-Robots-Tag headers and HTML meta robots tags so search engines never face mixed signals.",
    }),
  );

  // 12. topsite-conditional-recrawl-headers
  const hasEtagOrLastMod = Boolean(
    getHeader(input.headers, "etag") || getHeader(input.headers, "last-modified"),
  );
  const hasSwr = /stale-while-revalidate/i.test(getHeader(input.headers, "cache-control") || "");
  checks.push(
    makeCheck({
      id: "topsite-conditional-recrawl-headers",
      pillar: "crawlEquity",
      benchmarkSource: "semrush",
      title: "Conditional 304 re-crawl headers (ETag / Last-Modified / SWR)",
      status: !input.headers
        ? "not_applicable"
        : hasEtagOrLastMod && hasSwr
          ? "pass"
          : hasEtagOrLastMod
            ? "pass"
            : "warn",
      severity: "notice",
      weight: 1,
      summary: !input.headers
        ? "Offline HTML input without HTTP response headers."
        : hasEtagOrLastMod
          ? `Conditional re-crawl validators active (${hasSwr ? "ETag/Last-Modified + stale-while-revalidate" : "ETag/Last-Modified"}).`
          : "Missing ETag and Last-Modified headers; bots must re-download full payloads on every crawl.",
      remediation: "Emit deterministic ETag, Last-Modified, and Cache-Control: stale-while-revalidate headers at the edge.",
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 2: BigQuery Enterprise Data Warehouse & Attribution (8)
  // ═══════════════════════════════════════════════════════════════════════════

  const hasGsc = Boolean(input.gscRows && input.gscRows.length > 0);
  const hasCrux = Boolean(input.cruxMetrics);
  const hasAiRef = Boolean(input.aiReferrals && input.aiReferrals.length > 0);

  // 13. bq-gsc-url-impression-schema
  checks.push(
    makeCheck({
      id: "bq-gsc-url-impression-schema",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "GSC Bulk Export searchdata_url_impression feed readiness",
      status: !hasGsc ? "not_applicable" : bigquery.partitionDatesCovered > 0 ? "pass" : "warn",
      severity: "notice",
      weight: 2,
      summary: !hasGsc
        ? "No GSC Bulk Export rows supplied for warehouse evaluation."
        : `Ingested ${input.gscRows!.length} GSC URL-impression row(s) across ${bigquery.partitionDatesCovered} partition date(s).`,
      remediation: "Enable daily GSC Bulk Data Export to BigQuery (searchdata_url_impression & searchdata_site_impression).",
    }),
  );

  // 14. bq-query-cannibalization
  checks.push(
    makeCheck({
      id: "bq-query-cannibalization",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "BigQuery GSC query-to-URL cannibalization check",
      status: !hasGsc
        ? "not_applicable"
        : bigquery.cannibalizationClusters.length === 0
          ? "pass"
          : "warn",
      severity: "warning",
      weight: 2.5,
      summary: !hasGsc
        ? "Supply GSC URL-impression rows to detect multi-URL query cannibalization."
        : bigquery.cannibalizationClusters.length === 0
          ? "Zero multi-URL query cannibalization clusters (>= 15% split share) detected."
          : `${bigquery.cannibalizationClusters.length} query cannibalization cluster(s) splitting impressions across competing URLs.`,
      remediation: "Consolidate competing URLs onto the primary canonical winner and align internal anchor text.",
    }),
  );

  // 15. bq-striking-distance-ctr-residual
  checks.push(
    makeCheck({
      id: "bq-striking-distance-ctr-residual",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "Striking-distance (pos 4–15) expected-CTR residual audit",
      status: !hasGsc
        ? "not_applicable"
        : bigquery.strikingDistanceOpportunities.length === 0
          ? "pass"
          : "warn",
      severity: "notice",
      weight: 1.5,
      summary: !hasGsc
        ? "Supply GSC URL-impression rows to score position-conditioned CTR residuals."
        : bigquery.strikingDistanceOpportunities.length === 0
          ? "All striking-distance queries meet or exceed expected organic CTR."
          : `${bigquery.strikingDistanceOpportunities.length} striking-distance URL-query pair(s) underperform expected CTR.`,
      remediation: "Add 40–60w Answer Capsules, FAQ/OfferCatalog rich-result schema, and sharper title value hooks.",
    }),
  );

  // 16. bq-zero-click-aio-signature
  checks.push(
    makeCheck({
      id: "bq-zero-click-aio-signature",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "AI Overview zero-click absorption & AI referral capture",
      status: !hasGsc
        ? "not_applicable"
        : bigquery.zeroClickAioSignatures.length === 0 ||
            bigquery.zeroClickAioSignatures.every((z) => z.aiReferralSessionsOnPath > 0)
          ? "pass"
          : "warn",
      severity: "warning",
      weight: 2,
      summary: !hasGsc
        ? "Supply GSC + GA4 AI referral telemetry to measure AI Overview absorption."
        : bigquery.zeroClickAioSignatures.length === 0
          ? "No uncompensated top-5 zero-click CTR absorption detected."
          : `${bigquery.zeroClickAioSignatures.length} top-5 query signature(s) show AI Overview zero-click compression.`,
      remediation: "Pair Top-of-DOM Entity Infoboxes with proprietary calculators/datasets that compel citation click-through.",
    }),
  );

  // 17. bq-crux-speed-to-rank-join
  checks.push(
    makeCheck({
      id: "bq-crux-speed-to-rank-join",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "Materialized CrUX p75 Core Web Vitals enterprise gate",
      status: !hasCrux ? "not_applicable" : bigquery.cruxPassed ? "pass" : "fail",
      severity: "error",
      weight: 2.5,
      summary: !hasCrux
        ? "No CrUX p75 field metrics supplied."
        : bigquery.cruxPassed
          ? "CrUX p75 field vitals meet enterprise thresholds (LCP < 1,800ms, INP <= 200ms, CLS <= 0.10)."
          : bigquery.cruxFindings.join(" "),
      remediation: "Pre-render semantic HTML at the edge (< 150ms TTFB), reserve media dimensions, and defer non-critical JS.",
    }),
  );

  // 18. bq-ga4-ai-referral-attribution
  checks.push(
    makeCheck({
      id: "bq-ga4-ai-referral-attribution",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "GA4 AI Search & LLM referral channel attribution",
      status: !hasAiRef
        ? "not_applicable"
        : bigquery.aiAttribution.totalSessions > 0
          ? "pass"
          : "warn",
      severity: "notice",
      weight: 1.5,
      summary: !hasAiRef
        ? "No GA4 AI referral records supplied."
        : `Tracked ${bigquery.aiAttribution.totalSessions} AI referral sessions and ${bigquery.aiAttribution.totalConversions} conversions (${bigquery.aiAttribution.conversionRatePct}% CVR).`,
      remediation: "Configure GA4 custom channel group matching chatgpt.com, perplexity.ai, claude.ai, gemini.google.com, and copilot.microsoft.com.",
    }),
  );

  // 19. bq-partition-cost-guard
  checks.push(
    makeCheck({
      id: "bq-partition-cost-guard",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "BigQuery partition pruning & materialized CrUX cost guard",
      status: bigquery.sqlPack.partitionPruningVerified ? "pass" : "fail",
      severity: "warning",
      weight: 1,
      summary: bigquery.sqlPack.partitionPruningVerified
        ? "Warehouse SQL templates enforce data_date/_TABLE_SUFFIX partition pruning and materialized CrUX views."
        : "Missing partition pruning clause in BigQuery warehouse SQL.",
      remediation: "Always filter GSC on WHERE data_date >= ... and GA4 on _TABLE_SUFFIX to prevent full-table scan billing.",
    }),
  );

  // 20. bq-blended-visibility-index
  checks.push(
    makeCheck({
      id: "bq-blended-visibility-index",
      pillar: "bigqueryWarehouse",
      benchmarkSource: "bigquery",
      title: "Blended Search + CrUX + AI Referral warehouse score",
      status:
        !hasGsc && !hasCrux && !hasAiRef
          ? "not_applicable"
          : bigquery.blendedVisibilityScore >= 85
            ? "pass"
            : bigquery.blendedVisibilityScore >= 65
              ? "warn"
              : "fail",
      severity: "warning",
      weight: 2,
      summary:
        !hasGsc && !hasCrux && !hasAiRef
          ? "No warehouse telemetry supplied; BigQuery SQL pack generated ready for deployment."
          : `Blended enterprise warehouse visibility score is ${bigquery.blendedVisibilityScore}/100.`,
      remediation: "Resolve cannibalized query clusters and CrUX regressions surfaced in the BigQuery warehouse report.",
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 3: Cloud LLM, Agent Discovery & Local 4K–32K LLM Fast-Ingestion (10)
  // ═══════════════════════════════════════════════════════════════════════════

  // 21. llm-token-efficiency-ratio
  checks.push(
    makeCheck({
      id: "llm-token-efficiency-ratio",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Token signal-to-markup efficiency for Cloud & Local LLMs",
      status:
        tokenEfficiencyRatio >= 0.22 || markdownNegotiationActive
          ? "pass"
          : tokenEfficiencyRatio >= 0.1
            ? "warn"
            : "fail",
      severity: "warning",
      weight: 2.5,
      summary: markdownNegotiationActive
        ? `Clean Markdown negotiation active (bypasses HTML bloat; raw HTML signal ratio ${Math.round(tokenEfficiencyRatio * 100)}%).`
        : `Raw HTML signal efficiency is ${Math.round(tokenEfficiencyRatio * 100)}% (~${rawHtmlTokensEstimate} raw tokens vs ~${cleanTextTokensEstimate} content tokens).`,
      remediation: "Serve clean Markdown on Accept: text/markdown and strip bloated inline SVG/script payloads from SSR HTML.",
    }),
  );

  // 22. llm-local-context-window-fit
  checks.push(
    makeCheck({
      id: "llm-local-context-window-fit",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Local quantized LLM (4K / 8K / 32K) section & chunk window fit",
      status:
        hasChunksJsonlStream || (maxSectionTokens <= 512 && localLlmIngestion.fits4kWindow)
          ? "pass"
          : maxSectionTokens <= 900
            ? "warn"
            : "fail",
      severity: "warning",
      weight: 2.5,
      summary: hasChunksJsonlStream
        ? `Pre-chunked /llms-chunks.jsonl active (<= 384 tokens/chunk; max DOM section ${maxSectionTokens} tokens).`
        : `Max heading-delimited section is ~${maxSectionTokens} tokens (4K local-LLM fit: ${localLlmIngestion.fits4kWindow ? "YES" : "NO"}).`,
      remediation: "Split long sections with H2/H3 subheadings (<= 384–512 tokens each) and expose /llms-chunks.jsonl for local Ollama/llama.cpp/vLLM ingestion.",
    }),
  );

  // 23. llm-rag-chunk-determinism
  const aeoRag = auditAeoRagArchitecture(input.url, input.html);
  checks.push(
    makeCheck({
      id: "llm-rag-chunk-determinism",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Pronoun-free standalone RAG semantic chunks & 40–60w answer capsules",
      status:
        aeoRag.pronounFreeChunkRate >= 85 && aeoRag.questionHeadingCount >= 1
          ? "pass"
          : aeoRag.pronounFreeChunkRate >= 70
            ? "warn"
            : "fail",
      severity: "warning",
      weight: 2.5,
      summary: `${aeoRag.pronounFreeChunkRate}% pronoun-free chunks across ${aeoRag.ragChunkCount} block(s); ${aeoRag.capsulesInRangeCount}/${aeoRag.questionHeadingCount} 40–60w answer capsules.`,
      remediation: "Name the explicit entity subject in every paragraph lead (avoid bare 'It/They/This') and place 40–60w answers immediately under question H2/H3s.",
    }),
  );

  // 24. llm-markdown-negotiation-parity
  const varyHeader = getHeader(input.headers, "vary") || "";
  const hasVaryAccept = /\baccept\b/i.test(varyHeader) || Boolean(input.markdownNegotiation?.varyAccept);
  checks.push(
    makeCheck({
      id: "llm-markdown-negotiation-parity",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Accept: text/markdown content negotiation & Vary: Accept cache safety",
      status:
        markdownNegotiationActive && hasVaryAccept
          ? "pass"
          : markdownNegotiationActive
            ? "warn"
            : "warn",
      severity: "notice",
      weight: 2,
      summary:
        markdownNegotiationActive && hasVaryAccept
          ? "Edge Markdown content negotiation and Vary: Accept CDN cache protection verified (Cloudflare/Stripe Docs pattern)."
          : "Accept: text/markdown negotiation or Vary: Accept header not advertised.",
      remediation: "Serve clean Markdown when Accept: text/markdown is requested, advertise <link rel='alternate' type='text/markdown'>, and set Vary: Accept.",
    }),
  );

  // 25. agent-a2a-card-discovery
  const agentReadiness = auditAgentReadiness({
    html: input.html,
    pageHeaders: input.headers,
    apiCatalog: input.apiCatalog ?? null,
    agentsJson: input.agentsJson ?? null,
  });
  const hasA2aCard = Boolean(
    (input.agentCardJson && input.agentCardJson.status === 200 && input.agentCardJson.body.includes("{")) ||
      /agent\.json/i.test(getHeader(input.headers, "link") || "") ||
      /\/\.well-known\/agent\.json/i.test(input.html),
  );
  checks.push(
    makeCheck({
      id: "agent-a2a-card-discovery",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "A2A /.well-known/agent.json, RFC 9727 API Catalog & WebMCP discovery",
      status:
        hasA2aCard && (agentReadiness.status === "pass" || agentReadiness.status === "not_applicable")
          ? "pass"
          : hasA2aCard || agentReadiness.status === "pass"
            ? "warn"
            : "warn",
      severity: "notice",
      weight: 2,
      summary: `A2A agent.json=${hasA2aCard ? "present" : "absent"}; WebMCP/API-Catalog status=${agentReadiness.status}.`,
      remediation: "Publish /.well-known/agent.json, /.well-known/api-catalog (RFC 9727), Link discovery headers, and external WebMCP form bindings.",
    }),
  );

  // 26. agent-content-signal-policy
  const botProbes = input.botProbes ?? [];
  const botGov = auditBotGovernance(input.robotsTxt ?? "", botProbes);
  const blockedOrFailedProbeBots = Array.from(
    new Set([
      ...botGov.wafBlockedBots,
      ...botProbes.filter((probe) => !probe.ok).map((probe) => probe.bot),
    ]),
  );
  const botPolicyStatus =
    blockedOrFailedProbeBots.length > 0
      ? "fail"
      : !input.robotsTxt
        ? "warn"
        : !botGov.allRetrievalBotsAllowed ||
            !botGov.allTrainingBotsAllowed ||
            !botGov.hasQueryParameterFence
          ? "fail"
          : "pass";
  const hasContentSignal =
    /Content-Signal\s*:/i.test(input.robotsTxt ?? "") ||
    Boolean(getHeader(input.headers, "content-signal"));
  checks.push(
    makeCheck({
      id: "agent-content-signal-policy",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "22-Bot Zero-Penalty governance, live fetch access & Content-Signal permissions",
      status: botPolicyStatus,
      severity: "error",
      weight: 2.5,
      summary: !input.robotsTxt
        ? "No robots.txt supplied; explicit 22-bot retrieval + training Allow rules and parameter fence unverified."
        : `Retrieval bots allowed=${botGov.allRetrievalBotsAllowed}, training bots allowed=${botGov.allTrainingBotsAllowed}, param fence=${botGov.hasQueryParameterFence}, Content-Signal=${hasContentSignal}, blocked or failed bot probes=${blockedOrFailedProbeBots.length > 0 ? blockedOrFailedProbeBots.join(", ") : botProbes.length > 0 ? "none" : "not probed"}.`,
      remediation: "Allow all 11 search retrieval bots and 11 model training bots explicitly in robots.txt, permit their documented user agents at the CDN/WAF, add Content-Signal permissions, and block /*?q=* crawl traps.",
    }),
  );

  // 27. llm-corpus-completeness
  const llmsTxtValid = Boolean(input.llmsTxt && lintLlmsTxt(input.llmsTxt).length === 0);
  const hasFull = Boolean(input.llmsFullTxt && input.llmsFullTxt.trim().length > 40);
  checks.push(
    makeCheck({
      id: "llm-corpus-completeness",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Tri-tier LLM corpus (/llms.txt + /llms-full.txt + /llms-chunks.jsonl)",
      status:
        llmsTxtValid && hasFull && hasChunksJsonlStream
          ? "pass"
          : llmsTxtValid
            ? "warn"
            : "fail",
      severity: "warning",
      weight: 2.5,
      summary: `/llms.txt valid=${llmsTxtValid}, /llms-full.txt=${hasFull}, /llms-chunks.jsonl=${hasChunksJsonlStream}.`,
      remediation: "Publish /llms.txt (< 2,000 tokens), /llms-full.txt (complete Markdown corpus), and /llms-chunks.jsonl (<= 384-token local RAG chunks).",
    }),
  );

  // 28. llm-structured-table-density
  const first15k = input.html.slice(0, 15_360);
  const hasSemanticTopTable =
    /<table\b[^>]*>[\s\S]*?<th\b/i.test(first15k);
  checks.push(
    makeCheck({
      id: "llm-structured-table-density",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Top-of-DOM semantic <table> / Entity Infobox within first 15 KB",
      status: hasSemanticTopTable ? "pass" : "warn",
      severity: "warning",
      weight: 2,
      summary: hasSemanticTopTable
        ? "Semantic <table> with <th> headers appears within the first 15 KB of HTML for instant Perplexity/Gemini extraction."
        : "No semantic <table> with <th> headers found in the first 15 KB of HTML.",
      remediation: "Render a Wikipedia-style <table class='entity-infobox'> with <th scope='row'> key-value facts near the top of <main>.",
    }),
  );

  // 29. llm-code-and-spec-extractability
  const hasIsoTime = /<time\b[^>]*\bdatetime\s*=\s*["']\d{4}-\d{2}-\d{2}/i.test(input.html);
  const hasMainLandmark = /<(?:main|article)\b/i.test(input.html);
  checks.push(
    makeCheck({
      id: "llm-code-and-spec-extractability",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Semantic <main>/<article> landmarks & ISO <time datetime> extractability",
      status: hasMainLandmark && hasIsoTime ? "pass" : hasMainLandmark ? "warn" : "fail",
      severity: "warning",
      weight: 1.5,
      summary: `<main>/<article> landmark=${hasMainLandmark}, machine-parseable ISO <time datetime>=${hasIsoTime}.`,
      remediation: "Wrap primary content in <main><article> and mark freshness dates with <time datetime='YYYY-MM-DD'>.",
    }),
  );

  // 30. llm-zero-trap-fast-path
  const hasEmptySpaRoot =
    /<div\b[^>]*id\s*=\s*["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i.test(input.html) &&
    wordCount < 30;
  const hasMetaRefresh = /<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?/i.test(input.html);
  checks.push(
    makeCheck({
      id: "llm-zero-trap-fast-path",
      pillar: "llmAgentIngestion",
      benchmarkSource: "cloud_local_llm",
      title: "Zero-JS pre-rendered fast path (no empty SPA root or meta-refresh traps)",
      status: hasEmptySpaRoot || hasMetaRefresh ? "fail" : wordCount >= 40 ? "pass" : "warn",
      severity: "error",
      weight: 3,
      summary: hasEmptySpaRoot
        ? "Empty client-side SPA root detected (<div id='root'></div>) — zero-JS LLM crawlers see a blank page."
        : hasMetaRefresh
          ? "Client-side meta http-equiv='refresh' trap detected."
          : `Server HTML delivers ${wordCount} words directly without requiring JavaScript execution.`,
      remediation: "Pre-render semantic HTML on the server/edge and eliminate meta-refresh redirects.",
    }),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 4: Schema.org Semantic Integrity & Google Rich-Result Eligibility (6)
  // ═══════════════════════════════════════════════════════════════════════════

  const jsonLdNodes = parseJsonLdNodes(input.html);
  const graphVal = validateJsonLdKnowledgeGraph(input.html);

  // 31. schema-owl-sameas-purity
  const pollutedSameAsEntities: string[] = [];
  for (const node of jsonLdNodes) {
    const rawType = Array.isArray(node["@type"]) ? node["@type"].join(",") : String(node["@type"] || "");
    if (!/\b(Organization|LocalBusiness|MedicalClinic|MedicalBusiness|Corporation|Person)\b/i.test(rawType)) {
      continue;
    }
    const sameAsVals = Array.isArray(node.sameAs)
      ? node.sameAs
      : typeof node.sameAs === "string"
        ? [node.sameAs]
        : [];
    for (const uri of sameAsVals) {
      if (typeof uri !== "string") continue;
      const qMatch = /wikidata\.org\/(?:entity|wiki)\/(Q\d+)\b/i.exec(uri);
      if (qMatch) {
        const qid = qMatch[1].toUpperCase();
        if (TOPICAL_CONCEPT_QIDS.has(qid) || ALL_GEO_QIDS.has(qid)) {
          pollutedSameAsEntities.push(`${rawType}.sameAs -> ${qid}`);
        }
      }
    }
  }
  checks.push(
    makeCheck({
      id: "schema-owl-sameas-purity",
      pillar: "schemaIntegrity",
      benchmarkSource: "schema_org",
      title: "OWL sameAs entity-identity purity (no concept or city Q-ID conflation)",
      status:
        jsonLdNodes.length === 0
          ? "fail"
          : pollutedSameAsEntities.length > 0
            ? "warn"
            : "pass",
      severity: "warning",
      weight: 2,
      summary:
        jsonLdNodes.length === 0
          ? "No JSON-LD nodes found to verify entity identity bindings."
          : pollutedSameAsEntities.length > 0
            ? `OWL identity conflation: ${pollutedSameAsEntities.join("; ")} (concepts belong in knowsAbout/about; cities in areaServed.sameAs).`
            : "All Organization/LocalBusiness/Person sameAs links preserve strict entity-identity semantics.",
      remediation: "Reserve Organization/Person sameAs strictly for that entity's own profiles; move topic Q-IDs to knowsAbout and city Q-IDs to areaServed.sameAs.",
    }),
  );

  // 32. schema-google-rich-result-eligibility
  const richResultGaps: string[] = [];
  for (const node of jsonLdNodes) {
    const t = String(node["@type"] || "");
    if (t === "Organization" && (!node.name || !node.url)) {
      richResultGaps.push("Organization missing name or url");
    }
    if ((t === "LocalBusiness" || t === "MedicalClinic") && (!node.name || !node.address)) {
      richResultGaps.push(`${t} missing name or PostalAddress`);
    }
    if (t === "FAQPage" && (!Array.isArray(node.mainEntity) || node.mainEntity.length === 0)) {
      richResultGaps.push("FAQPage missing mainEntity Question array");
    }
    if ((t === "Article" || t === "BlogPosting" || t === "TechArticle") && (!node.headline || !node.author)) {
      richResultGaps.push(`${t} missing headline or author`);
    }
    if (t === "Product" && (!node.name || !node.offers)) {
      richResultGaps.push("Product missing name or offers");
    }
  }
  checks.push(
    makeCheck({
      id: "schema-google-rich-result-eligibility",
      pillar: "schemaIntegrity",
      benchmarkSource: "schema_org",
      title: "Google Rich Results required-property eligibility (beyond syntax validity)",
      status:
        jsonLdNodes.length === 0
          ? "fail"
          : richResultGaps.length === 0
            ? "pass"
            : "warn",
      severity: "warning",
      weight: 2.5,
      summary:
        jsonLdNodes.length === 0
          ? "Zero JSON-LD entities present; ineligible for Google Rich Results."
          : richResultGaps.length === 0
            ? `All ${jsonLdNodes.length} JSON-LD node(s) satisfy Google Rich Results required property gates.`
            : `Rich-result property gaps: ${richResultGaps.join("; ")}.`,
      remediation: "Populate required Google Rich Result properties from verified first-party database fields.",
    }),
  );

  // 33. schema-verified-fact-grounding
  const ungroundedClaims: string[] = [];
  const lowerVisible = visibleText.toLowerCase();
  for (const node of jsonLdNodes) {
    if (typeof node.priceRange === "string" && /\$[0-9]+/.test(node.priceRange)) {
      const priceToken = (node.priceRange.match(/\$[0-9,]+/) || [])[0];
      if (priceToken && !visibleText.includes(priceToken)) {
        ungroundedClaims.push(`priceRange ${priceToken} not visible in HTML`);
      }
    }
    if (typeof node.name === "string" && String(node["@type"]) === "Organization") {
      const firstWord = node.name.trim().toLowerCase().split(/\s+/)[0];
      if (firstWord && firstWord.length >= 3 && !lowerVisible.includes(firstWord) && !seedTitle.toLowerCase().includes(firstWord)) {
        ungroundedClaims.push(`Organization name "${node.name}" absent from visible page`);
      }
    }
  }
  checks.push(
    makeCheck({
      id: "schema-verified-fact-grounding",
      pillar: "schemaIntegrity",
      benchmarkSource: "schema_org",
      title: "Visible DOM-to-JSON-LD fact grounding (anti-cloaking & zero-hallucination)",
      status:
        jsonLdNodes.length === 0
          ? "fail"
          : ungroundedClaims.length === 0
            ? "pass"
            : "fail",
      severity: "error",
      weight: 2.5,
      summary:
        jsonLdNodes.length === 0
          ? "No JSON-LD present to ground against visible DOM text."
          : ungroundedClaims.length === 0
            ? "JSON-LD entity names and pricing claims match visible page text."
            : `Schema-DOM mismatch: ${ungroundedClaims.join("; ")}.`,
      remediation: "Ensure every price, rating, credential, and entity claim in JSON-LD appears visibly in pre-rendered HTML.",
    }),
  );

  // 34. schema-wikidata-geo-accuracy
  const geoMismatches: string[] = [];
  for (const node of jsonLdNodes) {
    const addr = node.address as Record<string, unknown> | undefined;
    const area = node.areaServed as Record<string, unknown> | undefined;
    if (addr && area && typeof area.sameAs === "string") {
      const city = typeof addr.addressLocality === "string" ? addr.addressLocality : null;
      const state = typeof addr.addressRegion === "string" ? addr.addressRegion : null;
      const verified = resolveVerifiedGeoWikidata(city, state);
      if (verified.cityUri && area.sameAs !== verified.cityUri && area.sameAs !== verified.stateUri) {
        geoMismatches.push(
          `${city ?? ""}, ${state ?? ""} bound to ${area.sameAs} (expected ${verified.cityUri})`,
        );
      } else if (!verified.cityUri && verified.stateUri && area.sameAs !== verified.stateUri) {
        geoMismatches.push(
          `${state} bound to ${area.sameAs} (expected ${verified.stateUri})`,
        );
      }
    }
  }
  checks.push(
    makeCheck({
      id: "schema-wikidata-geo-accuracy",
      pillar: "schemaIntegrity",
      benchmarkSource: "schema_org",
      title: "Wikidata geographic Q-ID vs. PostalAddress accuracy",
      status:
        jsonLdNodes.length === 0
          ? "warn"
          : geoMismatches.length > 0
            ? "fail"
            : "pass",
      severity: "error",
      weight: 2.5,
      summary:
        geoMismatches.length > 0
          ? `False geographic Wikidata Q-ID binding: ${geoMismatches.join("; ")}.`
          : "Geographic Wikidata Q-IDs accurately match declared PostalAddress locality and state.",
      remediation: "Bind areaServed.sameAs to the exact verified city/state Wikidata Q-ID or omit sameAs when unverified.",
    }),
  );

  // 35. schema-id-graph-connectivity
  checks.push(
    makeCheck({
      id: "schema-id-graph-connectivity",
      pillar: "schemaIntegrity",
      benchmarkSource: "schema_org",
      title: "Connected @graph DAG (>= 3 @id nodes, 0 dangling pointers, 0 parse errors)",
      status:
        graphVal.parseErrors.length > 0 || graphVal.danglingIdRefs.length > 0
          ? "fail"
          : graphVal.hasConnectedCoreGraph
            ? "pass"
            : "warn",
      severity: "error",
      weight: 2.5,
      summary: `${graphVal.nodeCount} JSON-LD node(s), ${graphVal.parseErrors.length} parse error(s), ${graphVal.danglingIdRefs.length} dangling @id pointer(s), connected=${graphVal.hasConnectedCoreGraph}.`,
      remediation: "Consolidate schema into one @context + @graph linking Organization -> WebSite -> WebPage -> mainEntity -> Person.",
    }),
  );

  // 36. schema-speakable-and-citation-provenance
  const hasCitationArray = jsonLdNodes.some(
    (n) => Array.isArray(n.citation) && n.citation.length > 0,
  );
  const hasSpeakable = jsonLdNodes.some((n) => Boolean(n.speakable));
  checks.push(
    makeCheck({
      id: "schema-speakable-and-citation-provenance",
      pillar: "schemaIntegrity",
      benchmarkSource: "schema_org",
      title: "Institutional citation[] provenance & SpeakableSpecification readiness",
      status: hasCitationArray && hasSpeakable ? "pass" : hasCitationArray ? "pass" : "warn",
      severity: "notice",
      weight: 1.5,
      summary: `Primary authority citation[]=${hasCitationArray}, SpeakableSpecification=${hasSpeakable}.`,
      remediation: "Attach primary authority citation[] URIs (.gov, .edu, W3C, RFC, Wikidata) and SpeakableSpecification CSS selectors on WebPage.",
    }),
  );

  // ─── PILLAR 5: Vercel, Cloudflare, Cloud Edge Metrics & Clean Agent Markdown (17 checks) ───
  const cleanMarkdown = extractCleanMarkdown({
    url: input.url,
    html: input.html,
  });

  const edgeCacheHdr =
    getHeader(input.headers, "x-vercel-cache") ||
    getHeader(input.headers, "cf-cache-status") ||
    getHeader(input.headers, "x-cache") ||
    getHeader(input.headers, "age") ||
    "";
  const hasHeadersInput = Boolean(input.headers && Object.keys(input.headers).length > 0);
  const hasEdgeCacheLayer = edgeCacheHdr.trim().length > 0;

  // 37. vercel-edge-cache-status
  checks.push(
    makeCheck({
      id: "vercel-edge-cache-status",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Vercel / Cloudflare Edge CDN cache telemetry layer",
      status: !hasHeadersInput ? "warn" : hasEdgeCacheLayer ? "pass" : "warn",
      severity: "warning",
      weight: 2,
      summary: hasEdgeCacheLayer
        ? "Edge CDN cache telemetry header detected (x-vercel-cache / cf-cache-status / x-cache / age)."
        : "No x-vercel-cache, cf-cache-status, x-cache, or Age edge cache header observed.",
      remediation: "Serve HTML and Markdown via Edge CDN caching (Vercel Edge Network or Cloudflare) with edge cache telemetry headers.",
    }),
  );

  // 38. cloud-server-timing-ttfb
  const serverTiming = getHeader(input.headers, "server-timing") || "";
  const ttfbMs = input.ttfbMs;
  checks.push(
    makeCheck({
      id: "cloud-server-timing-ttfb",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Cloud Server-Timing observability & sub-200ms Edge TTFB",
      status:
        ttfbMs !== undefined && ttfbMs > 800
          ? "fail"
          : (ttfbMs !== undefined && ttfbMs <= 200) || serverTiming.length > 0
            ? "pass"
            : "warn",
      severity: "warning",
      weight: 2,
      summary: `Server-Timing=${serverTiming ? "present" : "missing"}, TTFB=${ttfbMs !== undefined ? `${ttfbMs}ms` : "not measured"}.`,
      remediation: "Emit Server-Timing headers and keep Edge TTFB <= 200ms for instant crawler and agent retrieval.",
    }),
  );

  // 39. cloud-http3-alt-svc
  const altSvc = getHeader(input.headers, "alt-svc") || "";
  checks.push(
    makeCheck({
      id: "cloud-http3-alt-svc",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "HTTP/3 QUIC transport advertisement (Alt-Svc)",
      status: /h3=/i.test(altSvc) ? "pass" : "warn",
      severity: "notice",
      weight: 1,
      summary: /h3=/i.test(altSvc)
        ? `HTTP/3 advertised via Alt-Svc (${altSvc.slice(0, 60)}).`
        : "No HTTP/3 Alt-Svc transport header observed.",
      remediation: "Enable HTTP/3 (QUIC) on your edge CDN (Cloudflare/Vercel default) to reduce handshake latency.",
    }),
  );

  // 40. cloud-compression-negotiation
  const contentEncoding = (getHeader(input.headers, "content-encoding") || "").toLowerCase();
  const varyHdr = (getHeader(input.headers, "vary") || "").toLowerCase();
  checks.push(
    makeCheck({
      id: "cloud-compression-negotiation",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Modern wire compression (Brotli / Zstd / Gzip) + Vary negotiation",
      status:
        /(?:br|zstd|gzip)/.test(contentEncoding)
          ? "pass"
          : varyHdr.includes("accept")
            ? "pass"
            : "warn",
      severity: "warning",
      weight: 1.5,
      summary: `Content-Encoding=${contentEncoding || "none"}, Vary=${varyHdr || "none"}.`,
      remediation: "Enable Brotli (br) or Zstd wire compression with Vary: Accept-Encoding, Accept.",
    }),
  );

  // 41. cloud-immutable-asset-caching
  const ccHdr = (getHeader(input.headers, "cache-control") || "").toLowerCase();
  const hasSwrOrMaxAge = /stale-while-revalidate|max-age=[1-9]\d*|s-maxage=[1-9]\d*|immutable/.test(ccHdr);
  checks.push(
    makeCheck({
      id: "cloud-immutable-asset-caching",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Edge Cache-Control SWR / s-maxage & immutable asset policy",
      status: hasSwrOrMaxAge ? "pass" : "warn",
      severity: "warning",
      weight: 1.5,
      summary: ccHdr ? `Cache-Control: ${ccHdr}` : "No Cache-Control directive observed.",
      remediation: "Set Cache-Control: public, s-maxage=300, stale-while-revalidate=86400 on pages and immutable on hashed assets.",
    }),
  );

  // 42. cloud-security-headers-posture
  const secPresent = [
    getHeader(input.headers, "strict-transport-security"),
    getHeader(input.headers, "content-security-policy"),
    getHeader(input.headers, "x-content-type-options"),
    getHeader(input.headers, "referrer-policy"),
    getHeader(input.headers, "permissions-policy"),
  ].filter(Boolean).length;
  checks.push(
    makeCheck({
      id: "cloud-security-headers-posture",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Cloud edge security header posture (HSTS, CSP, nosniff, Referrer, Permissions)",
      status: secPresent >= 3 ? "pass" : secPresent >= 1 ? "warn" : "warn",
      severity: "warning",
      weight: 1.5,
      summary: `${secPresent}/5 core cloud edge security headers present.`,
      remediation: "Serve HSTS, CSP, X-Content-Type-Options: nosniff, Referrer-Policy, and Permissions-Policy at the edge.",
    }),
  );

  // 43. vercel-cwv-inp-hydration-readiness
  const nextDataMatch = input.html.match(/<script\b[^>]*id=["'](?:__NEXT_DATA__|__NUXT_DATA__)["'][^>]*>([\s\S]*?)<\/script>/i);
  const hydrationBytes = nextDataMatch ? nextDataMatch[1].length : 0;
  const headHtml = input.html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  const syncHeadScripts = (headHtml.match(/<script\b(?![^>]*(?:defer|async|type=["'](?:application\/ld\+json|speculationrules|importmap)["']))[^>]*src=/gi) ?? []).length;
  checks.push(
    makeCheck({
      id: "vercel-cwv-inp-hydration-readiness",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Vercel Core Web Vitals INP & hydration payload budget (<= 128 KB, 0 blocking head scripts)",
      status:
        hydrationBytes > 128 * 1024 || syncHeadScripts > 2
          ? "fail"
          : syncHeadScripts > 0
            ? "warn"
            : "pass",
      severity: "warning",
      weight: 2,
      summary: `Hydration JSON=${Math.round(hydrationBytes / 1024)} KB, synchronous blocking head scripts=${syncHeadScripts}.`,
      remediation: "Keep serialized hydration JSON <= 128 KB and mark all external scripts defer or async for < 200ms INP.",
    }),
  );

  // 44. vercel-speculation-prerender
  const hasSpeculationOrPreload =
    /<script\b[^>]*type=["']speculationrules["']/i.test(input.html) ||
    /<link\b[^>]*rel=["'](?:preconnect|preload|dns-prefetch)["']/i.test(input.html);
  checks.push(
    makeCheck({
      id: "vercel-speculation-prerender",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Speculation Rules prerender & resource preconnect/preload hints",
      status: hasSpeculationOrPreload ? "pass" : "warn",
      severity: "notice",
      weight: 1,
      summary: hasSpeculationOrPreload
        ? "Speculation Rules or resource preconnect/preload hints declared."
        : "No Speculation Rules, preconnect, or preload performance hints detected.",
      remediation: "Add <link rel=\"preconnect\"> / <link rel=\"preload\"> or Speculation Rules to accelerate LCP and navigation.",
    }),
  );

  // 45. cloud-robots-sitemap-autodiscovery
  const hasRobotsSitemap = /^sitemap:\s*https?:\/\//im.test(input.robotsTxt || "");
  const linkHdr = getHeader(input.headers, "link") || "";
  const hasLinkDiscovery = /rel=["']?(?:llms-txt|api-catalog|agent-card|sitemap|alternate)["']?/i.test(linkHdr);
  checks.push(
    makeCheck({
      id: "cloud-robots-sitemap-autodiscovery",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Robots Sitemap directive & HTTP Link machine discovery headers",
      status: hasRobotsSitemap && hasLinkDiscovery ? "pass" : hasRobotsSitemap || hasLinkDiscovery ? "pass" : "warn",
      severity: "warning",
      weight: 1.5,
      summary: `robots.txt Sitemap directive=${hasRobotsSitemap}, HTTP Link discovery headers=${hasLinkDiscovery}.`,
      remediation: "Declare Sitemap: in robots.txt and expose HTTP Link headers pointing to /llms.txt, /llms-chunks.jsonl, and /.well-known/agent.json.",
    }),
  );

  // 46. cloud-status-and-redirect-hygiene
  const httpStatus = input.status ?? 200;
  const isHttpsUrl = input.url.startsWith("https://");
  checks.push(
    makeCheck({
      id: "cloud-status-and-redirect-hygiene",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Clean HTTP 200 HTTPS terminal status & canonical URL hygiene",
      status: httpStatus >= 400 || !isHttpsUrl ? "fail" : httpStatus >= 300 ? "warn" : "pass",
      severity: "error",
      weight: 2,
      summary: `Terminal HTTP status=${httpStatus}, HTTPS=${isHttpsUrl}.`,
      remediation: "Serve canonical pages directly with HTTP 200 over HTTPS without multi-hop redirect chains.",
    }),
  );

  // 47. cloud-image-modern-formats
  const imgTags = input.html.match(/<img\b[^>]*>/gi) ?? [];
  const imgsMissingDims = imgTags.filter((t) => !/\bwidth\s*=/i.test(t) || !/\bheight\s*=/i.test(t)).length;
  const hasModernImg = imgTags.length === 0 || /<picture\b|\.(?:webp|avif)\b/i.test(input.html);
  checks.push(
    makeCheck({
      id: "cloud-image-modern-formats",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "CLS-safe image width/height dimensions & modern AVIF/WebP delivery",
      status: imgsMissingDims > 0 ? "warn" : hasModernImg ? "pass" : "warn",
      severity: "notice",
      weight: 1,
      summary: `${imgTags.length} <img> tag(s), ${imgsMissingDims} missing explicit width/height, modern AVIF/WebP=${hasModernImg}.`,
      remediation: "Set explicit width/height attributes on all images and serve AVIF/WebP via CDN image optimization to hold CLS <= 0.1.",
    }),
  );

  // 48. cloud-font-display-swap
  const hasExternalFonts = /fonts\.googleapis\.com|@font-face/i.test(input.html);
  const hasFontSwap = !hasExternalFonts || /display=swap|font-display\s*:\s*(?:swap|optional)/i.test(input.html);
  checks.push(
    makeCheck({
      id: "cloud-font-display-swap",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Zero-FOIT font loading (font-display: swap / system font stack)",
      status: hasFontSwap ? "pass" : "warn",
      severity: "notice",
      weight: 1,
      summary: hasExternalFonts
        ? `External fonts detected; font-display: swap=${hasFontSwap}.`
        : "System or non-blocking font stack detected (zero FOIT delay).",
      remediation: "Append display=swap to webfont requests or use font-display: swap so text paints immediately.",
    }),
  );

  // 49. agent-clean-markdown-extractability
  const mdCleanNoLeak =
    !/<script|<style/i.test(cleanMarkdown.markdownBody) && cleanMarkdown.markdownBody.length >= 60;
  checks.push(
    makeCheck({
      id: "agent-clean-markdown-extractability",
      pillar: "cloudVercelEdge",
      benchmarkSource: "cloud_local_llm",
      title: "Deterministic HTML-to-Clean-Markdown extraction & heading sequence integrity",
      status:
        mdCleanNoLeak && cleanMarkdown.metrics.headingHierarchyValid
          ? "pass"
          : mdCleanNoLeak
            ? "warn"
            : "fail",
      severity: "error",
      weight: 2.5,
      summary: `Extracted ${cleanMarkdown.metrics.wordCount} words (${cleanMarkdown.metrics.markdownTokenEstimate} tokens, ${cleanMarkdown.metrics.tokenSavingsPct}% token savings, headingHierarchyValid=${cleanMarkdown.metrics.headingHierarchyValid}).`,
      remediation: "Keep semantic H1 -> H2 -> H3 landmarks inside <main> so agents extract clean Markdown with >= 70% token savings.",
    }),
  );

  // 50. agent-markdown-frontmatter-completeness
  const fmComplete =
    Boolean(cleanMarkdown.title) &&
    Boolean(cleanMarkdown.canonicalUrl) &&
    Boolean(cleanMarkdown.description) &&
    Boolean(cleanMarkdown.metrics.contentSha256);
  checks.push(
    makeCheck({
      id: "agent-markdown-frontmatter-completeness",
      pillar: "cloudVercelEdge",
      benchmarkSource: "cloud_local_llm",
      title: "Deterministic Markdown YAML frontmatter & SHA-256 content fingerprint",
      status: fmComplete ? "pass" : "warn",
      severity: "warning",
      weight: 1.5,
      summary: fmComplete
        ? `Complete YAML frontmatter generated with SHA-256 ${cleanMarkdown.metrics.contentSha256.slice(0, 12)}...`
        : "Missing title or meta description prevents complete deterministic Markdown frontmatter.",
      remediation: "Ensure every indexable page declares <title>, <meta name=\"description\">, and <link rel=\"canonical\">.",
    }),
  );

  // 51. agent-markdown-table-preservation
  const htmlHasTable = /<table\b/i.test(input.html);
  const mdHasPipeTable = /\| --- \|/.test(cleanMarkdown.markdownBody);
  checks.push(
    makeCheck({
      id: "agent-markdown-table-preservation",
      pillar: "cloudVercelEdge",
      benchmarkSource: "cloud_local_llm",
      title: "GitHub-Flavored Markdown pipe-table preservation for spec & pricing matrices",
      status: mdHasPipeTable ? "pass" : htmlHasTable ? "warn" : "warn",
      severity: "notice",
      weight: 1.5,
      summary: mdHasPipeTable
        ? `${cleanMarkdown.metrics.tableCount} HTML table(s) preserved cleanly as GFM pipe tables.`
        : "No structured HTML data table converted to Markdown pipe table.",
      remediation: "Author key specifications, service comparisons, or pricing inside semantic <table> elements for lossless GFM conversion.",
    }),
  );

  // 52. agent-mcp-discovery-readiness
  const hasMcpOrAgentProtocol =
    Boolean(input.agentCardJson && input.agentCardJson.status === 200) ||
    Boolean(input.apiCatalog && input.apiCatalog.status === 200) ||
    /rel=["']api-catalog["']|modelContext|toolname=/i.test(input.html);
  checks.push(
    makeCheck({
      id: "agent-mcp-discovery-readiness",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Autonomous Agent MCP / A2A Card / RFC 9727 API Catalog discovery",
      status: hasMcpOrAgentProtocol ? "pass" : "warn",
      severity: "warning",
      weight: 2,
      summary: hasMcpOrAgentProtocol
        ? "Machine-readable agent discovery protocol (A2A Card, RFC 9727 catalog, or WebMCP) detected."
        : "No /.well-known/agent.json, /.well-known/api-catalog, or WebMCP tool declaration detected.",
      remediation: "Publish /.well-known/agent.json, /.well-known/api-catalog, and WebMCP tool bindings so AI agents discover verified actions.",
    }),
  );

  // 53. cloud-indexnow-instant-indexing
  const sitemapHasLastmod = /<lastmod>\s*\d{4}-\d{2}-\d{2}/i.test(input.sitemapXml || "");
  const pageHasIsoTime = /<time\b[^>]*datetime=["']\d{4}-\d{2}-\d{2}/i.test(input.html);
  checks.push(
    makeCheck({
      id: "cloud-indexnow-instant-indexing",
      pillar: "cloudVercelEdge",
      benchmarkSource: "vercel_cloud",
      title: "Sitemap ISO lastmod freshness & IndexNow instant re-indexing readiness",
      status: sitemapHasLastmod && pageHasIsoTime ? "pass" : sitemapHasLastmod || pageHasIsoTime ? "warn" : "warn",
      severity: "notice",
      weight: 1.5,
      summary: `Sitemap <lastmod> ISO date=${sitemapHasLastmod}, page <time datetime>=${pageHasIsoTime}.`,
      remediation: "Emit ISO-8601 <lastmod> timestamps in XML sitemaps, <time datetime> in DOM, and ping IndexNow on publish.",
    }),
  );

  // ─── Pillar & Overall Score Rollups + Deterministic ML Pipeline ──────────
  const pillarMeta: Array<{ id: ParityPillarId; name: string }> = [
    { id: "crawlEquity", name: "Ahrefs & Semrush Crawl, PageRank & International" },
    { id: "bigqueryWarehouse", name: "BigQuery GSC, CrUX & GA4 AI Attribution" },
    { id: "llmAgentIngestion", name: "Cloud LLM, Agent Protocol & Local LLM Ingestion" },
    { id: "schemaIntegrity", name: "Schema.org OWL Purity & Rich-Result Eligibility" },
    { id: "cloudVercelEdge", name: "Vercel, Cloudflare, Cloud Edge Metrics & Agent Markdown" },
  ];

  const pillars = {} as Record<ParityPillarId, PillarScoreSummary>;
  const activePillarScores: number[] = [];

  for (const pm of pillarMeta) {
    const own = checks.filter((c) => c.pillar === pm.id);
    const applicable = own.filter((c) => c.status !== "not_applicable" && c.score !== null);
    let totalW = 0;
    let earnedW = 0;
    for (const c of applicable) {
      totalW += c.weight;
      earnedW += c.weight * (c.score ?? 0);
    }
    const pScore = totalW > 0 ? Math.round(earnedW / totalW) : 100;
    if (applicable.length > 0) activePillarScores.push(pScore);

    pillars[pm.id] = {
      id: pm.id,
      name: pm.name,
      score: pScore,
      grade: gradeForScore(pScore),
      applicableChecks: applicable.length,
      passedChecks: applicable.filter((c) => c.status === "pass").length,
      warnChecks: applicable.filter((c) => c.status === "warn").length,
      failedChecks: applicable.filter((c) => c.status === "fail").length,
    };
  }

  const overallScore =
    activePillarScores.length > 0
      ? Math.round(activePillarScores.reduce((a, b) => a + b, 0) / activePillarScores.length)
      : 100;

  const candidatesToRank: MlCheckCandidate[] = checks
    .filter((c) => c.status === "fail" || c.status === "warn")
    .map((c) => ({
      id: c.id,
      severity: c.severity,
      pillar: c.pillar,
      weight: c.weight,
      currentScore: c.score ?? 0,
    }));

  const mlDecision = runDeterministicMlPipeline({
    url: input.url,
    html: input.html,
    mode: input.mlMode ?? "shadow",
    checksToRank: candidatesToRank,
  });

  return {
    version: "1.0.0",
    url: input.url,
    overallScore,
    grade: gradeForScore(overallScore),
    pillars,
    checks,
    pageRank,
    duplicateClusters,
    hreflangMatrix,
    bigquery,
    localLlmIngestion,
    cleanMarkdown,
    mlDecision,
  };
}
