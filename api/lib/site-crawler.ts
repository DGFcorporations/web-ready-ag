import {
  MAX_HTML_BYTES,
  MAX_ROBOTS_BYTES,
  safeFetchText,
  validatePublicAuditUrl,
  type DnsLookupFn,
  type SafeFetchOptions,
} from "./url-guard";
import {
  buildLinkGraph,
  normalizePath,
  parseSitemapUrls,
  type CrawledPageInput,
} from "./link-graph";
import {
  auditHtmlAgainstTitanStandard,
  type TitanAuditResult,
} from "./titan-engine";
import { matchRobotsWildcard } from "./robots-wildcard";
import type { LinkGraphResult } from "./human-audit-types";
import type {
  BrokenInternalLink,
  CanonicalMismatch,
  CrawledPageSummary,
  DuplicateTitleGroup,
  RedirectChainSummary,
  SiteComparisonRow,
  SiteCrawlOptions,
  SiteCrawlStatus,
  SiteCrawlTruncatedReason,
  SubpageAuditSummary,
} from "./enterprise/types";

export interface SiteCrawlRuntimeOptions extends SiteCrawlOptions {
  fetchImpl?: typeof fetch;
  dnsLookup?: DnsLookupFn;
}

export interface SiteCrawlReport {
  origin: string;
  entryUrl: string;
  status: SiteCrawlStatus;
  truncatedReason?: SiteCrawlTruncatedReason;
  startedAt: string;
  durationMs: number;
  pagesCrawled: number;
  requestsMade: number;
  childSitemapsExpanded: number;
  pages: CrawledPageSummary[];
  linkGraph: LinkGraphResult;
  brokenInternalLinks: BrokenInternalLink[];
  duplicateTitles: DuplicateTitleGroup[];
  canonicalMismatches: CanonicalMismatch[];
  redirectChains: RedirectChainSummary[];
  siteAudit: TitanAuditResult;
  subpageAudits?: SubpageAuditSummary[];
}

export interface MultiSiteCrawlReport {
  startedAt: string;
  durationMs: number;
  sitesRequested: number;
  sitesCompleted: number;
  sitesFailed: number;
  sites: SiteCrawlReport[];
  comparison: SiteComparisonRow[];
}

const DEFAULT_CRAWLER_UA = "WebReadyAG-Crawler";
const DEFAULT_CONCURRENCY = 5;
const DEFAULT_CRAWL_DELAY_MS = 100;

const TRAP_QUERY_PARAM_RE =
  /^(?:q|search|filter|sort|date|view|page|session|fbclid|gclid|utm_[a-z0-9_]+)$/i;

const BINARY_OR_STATIC_EXT_RE =
  /\.(?:pdf|jpe?g|png|gif|webp|avif|svg|ico|css|js|mjs|cjs|map|xml|txt|json|zip|gz|tar|mp4|mp3|webm|wav|woff2?|ttf|eot)$/i;

const HTML_FALLBACK_RE = /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i;

/**
 * Returns true if the URL carries known crawl-trap query parameters or points
 * to a non-HTML static/binary asset extension.
 */
export function isCrawlTrapOrAssetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl, "https://example.com");
    if (BINARY_OR_STATIC_EXT_RE.test(parsed.pathname)) {
      return true;
    }
    for (const key of parsed.searchParams.keys()) {
      if (TRAP_QUERY_PARAM_RE.test(key)) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

function robotsRuleMatchesPath(pattern: string, path: string): boolean {
  return matchRobotsWildcard(pattern, path);
}

/**
 * Deterministic RFC 9309 robots.txt path evaluator. Checks specific user-agent
 * groups first and falls back to `*`, applying longest-match precedence with
 * `Allow` winning equal-length ties against `Disallow`.
 */
export function isPathDisallowedByRobots(
  robotsTxt: string,
  rawPath: string,
  userAgent: string = DEFAULT_CRAWLER_UA,
): boolean {
  if (!robotsTxt.trim()) return false;
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const uaLower = userAgent.toLowerCase();

  type Rule = { allow: boolean; pattern: string };
  const specificRules: Rule[] = [];
  const wildcardRules: Rule[] = [];

  let activeAgents: string[] = [];
  let sawRuleInGroup = false;

  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) {
      activeAgents = [];
      sawRuleInGroup = false;
      continue;
    }
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === "user-agent") {
      if (sawRuleInGroup) {
        activeAgents = [];
        sawRuleInGroup = false;
      }
      activeAgents.push(value.toLowerCase());
      continue;
    }

    if (directive === "allow" || directive === "disallow") {
      sawRuleInGroup = true;
      if (!value) continue;
      const rule: Rule = { allow: directive === "allow", pattern: value };
      if (activeAgents.some((a) => a === uaLower)) {
        specificRules.push(rule);
      } else if (activeAgents.includes("*")) {
        wildcardRules.push(rule);
      }
    }
  }

  const applicable = specificRules.length > 0 ? specificRules : wildcardRules;
  let bestLen = -1;
  let bestAllow = true;

  for (const rule of applicable) {
    if (!robotsRuleMatchesPath(rule.pattern, path)) continue;
    const len = rule.pattern.length;
    if (len > bestLen || (len === bestLen && rule.allow)) {
      bestLen = len;
      bestAllow = rule.allow;
    }
  }

  return bestLen >= 0 && !bestAllow;
}

