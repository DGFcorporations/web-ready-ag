/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), src/server/audit/index.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): relative imports, WebReady AG naming,
 * added the offline HTML audit entry point and the check count spec.
 */

import { randomBytes } from "node:crypto";
import type {
  AuditProgress,
  AuditReport,
  CheckResult,
  PageSpeedResult,
  ReportSource,
} from "./types";
import { aiChecks } from "./checks/ai";
import { linkChecks } from "./checks/links";
import { onPageChecks } from "./checks/onpage";
import { estimatedLoadMs, pageWeight, performanceChecks } from "./checks/performance";
import { securityChecks } from "./checks/security";
import { socialChecks } from "./checks/social";
import { usabilityChecks } from "./checks/usability";
import type { AuditContext, Gathered, ParsedPage } from "./context";
import { fetchPage } from "./fetch-page";
import { gather } from "./gather";
import { normalizeInputUrl, stripWww, type SafeFetchResult } from "./http";
import { topKeywords } from "./keywords";
import { runPageSpeed } from "./pagespeed";
import { parsePage } from "./parse";
import { bestFavicon, buildPreviews } from "./previews";
import { parseRobots } from "./robots";
import { dimensionForCheck } from "./dimensions";
import { combinedScore, individualCheckScore, scoreCategories } from "./scoring";

export { AuditError } from "./http";
export type { AuditContext, Gathered, ParsedPage } from "./context";
export { compareReports, changeCounts, kindOf, verdict } from "./compare";
export { gradeFor, toneFor, CATEGORIES, CATEGORY_BY_ID, GRADE_THRESHOLDS } from "./grades";
export {
  recommendations,
  scoreCategories,
  overallScore,
  scoreChecks,
  scoreLayers,
  scoreEngines,
  combinedScore,
} from "./scoring";
export { CHECK_DIMENSIONS, DIMENSION_ENGINES, DIMENSION_LAYERS } from "./dimensions";
export type {
  AuditReport,
  CheckResult,
  CategoryResult,
  DimensionScoreResult,
  ScoreBreakdown,
} from "./types";

/**
 * The classic audit defines 74 checks across 7 categories: 72 run on every audit and
 * 2 (rendering preview and Lighthouse accessibility score) run when PageSpeed is enabled.
 */
export { CLASSIC_AUDIT_CHECK_COUNT } from "./catalog";

export interface AuditOptions {
  onProgress?(progress: AuditProgress): void;
  pagespeed?: { enabled: boolean; apiKey?: string };
  brokenLinkLimit?: number;
  source?: ReportSource;
}

export function newId(): string {
  return randomBytes(9).toString("base64url");
}

