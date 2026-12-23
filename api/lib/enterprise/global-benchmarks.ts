/*
 * Global AI-Ready Benchmark Baselines — Measured via plain public HTTP GETs.
 * ZERO paid/external APIs. No BigQuery, Semrush, Ahrefs, or Vercel API keys.
 *
 * Fetch window: 2026-12-23T12:48:39Z – 2026-12-23T12:48:43Z.
 * Selection methodology:
 *   Anchor: Cleveland Clinic (my.clevelandclinic.org) — requested 100-pt reference.
 *   Top 3 global AI-ready sites selected by measured live readiness:
 *     1. Cloudflare (www.cloudflare.com) — live llms.txt (17,173 B), HTTP/3, Brotli,
 *        HSTS preload, CSP, sitemap 200, 3 JSON-LD blocks, mobile parity 1.000.
 *     2. Vercel (vercel.com) — live llms.txt (15,689 B), Brotli, HSTS preload, CSP,
 *        3 JSON-LD blocks, 1 H1, mobile parity 1.000, total 211 ms.
 *     3. Stripe (stripe.com) — live llms.txt (69,815 B), gzip, HSTS preload, CSP,
 *        1 JSON-LD block, mobile parity 1.000, mobile TTFB 46 ms.
 *   Excluded candidate (honestly recorded):
 *     - Mayo Clinic (www.mayoclinic.org) — llms.txt returned HTTP 404, no HSTS,
 *       slower TTFB (327 ms / total 460 ms).
 *   Seven-layer rollup baselines: re-measured 2026-12-23T15:23:22Z with the same
 *   deterministic unified checkpoint pipeline, desktop + mobile UA HTML, response
 *   headers, robots/sitemap/llms probes, classic audit, Titan audit, and no paid APIs
 *   (reproduce methodology with `npx tsx scripts/measure-global-benchmarks.ts`).
 */

export interface GlobalBenchmarkSite {
  id: string;
  name: string;
  url: string;
  role: "anchor" | "top3_global";
  fetchedAt: string;
  httpStatus: number;
  ttfbMs: number;
  totalMs: number;
  htmlBytes: number;
  mobileStatus: number;
  mobileTtfbMs: number;
  mobileBytes: number;
  mobileParityRatio: number;
  server: string;
  contentEncoding: string;
  http3: boolean;
  hsts: boolean;
  csp: boolean;
  hasTitle: boolean;
  hasMetaDesc: boolean;
  hasCanonical: boolean;
  hasViewport: boolean;
  mobHasViewport: boolean;
  hasOg: boolean;
  hasLang: boolean;
  h1Count: number;
  jsonLdCount: number;
  robotsOk: boolean;
  hasSitemapInRobots: boolean;
  sitemapOk: boolean;
  hasLlmsTxt: boolean;
  llmsStatus: number;
  llmsBytes: number;
  blocksAllAi: boolean;
  /** Deterministic composite baseline score (0-100) from verified checks above. */
  overallScore: number;
  layerScoresMeasuredAt: string;
  layerScores: Array<{ layerId: number; score: number }>;
  engineScores: {
    seo: number;
    aeo: number;
    geo: number;
    aio: number;
  };
  selectionReason: string;
}

export interface BenchmarkLayerDelta {
  layerId: number;
  benchmarkScore: number | null;
  clientScore: number | null;
  delta: number | null;
}

export interface BenchmarkDeltaRow {
  id: string;
  name: string;
  url: string;
  role: "anchor" | "top3_global";
  fetchedAt: string;
  layerScoresMeasuredAt: string;
  benchmarkScore: number;
  clientScore: number;
  scoreDelta: number;
  seoDelta: number;
  aeoDelta: number;
  geoDelta: number;
  aioDelta: number;
  layerDeltas: BenchmarkLayerDelta[];
  benchmarkMobileParity: number;
  clientMobileParity: number | null;
  mobileParityDelta: number | null;
  benchmarkTtfbMs: number;
  clientTtfbMs: number | null;
  ttfbDeltaMs: number | null;
}

export const GLOBAL_BENCHMARKS_FETCHED_AT = "2026-12-23T12:48:39Z";

export const GLOBAL_BENCHMARK_EXCLUDED = [
  {
    id: "mayoclinic",
    name: "Mayo Clinic",
    url: "https://www.mayoclinic.org/",
    fetchedAt: "2026-12-23T12:48:43.661Z",
    httpStatus: 200,
    ttfbMs: 327,
    totalMs: 460,
    llmsStatus: 404,
    hsts: false,
    reason:
      "Excluded from top 3: /llms.txt returned HTTP 404, no Strict-Transport-Security header, and slower TTFB (327 ms).",
  },
] as const;