/**
 * Extracts same-origin child `.xml` sitemap URLs from a `<sitemapindex>` body.
 */
export function extractSitemapIndexChildUrls(
  sitemapXml: string,
  baseOrigin: string,
): string[] {
  if (!/<sitemapindex\b/i.test(sitemapXml)) return [];
  let originHost: string;
  try {
    originHost = new URL(baseOrigin).origin;
  } catch {
    return [];
  }

  const out: string[] = [];
  const seen = new Set<string>();
  const locRe = /<loc>([^<]+)<\/loc>/gi;
  let match: RegExpExecArray | null;

  while ((match = locRe.exec(sitemapXml)) !== null) {
    const raw = match[1].trim();
    try {
      const parsed = new URL(raw, originHost);
      if (parsed.origin !== originHost) continue;
      if (!/\.xml(?:\?.*)?$/i.test(parsed.pathname + parsed.search)) continue;
      if (!seen.has(parsed.href)) {
        seen.add(parsed.href);
        out.push(parsed.href);
      }
    } catch {
      // ignore malformed URL
    }
  }
  return out;
}

function isLikelyHtmlContent(contentType: string | null, body: string): boolean {
  if (contentType) {
    if (/\b(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)) return true;
    if (/\b(?:application\/|image\/|audio\/|video\/|font\/|text\/plain|text\/css|text\/xml)/i.test(contentType)) {
      return false;
    }
  }
  return HTML_FALLBACK_RE.test(body);
}

function extractPageMetadata(
  pageUrl: string,
  finalUrl: string,
  html: string,
  origin: string,
): {
  title: string | null;
  canonicalUrl: string | null;
  canonicalSelfReferencing: boolean;
  wordCount: number;
  jsonLdTypes: string[];
  internalLinks: string[];
  anchorStubHtml: string;
} {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() || null : null;

  let canonicalUrl: string | null = null;
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    if (/\brel\s*=\s*["'][^"']*\bcanonical\b[^"']*["']/i.test(tag)) {
      const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
      if (rawHref) {
        try {
          canonicalUrl = new URL(rawHref, finalUrl || pageUrl).href;
        } catch {
          canonicalUrl = rawHref;
        }
        break;
      }
    }
  }

  const pageNorm = normalizePath(finalUrl || pageUrl, origin) ?? "/";
  const canonicalNorm = canonicalUrl ? normalizePath(canonicalUrl, origin) : null;
  let canonicalSameOrigin = false;
  if (canonicalUrl) {
    try {
      canonicalSameOrigin = new URL(canonicalUrl, origin).origin === origin;
    } catch {
      canonicalSameOrigin = false;
    }
  }
  const canonicalSelfReferencing = Boolean(
    canonicalUrl && canonicalSameOrigin && canonicalNorm === pageNorm,
  );

  // Extract JSON-LD @type identifiers without retaining raw script bodies
  const jsonLdTypes = new Set<string>();
  const collectTypes = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) collectTypes(item);
      return;
    }
    const rec = node as Record<string, unknown>;
    const t = rec["@type"];
    if (typeof t === "string" && t.trim()) jsonLdTypes.add(t.trim());
    if (Array.isArray(t)) {
      for (const v of t) {
        if (typeof v === "string" && v.trim()) jsonLdTypes.add(v.trim());
      }
    }
    if (Array.isArray(rec["@graph"])) collectTypes(rec["@graph"]);
  };

  for (const match of html.matchAll(
    /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      collectTypes(JSON.parse(match[1]));
    } catch {
      // ignore malformed JSON-LD block
    }
  }

  // Compute approximate visible word count after stripping script/style/tags
  const textOnly = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const wordCount = textOnly ? textOnly.split(" ").length : 0;

  // Filter out crawl-trap query URLs and asset extensions before extracting normalized paths
  const rawLinks = new Set<string>();
  const anchorRe = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = anchorRe.exec(html)) !== null) {
    const href = m[1].trim();
    if (!href || href.startsWith("#") || /^(?:mailto:|tel:|javascript:|data:)/i.test(href)) {
      continue;
    }
    try {
      const resolved = new URL(href, finalUrl || pageUrl);
      if (resolved.origin !== origin) continue;
      if (isCrawlTrapOrAssetUrl(resolved.href)) continue;
      const norm = normalizePath(resolved.pathname, origin);
      if (norm) rawLinks.add(norm);
    } catch {
      // skip invalid href
    }
  }

  // Fallback check via extractInternalLinks only for clean anchor-free paths already filtered
  const internalLinks = Array.from(rawLinks).sort();
  const anchorStubHtml = internalLinks
    .map((p) => `<a href="${p.replace(/"/g, "&quot;")}">link</a>`)
    .join("");

  return {
    title,
    canonicalUrl,
    canonicalSelfReferencing,
    wordCount,
    jsonLdTypes: Array.from(jsonLdTypes).sort(),
    internalLinks,
    anchorStubHtml,
  };
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * SSRF-guarded, same-origin BFS crawler for a single public site.
 * Honors owner 2A (`respectRobotsTxt: true` by default with explicit override)
 * and owner 3C (no artificial upper caps; optional caller limits respected when supplied).
 */
