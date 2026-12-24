import { buildUnifiedCheckpointGraph, GLOBAL_BENCHMARK_SITES } from "../api/lib/enterprise";
import { auditHtmlOffline } from "../api/lib/seo-audit";
import { auditHtmlAgainstTitanStandard } from "../api/lib/titan-engine";
import { MAX_HTML_BYTES, MAX_ROBOTS_BYTES, safeFetchText } from "../api/lib/url-guard";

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
  const [pageRes, mobileRes, s2, s3] = await Promise.all([
    fetchWithRetry(url, { maxBytes: MAX_HTML_BYTES }),
    fetchWithRetry(url, { maxBytes: MAX_HTML_BYTES, userAgent: mobileUserAgent }),
    safeFetchText(url, { maxBytes: 4096 }),
    safeFetchText(url, { maxBytes: 4096 }),
  ]);
  const medianTtfbMs = median(
    [pageRes, s2, s3].filter((r) => r.status !== null && Number.isFinite(r.ttfbMs)).map((r) => r.ttfbMs),
  );
  const finalUrl = pageRes.finalUrl || url;
  const origin = new URL(finalUrl).origin;
  const [robotsRes, sitemapRes, llmsRes, llmsFullRes] = await Promise.all([
    safeFetchText(`${origin}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/sitemap.xml`, { maxBytes: MAX_ROBOTS_BYTES * 2 }),
    safeFetchText(`${origin}/llms.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/llms-full.txt`, { maxBytes: MAX_HTML_BYTES }),
  ]);
  const robotsTxt = robotsRes.ok ? robotsRes.text : undefined;
  const classicReport = auditHtmlOffline({
    url: finalUrl,
    html: pageRes.text,
    headers: pageRes.headers,
    robotsTxt,
    hasLlmsTxt: llmsRes.ok,
    ttfbMs: medianTtfbMs,
  });
  const titanReport = auditHtmlAgainstTitanStandard({
    url: finalUrl,
    html: pageRes.text,
    robotsTxt,
    sitemapXml: sitemapRes.ok ? sitemapRes.text : undefined,
    hasLlmsTxt: llmsRes.ok,
    hasLlmsFullTxt: llmsFullRes.ok,
    ttfbMs: medianTtfbMs,
    pageHeaders: pageRes.headers,
  });
  const graph = buildUnifiedCheckpointGraph({
    url: finalUrl,
    html: pageRes.text,
    classicReport,
    titanLayers: titanReport.layers,
    robotsTxt,
    sitemapXml: sitemapRes.ok ? sitemapRes.text : undefined,
    hasLlmsTxt: llmsRes.ok,
    hasLlmsFullTxt: llmsFullRes.ok,
    headers: pageRes.headers,
    ttfbMs: medianTtfbMs,
    mobileHtml: mobileRes.ok ? mobileRes.text : undefined,
    mobileTtfbMs: mobileRes.status === null ? undefined : mobileRes.ttfbMs,
  });
  return {
    id,
    finalUrl,
    status: pageRes.status,
    ttfbMs: medianTtfbMs,
    mobileTtfbMs: mobileRes.ttfbMs,
    overallScore: graph.overallScore,
    grade: graph.grade,
    mobileScore: graph.mobileReport.score,
    mobileParityRatio: graph.mobileReport.mobileParityRatio,
    layerScores: Object.fromEntries(graph.layerBenchmarks.map((l) => [l.layerId, l.score])),
    engineScores: Object.fromEntries(Object.entries(graph.engineBenchmarks).map(([k,v]) => [k,v.score])),
    counts: Object.fromEntries(["pass","warn","fail","not_applicable"].map((st)=>[st,graph.rows.filter(r=>r.status===st).length])),
  };
}

const out = await Promise.all(GLOBAL_BENCHMARK_SITES.map((s) => measure(s.id, s.url)));
console.log(JSON.stringify({ measuredAt: new Date().toISOString(), results: out }, null, 2));
