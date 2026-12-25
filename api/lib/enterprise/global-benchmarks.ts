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
 *   Overall, layer, and engine baselines: re-measured 2026-12-24T02:20:43Z with the same
 *   deterministic unified checkpoint pipeline (self-excluding derived bench-* rows),
 *   3-sample median TTFB, mobile-UA retry, desktop + mobile UA HTML, response headers,
 *   robots/sitemap/llms probes, classic audit, Titan audit, and zero paid APIs
 *   (reproduce with `npx tsx scripts/measure-global-benchmarks.ts`).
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

export const GLOBAL_BENCHMARKS_FETCHED_AT = "2026-12-25T19:12:09.499Z";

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
    fetchedAt: "2026-12-25T19:12:09.499Z",
    httpStatus: 200,
    ttfbMs: 193,
    totalMs: 296,
    htmlBytes: 304658,
    mobileStatus: 200,
    mobileTtfbMs: 308,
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
    overallScore: 77,
    layerScoresMeasuredAt: "2026-12-25T19:12:09.499Z",
    layerScores: [
      { layerId: 1, score: 82 },
      { layerId: 2, score: 74 },
      { layerId: 3, score: 89 },
      { layerId: 4, score: 72 },
      { layerId: 5, score: 66 },
      { layerId: 6, score: 67 },
      { layerId: 7, score: 76 },
    ],
    engineScores: { seo: 85, aeo: 66, geo: 64, aio: 75 },
    selectionReason:
      "Requested anchor benchmark: HTTP/3 + Brotli + HSTS preload, live /llms.txt (3,242 B), sitemap.xml 200, 1 H1, warm TTFB 193 ms, mobile parity 0.998.",
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    url: "https://www.cloudflare.com/",
    role: "top3_global",
    fetchedAt: "2026-12-25T19:12:09.499Z",
    httpStatus: 200,
    ttfbMs: 188,
    totalMs: 316,
    htmlBytes: 1374958,
    mobileStatus: 200,
    mobileTtfbMs: 214,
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
    overallScore: 80,
    layerScoresMeasuredAt: "2026-12-25T19:12:09.499Z",
    layerScores: [
      { layerId: 1, score: 89 },
      { layerId: 2, score: 69 },
      { layerId: 3, score: 93 },
      { layerId: 4, score: 65 },
      { layerId: 5, score: 69 },
      { layerId: 6, score: 63 },
      { layerId: 7, score: 84 },
    ],
    engineScores: { seo: 87, aeo: 66, geo: 68, aio: 84 },
    selectionReason:
      "Top global #1: HTTP/3 + Brotli + HSTS + CSP, live /llms.txt (17,173 B), 3 JSON-LD blocks, sitemap.xml 200, warm TTFB 188 ms, mobile parity 1.000.",
  },
  {
    id: "vercel",
    name: "Vercel",
    url: "https://vercel.com/",
    role: "top3_global",
    fetchedAt: "2026-12-25T19:12:09.499Z",
    httpStatus: 200,
    ttfbMs: 202,
    totalMs: 211,
    htmlBytes: 622027,
    mobileStatus: 200,
    mobileTtfbMs: 186,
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
    overallScore: 76,
    layerScoresMeasuredAt: "2026-12-25T19:12:09.499Z",
    layerScores: [
      { layerId: 1, score: 83 },
      { layerId: 2, score: 67 },
      { layerId: 3, score: 93 },
      { layerId: 4, score: 59 },
      { layerId: 5, score: 69 },
      { layerId: 6, score: 63 },
      { layerId: 7, score: 77 },
    ],
    engineScores: { seo: 83, aeo: 67, geo: 67, aio: 77 },
    selectionReason:
      "Top global #2: fastest mobile TTFB (186 ms), Brotli + HSTS + CSP, live /llms.txt (15,689 B), 3 JSON-LD blocks, 1 H1, mobile parity 1.000.",
  },
  {
    id: "stripe",
    name: "Stripe",
    url: "https://stripe.com/",
    role: "top3_global",
    fetchedAt: "2026-12-25T19:12:09.499Z",
    httpStatus: 200,
    ttfbMs: 173,
    totalMs: 264,
    htmlBytes: 450730,
    mobileStatus: 200,
    mobileTtfbMs: 202,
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
    overallScore: 78,
    layerScoresMeasuredAt: "2026-12-25T19:12:09.499Z",
    layerScores: [
      { layerId: 1, score: 86 },
      { layerId: 2, score: 68 },
      { layerId: 3, score: 90 },
      { layerId: 4, score: 69 },
      { layerId: 5, score: 69 },
      { layerId: 6, score: 63 },
      { layerId: 7, score: 77 },
    ],
    engineScores: { seo: 84, aeo: 68, geo: 70, aio: 77 },
    selectionReason:
      "Top global #3: largest live /llms.txt (69,815 B), fastest desktop warm TTFB (173 ms), mobile TTFB 202 ms, HSTS + CSP, gzip, mobile parity 1.000.",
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