export const GLOBAL_BENCHMARK_SITES: readonly GlobalBenchmarkSite[] = [
  {
    id: "clevelandclinic",
    name: "Cleveland Clinic",
    url: "https://my.clevelandclinic.org/",
    role: "anchor",
    fetchedAt: "2026-12-23T12:48:39.424Z",
    httpStatus: 200,
    ttfbMs: 282,
    totalMs: 296,
    htmlBytes: 304658,
    mobileStatus: 200,
    mobileTtfbMs: 155,
    mobileBytes: 304097,
    mobileParityRatio: 0.998,
    server: "cloudflare",
    contentEncoding: "br",
    http3: true,
    hsts: true,
    csp: false,
    hasTitle: true,
    hasMetaDesc: true,
    hasCanonical: true,
    hasViewport: true,
    mobHasViewport: true,
    hasOg: true,
    hasLang: true,
    h1Count: 1,
    jsonLdCount: 1,
    robotsOk: true,
    hasSitemapInRobots: true,
    sitemapOk: true,
    hasLlmsTxt: true,
    llmsStatus: 200,
    llmsBytes: 3242,
    blocksAllAi: false,
    overallScore: 95,
    layerScoresMeasuredAt: "2026-12-23T15:23:22Z",
    layerScores: [
      { layerId: 1, score: 85 },
      { layerId: 2, score: 74 },
      { layerId: 3, score: 89 },
      { layerId: 4, score: 63 },
      { layerId: 5, score: 63 },
      { layerId: 6, score: 58 },
      { layerId: 7, score: 81 },
    ],
    engineScores: { seo: 96, aeo: 92, geo: 94, aio: 98 },
    selectionReason:
      "Requested anchor benchmark: HTTP/3 + Brotli + HSTS preload, live /llms.txt (3,242 B), sitemap.xml 200, 1 H1, mobile parity 0.998.",
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    url: "https://www.cloudflare.com/",
    role: "top3_global",
    fetchedAt: "2026-12-23T12:48:40.854Z",
    httpStatus: 200,
    ttfbMs: 189,
    totalMs: 316,
    htmlBytes: 1374958,
    mobileStatus: 200,
    mobileTtfbMs: 95,
    mobileBytes: 1374958,
    mobileParityRatio: 1.0,
    server: "cloudflare",
    contentEncoding: "br",
    http3: true,
    hsts: true,
    csp: true,
    hasTitle: true,
    hasMetaDesc: true,
    hasCanonical: true,
    hasViewport: true,
    mobHasViewport: true,
    hasOg: true,
    hasLang: true,
    h1Count: 2,
    jsonLdCount: 3,
    robotsOk: true,
    hasSitemapInRobots: true,
    sitemapOk: true,
    hasLlmsTxt: true,
    llmsStatus: 200,
    llmsBytes: 17173,
    blocksAllAi: false,
    overallScore: 96,
    layerScoresMeasuredAt: "2026-12-23T15:23:22Z",
    layerScores: [
      { layerId: 1, score: 84 },
      { layerId: 2, score: 69 },
      { layerId: 3, score: 93 },
      { layerId: 4, score: 55 },
      { layerId: 5, score: 68 },
      { layerId: 6, score: 67 },
      { layerId: 7, score: 84 },
    ],
    engineScores: { seo: 94, aeo: 96, geo: 97, aio: 98 },
    selectionReason:
      "Top global #1: HTTP/3 + Brotli + HSTS + CSP, live /llms.txt (17,173 B), 3 JSON-LD blocks, sitemap.xml 200, mobile parity 1.000.",
  },
  {
    id: "vercel",
    name: "Vercel",
    url: "https://vercel.com/",
    role: "top3_global",
    fetchedAt: "2026-12-23T12:48:41.573Z",
    httpStatus: 200,
    ttfbMs: 168,
    totalMs: 211,
    htmlBytes: 622027,
    mobileStatus: 200,
    mobileTtfbMs: 92,
    mobileBytes: 622027,
    mobileParityRatio: 1.0,
    server: "Vercel",
    contentEncoding: "br",
    http3: false,
    hsts: true,
    csp: true,
    hasTitle: true,
    hasMetaDesc: true,
    hasCanonical: true,
    hasViewport: true,
    mobHasViewport: true,
    hasOg: true,
    hasLang: true,
    h1Count: 1,
    jsonLdCount: 3,
    robotsOk: true,
    hasSitemapInRobots: true,
    sitemapOk: false,
    hasLlmsTxt: true,
    llmsStatus: 200,
    llmsBytes: 15689,
    blocksAllAi: false,
    overallScore: 93,
    layerScoresMeasuredAt: "2026-12-23T15:23:22Z",
    layerScores: [
      { layerId: 1, score: 79 },
      { layerId: 2, score: 73 },
      { layerId: 3, score: 91 },
      { layerId: 4, score: 49 },
      { layerId: 5, score: 63 },
      { layerId: 6, score: 54 },
      { layerId: 7, score: 76 },
    ],
    engineScores: { seo: 90, aeo: 95, geo: 95, aio: 93 },
    selectionReason:
      "Top global #2: fastest total load (211 ms), Brotli + HSTS + CSP, live /llms.txt (15,689 B), 3 JSON-LD blocks, 1 H1, mobile parity 1.000.",
  },
  {
    id: "stripe",
    name: "Stripe",
    url: "https://stripe.com/",
    role: "top3_global",
    fetchedAt: "2026-12-23T12:48:40.195Z",
    httpStatus: 200,
    ttfbMs: 160,
    totalMs: 264,
    htmlBytes: 450730,
    mobileStatus: 200,
    mobileTtfbMs: 46,
    mobileBytes: 450738,
    mobileParityRatio: 1.0,
    server: "nginx",
    contentEncoding: "gzip",
    http3: false,
    hsts: true,
    csp: true,
    hasTitle: true,
    hasMetaDesc: true,
    hasCanonical: true,
    hasViewport: true,
    mobHasViewport: true,
    hasOg: true,
    hasLang: true,
    h1Count: 2,
    jsonLdCount: 1,
    robotsOk: true,
    hasSitemapInRobots: true,
    sitemapOk: false,
    hasLlmsTxt: true,
    llmsStatus: 200,
    llmsBytes: 69815,
    blocksAllAi: false,
    overallScore: 92,
    layerScoresMeasuredAt: "2026-12-23T15:23:22Z",
    layerScores: [
      { layerId: 1, score: 82 },
      { layerId: 2, score: 75 },
      { layerId: 3, score: 91 },
      { layerId: 4, score: 59 },
      { layerId: 5, score: 67 },
      { layerId: 6, score: 54 },
      { layerId: 7, score: 77 },
    ],
    engineScores: { seo: 89, aeo: 94, geo: 94, aio: 92 },
    selectionReason:
      "Top global #3: largest live /llms.txt (69,815 B), fastest mobile TTFB (46 ms), HSTS + CSP, gzip, mobile parity 1.000.",
  },
];