function runCheckGroup(category: CheckResult["category"], run: () => CheckResult[]): CheckResult[] {
  try {
    return run();
  } catch (err) {
    // Log internals server-side only; never reflect raw parser/runtime messages in public reports.
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[seo-audit] ${category} check group failed:`, message);
    return [
      {
        id: `${category}-error`,
        category,
        title: `${category} checks error`,
        status: "fail",
        weight: 1,
        priority: "high",
        summary: `Check group "${category}" encountered an internal parser error and could not complete.`,
        recommendation: "Inspect the page HTML for malformed markup that caused a parser error.",
      },
    ];
  }
}

function withDimensions(check: CheckResult): CheckResult {
  const dimension =
    check.layer != null && check.engine
      ? { layer: check.layer, engine: check.engine }
      : dimensionForCheck(check.id, check.category);

  return { ...check, ...dimension, score: individualCheckScore(check.status) };
}

/** Runs every classic check against a prepared audit context. */
export function allSeoAuditChecks(ctx: AuditContext): CheckResult[] {
  return [
    ...runCheckGroup("onpage", () => onPageChecks(ctx)),
    ...runCheckGroup("links", () => linkChecks(ctx)),
    ...runCheckGroup("usability", () => usabilityChecks(ctx)),
    ...runCheckGroup("performance", () => performanceChecks(ctx)),
    ...runCheckGroup("social", () => socialChecks(ctx)),
    ...runCheckGroup("security", () => securityChecks(ctx)),
    ...runCheckGroup("ai", () => aiChecks(ctx)),
  ].map(withDimensions);
}

function buildReport(
  ctx: AuditContext,
  page: SafeFetchResult,
  started: number,
  source: ReportSource,
): AuditReport {
  const checks = allSeoAuditChecks(ctx);
  const categories = scoreCategories(checks);
  const combined = combinedScore(checks);

  return {
    id: newId(),
    version: 1,
    url: ctx.inputUrl,
    finalUrl: page.url,
    domain: stripWww(ctx.finalUrl.hostname),
    createdAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    score: combined.score,
    grade: combined.grade,
    categories,
    layers: combined.layers,
    engines: combined.engines,
    scoreBreakdown: combined.breakdown,
    checks,
    overview: {
      title: ctx.title,
      description: ctx.description,
      favicon: bestFavicon(ctx.sharing.icons)?.url,
      statusCode: page.status,
      responseTimeMs: page.ttfbMs,
      loadTimeMs: estimatedLoadMs(ctx),
      pageSizeBytes: pageWeight(ctx),
      htmlBytes: page.bytes,
      requests: 1 + ctx.resourcesDiscovered,
      wordCount: ctx.wordCount,
      truncated: page.truncated,
      serverIp: ctx.dns?.ip,
      technologies: ctx.tech,
      topKeywords: topKeywords(ctx.text, 10).single,
    },
    sharing: ctx.sharing,
    pagespeed:
      ctx.pagespeed &&
      {
        ...ctx.pagespeed,
        // Screenshots live in the usability check; keep the report file small.
        mobile: ctx.pagespeed.mobile && { ...ctx.pagespeed.mobile, screenshot: undefined },
        desktop: ctx.pagespeed.desktop && { ...ctx.pagespeed.desktop, screenshot: undefined },
      },
    source,
  };
}

/** Audits one page and returns the graded report. Throws AuditError with a readable message. */
export async function runSeoAudit(
  input: string,
  options: AuditOptions = {},
): Promise<AuditReport> {
  const { onProgress, pagespeed, brokenLinkLimit = 40, source = "api" } = options;
  const started = Date.now();
  let pct = 0;
  const progress = (step: string, label: string, to: number) => {
    pct = Math.max(pct, to);
    onProgress?.({ step, label, pct });
  };

  const explicitScheme = /^https?:\/\//i.test(input.trim());
  const url = normalizeInputUrl(input);
  progress("fetch", `Fetching ${url.replace(/^https?:\/\//, "")}`, 4);

  const pagespeedEnabled = Boolean(pagespeed?.enabled);
  const pagespeedRun: Promise<PageSpeedResult> | undefined = pagespeedEnabled
    ? runPageSpeed(url, pagespeed?.apiKey).catch((e: Error) => ({ error: e.message }))
    : undefined;

  const page = await fetchPage(url, explicitScheme);
  progress("parse", "Reading the page", 15);
  const parsed = parsePage(page);

  let finished = 0;
  const gathered = await gather(parsed, {
    brokenLinkLimit,
    onStep: (label) => {
      finished++;
      progress("gather", label, 15 + finished * 15);
    },
  });

  if (pagespeedRun) progress("pagespeed", "Waiting for PageSpeed Insights", 80);
  const ctx: AuditContext = {
    ...parsed,
    ...gathered,
    inputUrl: url,
    page,
    pagespeedEnabled,
    pagespeed: pagespeedRun ? await pagespeedRun : undefined,
  };

  progress("score", "Scoring the results", 95);

  return buildReport(ctx, page, started, source);
}

export interface OfflineAuditInput {
  url: string;
  html: string;
  headers?: Record<string, string>;
  statusCode?: number;
  ttfbMs?: number;
  robotsTxt?: string;
  hasLlmsTxt?: boolean;
}

/** Builds a sharing report from page metadata without network requests. */
function offlineSharing(page: ParsedPage): Gathered["sharing"] {
  return {
    previews: buildPreviews({
      meta: page.social,
      title: page.title,
      description: page.description,
      text: page.text,
      finalUrl: page.finalUrl,
      icons: [],
    }),
    icons: [],
    themeColor: page.social.themeColor,
    tags: page.social.tags,
  };
}

/**
 * Runs the classic audit on pasted HTML. No network requests are made, so live-only
 * checks (TLS, DNS, resources, links, robots.txt) use empty inputs.
 */
export function auditHtmlOffline(input: OfflineAuditInput): AuditReport {
  const started = Date.now();
  const url = normalizeInputUrl(input.url);
  const html = input.html;
  const headers = new Headers(input.headers ?? {});
  if (!headers.has("content-type")) {
    headers.set("content-type", "text/html; charset=utf-8");
  }
  const status = input.statusCode ?? 200;
  const ttfb = input.ttfbMs ?? 120;
  const page: SafeFetchResult = {
    url,
    status,
    ok: status < 400,
    headers,
    redirects: [],
    body: Buffer.from(html, "utf8"),
    bytes: Buffer.byteLength(html, "utf8"),
    wireBytes: Buffer.byteLength(html, "utf8"),
    truncated: false,
    ttfbMs: ttfb,
    totalMs: ttfb,
    contentType: (headers.get("content-type") || "text/html; charset=utf-8").toLowerCase(),
  };
  const parsed = parsePage(page);
  const origin = parsed.finalUrl.origin;
  const robotsTxt = input.robotsTxt;
  const ctx: AuditContext = {
    ...parsed,
    robots: robotsTxt
      ? {
          url: `${origin}/robots.txt`,
          found: true,
          status: 200,
          parsed: parseRobots(robotsTxt),
        }
      : { url: `${origin}/robots.txt`, found: false },
    sitemap: { found: false, tried: [] },
    llmsTxt: { url: `${origin}/llms.txt`, found: input.hasLlmsTxt ?? false },
    sharing: offlineSharing(parsed),
    httpRedirect: { checked: true, redirectsToHttps: parsed.finalUrl.protocol === "https:" },
    resources: [],
    resourcesDiscovered: 0,
    inlineScriptBytes: 0,
    inlineStyleBytes: 0,
    linkChecks: [],
    linksDiscovered: 0,
    inputUrl: url,
    page,
    pagespeedEnabled: false,
  };

  return buildReport(ctx, page, started, "api");
}
