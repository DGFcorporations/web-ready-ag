import { enrichSiteForAgents, GLOBAL_BENCHMARK_SITES } from "../api/lib/enterprise";
import { auditHtmlOffline } from "../api/lib/seo-audit";
import { MAX_HTML_BYTES, MAX_ROBOTS_BYTES, probeAiBotAccess, safeFetchText } from "../api/lib/url-guard";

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

async function measure(id: string, url: string) {
  const mobileUserAgent =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 WebReadyAG-MobileAudit/1.0";
  const [pageRes, mobileRes] = await Promise.all([
    fetchWithRetry(url, { maxBytes: MAX_HTML_BYTES }),
    fetchWithRetry(url, { maxBytes: MAX_HTML_BYTES, userAgent: mobileUserAgent }),
  ]);
  const finalUrl = pageRes.finalUrl || url;
  const origin = new URL(finalUrl).origin;
  const [robotsRes, sitemapRes, llmsRes, botProbes] = await Promise.all([
    safeFetchText(`${origin}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/sitemap.xml`, { maxBytes: MAX_ROBOTS_BYTES * 2 }),
    safeFetchText(`${origin}/llms.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
    probeAiBotAccess(finalUrl),
  ]);
  // Measure warm edge TTFB sequentially (3 lightweight probes) matching enrich-site.ts.
  const warmSamples: number[] = [];
  for (let i = 0; i < 3; i += 1) {
    const probe = await safeFetchText(finalUrl, { maxBytes: 4096 });
    if (probe.status !== null && Number.isFinite(probe.ttfbMs)) {
      warmSamples.push(probe.ttfbMs);
    }
  }
  const medianTtfbMs = median(
    warmSamples.length > 0
      ? warmSamples
      : pageRes.status !== null && Number.isFinite(pageRes.ttfbMs)
        ? [pageRes.ttfbMs]
        : [],
  );
  const robotsTxt = robotsRes.ok ? robotsRes.text : undefined;
  const sitemapXml = sitemapRes.ok ? sitemapRes.text : undefined;
  const llmsTxt = llmsRes.ok ? llmsRes.text : undefined;

  const classicReport = auditHtmlOffline({
    url: finalUrl,
    html: pageRes.text,
    headers: pageRes.headers,
    robotsTxt,
    hasLlmsTxt: Boolean(llmsTxt),
    ttfbMs: medianTtfbMs,
  });

  // Use the exact same client enrichment pipeline as scripts/enrich-site.ts.
  const pkg = enrichSiteForAgents({
    url: finalUrl,
    html: pageRes.text,
    headers: pageRes.headers,
    robotsTxt,
    sitemapXml,
    llmsTxt,
    ttfbMs: medianTtfbMs,
    mobileHtml: mobileRes.ok ? mobileRes.text : undefined,
    mobileTtfbMs: mobileRes.status === null ? undefined : mobileRes.ttfbMs,
    botProbes,
    classicReport,
  });
  const graph = pkg.unifiedGraphBefore;

  return {
    id,
    finalUrl,
    status: pageRes.status,
    ttfbMs: medianTtfbMs ?? null,
    mobileTtfbMs: mobileRes.status === null ? null : mobileRes.ttfbMs,
    overallScore: graph.overallScore,
    grade: graph.grade,
    mobileScore: graph.mobileReport.score,
    mobileParityRatio: graph.mobileReport.mobileParityRatio,
    layerScores: Object.fromEntries(graph.layerBenchmarks.map((l) => [l.layerId, l.score])),
    engineScores: Object.fromEntries(Object.entries(graph.engineBenchmarks).map(([k, v]) => [k, v.score])),
    counts: Object.fromEntries(
      ["pass", "warn", "fail", "not_applicable"].map((st) => [st, graph.rows.filter((r) => r.status === st).length]),
    ),
  };
}

// Run sequentially so cross-site concurrent fetches do not distort TTFB measurements.
const out = [];
for (const s of GLOBAL_BENCHMARK_SITES) {
  out.push(await measure(s.id, s.url));
}
console.log(JSON.stringify({ measuredAt: new Date().toISOString(), pipeline: "enrichSiteForAgents", results: out }, null, 2));