export async function crawlSite(
  targetUrl: string,
  options: SiteCrawlRuntimeOptions = {},
): Promise<SiteCrawlReport> {
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();

  const validation = validatePublicAuditUrl(targetUrl);
  if (!validation.ok || !validation.url || !validation.origin) {
    throw new Error(validation.reason || "Invalid target URL.");
  }

  const origin = validation.origin;
  const entryUrl = validation.url.href;
  const entryPath = normalizePath(entryUrl, origin) ?? "/";
  const respectRobots = options.respectRobotsTxt ?? true;
  const concurrency = Math.max(1, Math.floor(options.concurrency ?? DEFAULT_CONCURRENCY));
  const crawlDelayMs = Math.max(0, options.crawlDelayMs ?? DEFAULT_CRAWL_DELAY_MS);
  const maxPages = options.maxPages !== undefined ? Math.max(1, Math.floor(options.maxPages)) : Number.POSITIVE_INFINITY;
  const maxDepth = options.maxDepth !== undefined ? Math.max(0, Math.floor(options.maxDepth)) : Number.POSITIVE_INFINITY;
  const maxChildSitemaps =
    options.maxChildSitemaps !== undefined
      ? Math.max(0, Math.floor(options.maxChildSitemaps))
      : Number.POSITIVE_INFINITY;
  const timeoutBudgetMs =
    options.timeoutBudgetMs !== undefined
      ? Math.max(1, options.timeoutBudgetMs)
      : Number.POSITIVE_INFINITY;

  const fetchOpts: SafeFetchOptions = {
    fetchImpl: options.fetchImpl,
    dnsLookup: options.dnsLookup,
  };

  let requestsMade = 0;

  // Initial seed + site-level discovery probes (7 parallel guarded fetches)
  const [
    seedRes,
    robotsRes,
    llmsRes,
    llmsFullRes,
    sitemapRes,
    apiCatalogRes,
    agentsJsonRes,
  ] = await Promise.all([
    safeFetchText(entryUrl, { ...fetchOpts, maxBytes: MAX_HTML_BYTES }),
    safeFetchText(`${origin}/robots.txt`, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/llms.txt`, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/llms-full.txt`, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/sitemap.xml`, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES * 2 }),
    safeFetchText(`${origin}/.well-known/api-catalog`, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/.well-known/agents.json`, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES }),
  ]);
  requestsMade += 7;

  const hasRobotsTxt =
    robotsRes.ok &&
    robotsRes.text.trim().length > 0 &&
    !HTML_FALLBACK_RE.test(robotsRes.text) &&
    /(?:user-agent|disallow|allow|sitemap):/i.test(robotsRes.text);
  const robotsTxt = hasRobotsTxt ? robotsRes.text : "";

  const hasLlmsTxt =
    llmsRes.ok && llmsRes.text.trim().length > 10 && !HTML_FALLBACK_RE.test(llmsRes.text);
  const hasLlmsFullTxt =
    llmsFullRes.ok && llmsFullRes.text.trim().length > 10 && !HTML_FALLBACK_RE.test(llmsFullRes.text);

  const seedContentType = seedRes.headers?.["content-type"] ?? null;
  const seedRedirectHops = Math.max(0, (seedRes.redirectChain?.length ?? 1) - 1);
  let seedOffOrigin = false;
  try {
    seedOffOrigin = Boolean(seedRes.finalUrl && new URL(seedRes.finalUrl).origin !== origin);
  } catch {
    seedOffOrigin = false;
  }

  const seedBlocked = seedRes.status === 403 || seedRes.status === 429 || seedRes.status === 503;

  // Immediate abort on blocked or unreachable seed (zero further subpage fetches)
  if (seedBlocked || !seedRes.ok) {
    const seedSummary: CrawledPageSummary = {
      url: entryUrl,
      normalizedPath: entryPath,
      depth: 0,
      status: seedRes.status,
      finalUrl: seedRes.finalUrl || entryUrl,
      redirectHops: seedRedirectHops,
      redirectedOffOrigin: seedOffOrigin,
      contentType: seedContentType,
      ttfbMs: seedRes.ttfbMs,
      title: null,
      canonicalUrl: null,
      canonicalSelfReferencing: false,
      wordCount: 0,
      jsonLdTypes: [],
      internalLinksCount: 0,
      brokenOutboundLinks: [],
      truncated: Boolean(seedRes.truncated),
      error: seedRes.error,
    };

    const siteAudit = auditHtmlAgainstTitanStandard({
      url: seedRes.finalUrl || entryUrl,
      html: "",
      robotsTxt,
      hasLlmsTxt,
      hasLlmsFullTxt,
      ttfbMs: seedRes.ttfbMs,
      reachable: false,
      httpStatus: seedRes.status,
      wafBlocked: seedBlocked,
      probeError: seedRes.error,
      redirectChain: seedRes.redirectChain,
      pageHeaders: seedRes.headers,
      apiCatalog: {
        status: apiCatalogRes.status,
        contentType: apiCatalogRes.headers?.["content-type"] ?? null,
        body: apiCatalogRes.text,
        truncated: Boolean(apiCatalogRes.truncated),
        error: apiCatalogRes.error,
      },
      agentsJson: {
        status: agentsJsonRes.status,
        contentType: agentsJsonRes.headers?.["content-type"] ?? null,
        body: agentsJsonRes.text,
        truncated: Boolean(agentsJsonRes.truncated),
        error: agentsJsonRes.error,
      },
    });

    const emptyGraph = buildLinkGraph([{ url: entryUrl, html: "" }], { homepageUrl: entryUrl });
    const status: SiteCrawlStatus = seedBlocked ? "blocked" : "unreachable";
    const truncatedReason: SiteCrawlTruncatedReason | undefined =
      seedRes.status === 429 || seedRes.status === 503 ? "rate_limited" : undefined;

    return {
      origin,
      entryUrl,
      status,
      ...(truncatedReason ? { truncatedReason } : {}),
      startedAt,
      durationMs: Math.max(1, Date.now() - startedAtMs),
      pagesCrawled: 1,
      requestsMade,
      childSitemapsExpanded: 0,
      pages: [seedSummary],
      linkGraph: emptyGraph,
      brokenInternalLinks: [],
      duplicateTitles: [],
      canonicalMismatches: [],
      redirectChains:
        seedRedirectHops > 0
          ? [
              {
                path: entryPath,
                hops: seedRedirectHops,
                finalUrl: seedRes.finalUrl || entryUrl,
                redirectedOffOrigin: seedOffOrigin,
              },
            ]
          : [],
      siteAudit,
    };
  }

  // Sitemap discovery + 1-level <sitemapindex> expansion (same-origin only)
  const hasRootSitemap =
    sitemapRes.ok &&
    sitemapRes.text.trim().length > 20 &&
    !HTML_FALLBACK_RE.test(sitemapRes.text) &&
    /(?:<urlset|<sitemapindex)/i.test(sitemapRes.text);

  let rootSitemapXml = hasRootSitemap ? sitemapRes.text : "";
  if (!rootSitemapXml && hasRobotsTxt) {
    const smMatch = robotsTxt.match(/sitemap:\s*(https?:\/\/[^\s]+)/i);
    if (smMatch) {
      try {
        const smUrl = new URL(smMatch[1]);
        if (smUrl.origin === origin) {
          const altRes = await safeFetchText(smUrl.href, {
            ...fetchOpts,
            maxBytes: MAX_ROBOTS_BYTES * 2,
          });
          requestsMade += 1;
          if (
            altRes.ok &&
            altRes.text.trim().length > 20 &&
            !HTML_FALLBACK_RE.test(altRes.text)
          ) {
            rootSitemapXml = altRes.text;
          }
        }
      } catch {
        // ignore malformed sitemap directive
      }
    }
  }

  const allSitemapPaths = new Set<string>(
    rootSitemapXml ? parseSitemapUrls(rootSitemapXml, origin) : [],
  );
  let childSitemapsExpanded = 0;

  if (rootSitemapXml && /<sitemapindex\b/i.test(rootSitemapXml) && maxChildSitemaps > 0) {
    const childUrls = extractSitemapIndexChildUrls(rootSitemapXml, origin);
    const toExpand =
      Number.isFinite(maxChildSitemaps) ? childUrls.slice(0, maxChildSitemaps) : childUrls;

    for (let i = 0; i < toExpand.length; i += concurrency) {
      if (Date.now() - startedAtMs >= timeoutBudgetMs) break;
      const batch = toExpand.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map((childUrl) =>
          safeFetchText(childUrl, { ...fetchOpts, maxBytes: MAX_ROBOTS_BYTES * 2 }),
        ),
      );
      requestsMade += batch.length;
      for (const childRes of results) {
        if (childRes.ok && childRes.text && !HTML_FALLBACK_RE.test(childRes.text)) {
          childSitemapsExpanded += 1;
          for (const p of parseSitemapUrls(childRes.text, origin)) {
            allSitemapPaths.add(p);
          }
        }
      }
    }
  }

  const combinedSitemapXml =
    allSitemapPaths.size > 0
      ? `<urlset>${Array.from(allSitemapPaths)
          .sort()
          .map((p) => `<url><loc>${origin}${p}</loc></url>`)
          .join("")}</urlset>`
      : rootSitemapXml || undefined;

  // Process seed HTML immediately (retain seed HTML only for siteAudit, discard subpage HTML)
  const seedHtml = seedRes.text;
  const seedMeta = isLikelyHtmlContent(seedContentType, seedHtml) && !seedOffOrigin
    ? extractPageMetadata(entryUrl, seedRes.finalUrl || entryUrl, seedHtml, origin)
    : {
        title: null,
        canonicalUrl: null,
        canonicalSelfReferencing: false,
        wordCount: 0,
        jsonLdTypes: [],
        internalLinks: [],
        anchorStubHtml: "",
      };

  const pageSummaries: CrawledPageSummary[] = [
    {
      url: entryUrl,
      normalizedPath: entryPath,
      depth: 0,
      status: seedRes.status,
      finalUrl: seedRes.finalUrl || entryUrl,
      redirectHops: seedRedirectHops,
      redirectedOffOrigin: seedOffOrigin,
      contentType: seedContentType,
      ttfbMs: seedRes.ttfbMs,
      title: seedMeta.title,
      canonicalUrl: seedMeta.canonicalUrl,
      canonicalSelfReferencing: seedMeta.canonicalSelfReferencing,
      wordCount: seedMeta.wordCount,
      jsonLdTypes: seedMeta.jsonLdTypes,
      internalLinksCount: seedMeta.internalLinks.length,
      brokenOutboundLinks: [],
      truncated: Boolean(seedRes.truncated),
    },
  ];

  // Lightweight anchor stubs for link graph (raw subpage HTML is NEVER retained)
  const graphPages: CrawledPageInput[] = [{ url: entryUrl, html: seedMeta.anchorStubHtml }];
  const outboundByPath = new Map<string, string[]>([[entryPath, seedMeta.internalLinks]]);

  // Ordered BFS frontier deduplicated by normalizedPath
  const seenPaths = new Set<string>([entryPath]);
  const frontier: Array<{ path: string; depth: number }> = [];

  const enqueuePath = (rawPath: string, depth: number) => {
    if (depth > maxDepth) return;
    const norm = normalizePath(rawPath, origin);
    if (!norm || seenPaths.has(norm)) return;
    const candidateUrl = `${origin}${norm}`;
    if (isCrawlTrapOrAssetUrl(candidateUrl)) return;
    if (respectRobots && isPathDisallowedByRobots(robotsTxt, norm)) return;
    seenPaths.add(norm);
    frontier.push({ path: norm, depth });
  };

  for (const linkPath of seedMeta.internalLinks) {
    enqueuePath(linkPath, 1);
  }
  for (const smPath of Array.from(allSitemapPaths).sort()) {
    enqueuePath(smPath, 1);
  }

  let truncatedReason: SiteCrawlTruncatedReason | undefined;
  let rateLimited = false;
  let batchIndex = 0;
  const subpageAudits: SubpageAuditSummary[] = [];

  while (frontier.length > 0 && !rateLimited) {
    if (pageSummaries.length >= maxPages) {
      truncatedReason = "max_pages_reached";
      break;
    }
    if (Date.now() - startedAtMs >= timeoutBudgetMs) {
      truncatedReason = "time_budget_exceeded";
      break;
    }

    if (batchIndex > 0 && crawlDelayMs > 0) {
      await sleep(crawlDelayMs);
      if (Date.now() - startedAtMs >= timeoutBudgetMs) {
        truncatedReason = "time_budget_exceeded";
        break;
      }
    }
    batchIndex += 1;

    const remainingSlots = Number.isFinite(maxPages)
      ? Math.max(1, maxPages - pageSummaries.length)
      : concurrency;
    const batchSize = Math.min(concurrency, remainingSlots, frontier.length);
    const batch = frontier.splice(0, batchSize);

    const results = await Promise.all(
      batch.map((item) =>
        safeFetchText(`${origin}${item.path}`, { ...fetchOpts, maxBytes: MAX_HTML_BYTES }),
      ),
    );
    requestsMade += batch.length;

    for (let i = 0; i < batch.length; i += 1) {
      const item = batch[i];
      const res = results[i];
      const pageUrl = `${origin}${item.path}`;
      const contentType = res.headers?.["content-type"] ?? null;
      const redirectHops = Math.max(0, (res.redirectChain?.length ?? 1) - 1);
      let redirectedOffOrigin = false;
      try {
        redirectedOffOrigin = Boolean(res.finalUrl && new URL(res.finalUrl).origin !== origin);
      } catch {
        redirectedOffOrigin = false;
      }

      if (res.status === 429 || res.status === 503) {
        rateLimited = true;
        truncatedReason = "rate_limited";
        pageSummaries.push({
          url: pageUrl,
          normalizedPath: item.path,
          depth: item.depth,
          status: res.status,
          finalUrl: res.finalUrl || pageUrl,
          redirectHops,
          redirectedOffOrigin,
          contentType,
          ttfbMs: res.ttfbMs,
          title: null,
          canonicalUrl: null,
          canonicalSelfReferencing: false,
          wordCount: 0,
          jsonLdTypes: [],
          internalLinksCount: 0,
          brokenOutboundLinks: [],
          truncated: Boolean(res.truncated),
          error: res.error || `HTTP ${res.status}`,
        });
        break;
      }

      if (res.ok && !redirectedOffOrigin && isLikelyHtmlContent(contentType, res.text)) {
        const meta = extractPageMetadata(pageUrl, res.finalUrl || pageUrl, res.text, origin);
        if (options.includeSubpageAudits) {
          const subAudit = auditHtmlAgainstTitanStandard({
            url: res.finalUrl || pageUrl,
            html: res.text,
            robotsTxt,
            hasLlmsTxt,
            hasLlmsFullTxt,
            ttfbMs: res.ttfbMs,
            reachable: true,
            httpStatus: res.status,
          });
          subpageAudits.push({
            path: item.path,
            url: pageUrl,
            overallScore: subAudit.overallScore,
            enterpriseScore: subAudit.enterpriseAudit?.overallScore ?? 0,
            passed: subAudit.overallScore >= 80,
          });
        }
        pageSummaries.push({
          url: pageUrl,
          normalizedPath: item.path,
          depth: item.depth,
          status: res.status,
          finalUrl: res.finalUrl || pageUrl,
          redirectHops,
          redirectedOffOrigin,
          contentType,
          ttfbMs: res.ttfbMs,
          title: meta.title,
          canonicalUrl: meta.canonicalUrl,
          canonicalSelfReferencing: meta.canonicalSelfReferencing,
          wordCount: meta.wordCount,
          jsonLdTypes: meta.jsonLdTypes,
          internalLinksCount: meta.internalLinks.length,
          brokenOutboundLinks: [],
          truncated: Boolean(res.truncated),
        });
        graphPages.push({ url: pageUrl, html: meta.anchorStubHtml });
        outboundByPath.set(item.path, meta.internalLinks);

        for (const nextPath of meta.internalLinks) {
          enqueuePath(nextPath, item.depth + 1);
        }
      } else {
        pageSummaries.push({
          url: pageUrl,
          normalizedPath: item.path,
          depth: item.depth,
          status: res.status,
          finalUrl: res.finalUrl || pageUrl,
          redirectHops,
          redirectedOffOrigin,
          contentType,
          ttfbMs: res.ttfbMs,
          title: null,
          canonicalUrl: null,
          canonicalSelfReferencing: false,
          wordCount: 0,
          jsonLdTypes: [],
          internalLinksCount: 0,
          brokenOutboundLinks: [],
          truncated: Boolean(res.truncated),
          error: res.error,
        });
        outboundByPath.set(item.path, []);
      }
    }
  }

  // Reconcile broken internal links, duplicate titles, canonical mismatches, redirect chains
  const statusByPath = new Map<string, { status: number | null; error?: string }>();
  for (const p of pageSummaries) {
    statusByPath.set(p.normalizedPath, { status: p.status, error: p.error });
  }

  const brokenInternalLinks: BrokenInternalLink[] = [];
  for (const p of pageSummaries) {
    const targets = outboundByPath.get(p.normalizedPath) ?? [];
    for (const target of targets) {
      const targetInfo = statusByPath.get(target);
      if (targetInfo && (targetInfo.status === null || targetInfo.status >= 400)) {
        p.brokenOutboundLinks.push(target);
        brokenInternalLinks.push({
          sourcePath: p.normalizedPath,
          targetPath: target,
          status: targetInfo.status,
          error: targetInfo.error,
        });
      }
    }
  }

  const titleMap = new Map<string, string[]>();
  const canonicalMismatches: CanonicalMismatch[] = [];
  const redirectChains: RedirectChainSummary[] = [];

  for (const p of pageSummaries) {
    if (p.redirectHops > 0) {
      redirectChains.push({
        path: p.normalizedPath,
        hops: p.redirectHops,
        finalUrl: p.finalUrl,
        redirectedOffOrigin: p.redirectedOffOrigin,
      });
    }
    if (p.status !== null && p.status >= 200 && p.status < 300 && !p.redirectedOffOrigin) {
      if (p.title) {
        const list = titleMap.get(p.title) ?? [];
        list.push(p.normalizedPath);
        titleMap.set(p.title, list);
      }
      if (isLikelyHtmlContent(p.contentType, "<!doctype html>") && !p.canonicalSelfReferencing) {
        canonicalMismatches.push({
          path: p.normalizedPath,
          declaredCanonical: p.canonicalUrl,
          reason: p.canonicalUrl
            ? `Canonical "${p.canonicalUrl}" does not match "${origin}${p.normalizedPath}".`
            : "Missing <link rel=\"canonical\"> tag.",
        });
      }
    }
  }

  const duplicateTitles: DuplicateTitleGroup[] = Array.from(titleMap.entries())
    .filter(([, paths]) => paths.length >= 2)
    .map(([title, paths]) => ({ title, paths: [...paths].sort() }))
    .sort((a, b) => a.title.localeCompare(b.title));

  const linkGraph = buildLinkGraph(graphPages, {
    homepageUrl: entryUrl,
    sitemapUrls: Array.from(allSitemapPaths).sort(),
  });

  // Reconcile true link-graph click depth so unlinked sitemap orphans report -1 instead of 1
  for (const p of pageSummaries) {
    const graphNode = linkGraph.nodes[p.normalizedPath];
    if (graphNode !== undefined) {
      p.depth = graphNode.clickDepth;
    }
  }

  // Build unified siteAudit using seed HTML + lightweight subpage anchor stubs
  const additionalPages = graphPages.slice(1);
  const siteAudit = auditHtmlAgainstTitanStandard({
    url: seedRes.finalUrl || entryUrl,
    html: seedHtml,
    robotsTxt,
    hasLlmsTxt,
    hasLlmsFullTxt,
    sitemapXml: combinedSitemapXml,
    additionalPages,
    cspHeader: seedRes.headers?.["content-security-policy"],
    ttfbMs: seedRes.ttfbMs,
    reachable: true,
    httpStatus: seedRes.status,
    wafBlocked: false,
    redirectChain: seedRes.redirectChain,
    pageHeaders: seedRes.headers,
    apiCatalog: {
      status: apiCatalogRes.status,
      contentType: apiCatalogRes.headers?.["content-type"] ?? null,
      body: apiCatalogRes.text,
      truncated: Boolean(apiCatalogRes.truncated),
      error: apiCatalogRes.error,
    },
    agentsJson: {
      status: agentsJsonRes.status,
      contentType: agentsJsonRes.headers?.["content-type"] ?? null,
      body: agentsJsonRes.text,
      truncated: Boolean(agentsJsonRes.truncated),
      error: agentsJsonRes.error,
    },
  });

  return {
    origin,
    entryUrl,
    status: truncatedReason ? "partial" : "complete",
    ...(truncatedReason ? { truncatedReason } : {}),
    startedAt,
    durationMs: Math.max(1, Date.now() - startedAtMs),
    pagesCrawled: pageSummaries.length,
    requestsMade,
    childSitemapsExpanded,
    pages: pageSummaries,
    linkGraph,
    brokenInternalLinks,
    duplicateTitles,
    canonicalMismatches,
    redirectChains,
    siteAudit,
    ...(options.includeSubpageAudits ? { subpageAudits } : {}),
  };
}