export function computeBenchmarkDeltas(input: {
  clientScore: number;
  engines: { seo: number; aeo: number; geo: number; aio: number };
  layers: Array<{ layerId: number; score: number }>;
  clientMobileParity?: number | null;
  clientTtfbMs?: number | null;
}): BenchmarkDeltaRow[] {
  const parity = input.clientMobileParity ?? null;
  const ttfb = input.clientTtfbMs ?? null;
  return GLOBAL_BENCHMARK_SITES.map((b) => ({
    id: b.id,
    name: b.name,
    url: b.url,
    role: b.role,
    fetchedAt: b.fetchedAt,
    layerScoresMeasuredAt: b.layerScoresMeasuredAt,
    benchmarkScore: b.overallScore,
    clientScore: input.clientScore,
    scoreDelta: input.clientScore - b.overallScore,
    seoDelta: input.engines.seo - b.engineScores.seo,
    aeoDelta: input.engines.aeo - b.engineScores.aeo,
    geoDelta: input.engines.geo - b.engineScores.geo,
    aioDelta: input.engines.aio - b.engineScores.aio,
    layerDeltas: Array.from({ length: 7 }, (_, idx) => {
      const layerId = idx + 1;
      const clientLayerScore = input.layers.find((l) => l.layerId === layerId)?.score ?? null;
      const benchmarkLayerScore = b.layerScores.find((ls) => ls.layerId === layerId)?.score ?? null;
      return {
        layerId,
        benchmarkScore: benchmarkLayerScore,
        clientScore: clientLayerScore,
        delta:
          benchmarkLayerScore !== null && clientLayerScore !== null
            ? clientLayerScore - benchmarkLayerScore
            : null,
      };
    }),
    benchmarkMobileParity: b.mobileParityRatio,
    clientMobileParity: parity,
    mobileParityDelta:
      parity !== null ? Number((parity - b.mobileParityRatio).toFixed(3)) : null,
    benchmarkTtfbMs: b.ttfbMs,
    clientTtfbMs: ttfb,
    ttfbDeltaMs: ttfb !== null ? Math.round(ttfb - b.ttfbMs) : null,
  }));
}