function buildFailedSiteReport(rawUrl: string, errorMessage: string): SiteCrawlReport {
  const nowIso = new Date().toISOString();
  let origin = rawUrl;
  try {
    origin = new URL(rawUrl).origin;
  } catch {
    origin = rawUrl;
  }

  const siteAudit = auditHtmlAgainstTitanStandard({
    url: rawUrl,
    html: "",
    robotsTxt: "",
    hasLlmsTxt: false,
    hasLlmsFullTxt: false,
    reachable: false,
    httpStatus: null,
    wafBlocked: false,
    probeError: errorMessage,
  });

  const emptyGraph = buildLinkGraph([{ url: rawUrl, html: "" }], { homepageUrl: rawUrl });

  return {
    origin,
    entryUrl: rawUrl,
    status: "unreachable",
    startedAt: nowIso,
    durationMs: 1,
    pagesCrawled: 0,
    requestsMade: 0,
    childSitemapsExpanded: 0,
    pages: [],
    linkGraph: emptyGraph,
    brokenInternalLinks: [],
    duplicateTitles: [],
    canonicalMismatches: [],
    redirectChains: [],
    siteAudit,
  };
}

/**
 * Multi-site batch crawler orchestrator with per-site error isolation and
 * cross-site comparison rollup. Uncapped on site count per owner 3C.
 */
export async function crawlMultipleSites(
  urls: string[],
  options: SiteCrawlRuntimeOptions = {},
): Promise<MultiSiteCrawlReport> {
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();

  const sites: SiteCrawlReport[] = [];
  let sitesCompleted = 0;
  let sitesFailed = 0;

  for (const rawUrl of urls) {
    try {
      const report = await crawlSite(rawUrl, options);
      sites.push(report);
      if (report.status === "complete" || report.status === "partial") {
        sitesCompleted += 1;
      } else {
        sitesFailed += 1;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sites.push(buildFailedSiteReport(rawUrl, msg));
      sitesFailed += 1;
    }
  }

  const comparison: SiteComparisonRow[] = sites.map((site) => {
    const ttfbSum = site.pages.reduce((acc, p) => acc + p.ttfbMs, 0);
    const avgTtfbMs = site.pages.length > 0 ? Math.round(ttfbSum / site.pages.length) : 0;
    return {
      origin: site.origin,
      status: site.status,
      overallScore: site.siteAudit.overallScore,
      enterpriseScore: site.siteAudit.enterpriseAudit?.overallScore ?? 0,
      agentReadinessScore: site.siteAudit.agentReadiness?.score ?? null,
      pagesCrawled: site.pagesCrawled,
      orphanCount: site.linkGraph.orphanPages.length,
      brokenLinksCount: site.brokenInternalLinks.length,
      redirectChainsCount: site.redirectChains.length,
      avgTtfbMs,
    };
  });

  return {
    startedAt,
    durationMs: Math.max(1, Date.now() - startedAtMs),
    sitesRequested: urls.length,
    sitesCompleted,
    sitesFailed,
    sites,
    comparison,
  };
}
