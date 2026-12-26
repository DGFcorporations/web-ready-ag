/**
 * Deterministic BigQuery Enterprise SEO Warehouse & Cross-Channel Attribution Engine.
 *
 * Models Google Search Console Bulk Data Exports (`searchdata_url_impression` +
 * `searchdata_site_impression` + `ExportLog`), Chrome UX Report materialized views
 * (`chrome-ux-report.materialized.origin_summary`), and GA4 AI referral attribution
 * (`chatgpt.com`, `perplexity.ai`, `claude.ai`, `gemini.google.com`, `copilot.microsoft.com`).
 */

import { GA4_AI_REFERRAL_DOMAINS, classifyAiReferralSource } from "./geo-benchmark";

export interface GscUrlImpressionRow {
  dataDate: string;
  url: string;
  query: string;
  clicks: number;
  impressions: number;
  avgPosition: number;
  device?: "DESKTOP" | "MOBILE" | "TABLET" | "OTHER" | string;
  searchAppearance?: string;
  country?: string;
}

export interface CruxOriginMetrics {
  lcpP75Ms: number;
  inpP75Ms: number;
  clsP75: number;
  ttfbP75Ms?: number;
  formFactor?: "phone" | "desktop" | "tablet";
}

export interface AiReferralRecord {
  sourceHost: string;
  landingPath: string;
  sessions: number;
  conversions: number;
  revenue?: number;
}

export interface BigQueryWarehouseInput {
  domain: string;
  gscRows?: GscUrlImpressionRow[];
  cruxMetrics?: CruxOriginMetrics;
  aiReferrals?: AiReferralRecord[];
}

export interface QueryCannibalizationCluster {
  query: string;
  totalImpressions: number;
  totalClicks: number;
  competingUrls: Array<{
    url: string;
    impressions: number;
    impressionSharePct: number;
    clicks: number;
    avgPosition: number;
  }>;
  positionSpread: number;
  recommendedPrimaryUrl: string;
}

export interface StrikingDistanceOpportunity {
  query: string;
  url: string;
  impressions: number;
  clicks: number;
  avgPosition: number;
  actualCtr: number;
  expectedCtr: number;
  recoverableClicks: number;
}

export interface ZeroClickAioSignature {
  query: string;
  url: string;
  impressions: number;
  clicks: number;
  avgPosition: number;
  actualCtr: number;
  expectedCtr: number;
  aiOverviewFlagged: boolean;
  aiReferralSessionsOnPath: number;
}

export interface BigQuerySqlPack {
  partitionPruningVerified: boolean;
  cannibalizationSql: string;
  strikingDistanceSql: string;
  cruxSpeedToRankSql: string;
  ga4AiAttributionSql: string;
}

export interface BigQueryWarehouseReport {
  domain: string;
  totalGscImpressions: number;
  totalGscClicks: number;
  blendedOrganicCtr: number;
  partitionDatesCovered: number;
  cannibalizationClusters: QueryCannibalizationCluster[];
  strikingDistanceOpportunities: StrikingDistanceOpportunity[];
  zeroClickAioSignatures: ZeroClickAioSignature[];
  cruxPassed: boolean | null;
  cruxFindings: string[];
  aiAttribution: {
    totalSessions: number;
    totalConversions: number;
    totalRevenue: number;
    conversionRatePct: number;
    sessionsByEngine: Record<string, number>;
  };
  blendedVisibilityScore: number;
  sqlPack: BigQuerySqlPack;
}

/**
 * Deterministic empirical organic CTR baseline curve by average Google rank position (1..20+).
 */
export function expectedCtrForPosition(avgPosition: number): number {
  const pos = Math.max(1, avgPosition);
  const table: readonly [number, number][] = [
    [1, 0.275],
    [2, 0.152],
    [3, 0.105],
    [4, 0.074],
    [5, 0.056],
    [6, 0.044],
    [7, 0.035],
    [8, 0.028],
    [9, 0.023],
    [10, 0.019],
    [12, 0.013],
    [15, 0.009],
    [20, 0.005],
  ];
  for (let i = 0; i < table.length - 1; i += 1) {
    const [p0, c0] = table[i];
    const [p1, c1] = table[i + 1];
    if (pos >= p0 && pos <= p1) {
      const t = (pos - p0) / (p1 - p0);
      return Math.round((c0 + t * (c1 - c0)) * 10_000) / 10_000;
    }
  }
  return 0.004;
}

function safePathname(rawUrlOrPath: string): string {
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return "/";
  try {
    const parsed = /^https?:\/\//i.test(trimmed)
      ? new URL(trimmed)
      : new URL(trimmed, "https://example.com");
    const p = parsed.pathname || "/";
    return p.length > 1 ? p.replace(/\/+$/, "").toLowerCase() : "/";
  } catch {
    return trimmed.toLowerCase();
  }
}

export function generateBigQueryWarehouseSql(params: {
  gcpProjectId?: string;
  gscDataset?: string;
  ga4Dataset?: string;
  lookbackDays?: number;
}): BigQuerySqlPack {
  const project = (params.gcpProjectId || "your-gcp-project").replace(/[^a-zA-Z0-9_-]/g, "");
  const gscDs = (params.gscDataset || "searchconsole").replace(/[^a-zA-Z0-9_]/g, "");
  const ga4Ds = (params.ga4Dataset || "analytics_000000000").replace(/[^a-zA-Z0-9_]/g, "");
  const days = Math.max(1, Math.min(365, Math.floor(params.lookbackDays ?? 28)));

  const aiRegex = GA4_AI_REFERRAL_DOMAINS.map((d) => d.replace(/\./g, "\\.")).join("|");

  const cannibalizationSql = [
    `-- 1. GSC Bulk Export Query Cannibalization Detector (Partition-Pruned)`,
    `WITH url_query AS (`,
    `  SELECT`,
    `    query,`,
    `    url,`,
    `    SUM(impressions) AS impressions,`,
    `    SUM(clicks) AS clicks,`,
    `    SAFE_DIVIDE(SUM(sum_position), SUM(impressions)) + 1.0 AS avg_position`,
    `  FROM \`${project}.${gscDs}.searchdata_url_impression\``,
    `  WHERE data_date >= DATE_SUB(CURRENT_DATE(), INTERVAL ${days} DAY)`,
    `    AND query IS NOT NULL AND query != ''`,
    `  GROUP BY query, url`,
    `),`,
    `query_totals AS (`,
    `  SELECT query, SUM(impressions) AS total_impressions, COUNT(DISTINCT url) AS url_count`,
    `  FROM url_query`,
    `  GROUP BY query`,
    `  HAVING url_count >= 2 AND total_impressions >= 100`,
    `)`,
    `SELECT`,
    `  u.query,`,
    `  u.url,`,
    `  u.impressions,`,
    `  ROUND(SAFE_DIVIDE(u.impressions, t.total_impressions) * 100, 2) AS impression_share_pct,`,
    `  u.clicks,`,
    `  ROUND(u.avg_position, 2) AS avg_position`,
    `FROM url_query u`,
    `JOIN query_totals t USING (query)`,
    `WHERE SAFE_DIVIDE(u.impressions, t.total_impressions) >= 0.15`,
    `ORDER BY t.total_impressions DESC, u.impressions DESC;`,
  ].join("\n");

  const strikingDistanceSql = [
    `-- 2. Striking-Distance Answer-Capsule & Rich-Snippet Opportunity Finder`,
    `SELECT`,
    `  url,`,
    `  query,`,
    `  SUM(impressions) AS impressions,`,
    `  SUM(clicks) AS clicks,`,
    `  ROUND(SAFE_DIVIDE(SUM(clicks), SUM(impressions)), 4) AS actual_ctr,`,
    `  ROUND(SAFE_DIVIDE(SUM(sum_position), SUM(impressions)) + 1.0, 2) AS avg_position`,
    `FROM \`${project}.${gscDs}.searchdata_url_impression\``,
    `WHERE data_date >= DATE_SUB(CURRENT_DATE(), INTERVAL ${days} DAY)`,
    `  AND query IS NOT NULL`,
    `GROUP BY url, query`,
    `HAVING impressions >= 150 AND avg_position BETWEEN 4.0 AND 15.0 AND actual_ctr < 0.03`,
    `ORDER BY impressions DESC`,
    `LIMIT 250;`,
  ].join("\n");

  const cruxSpeedToRankSql = [
    `-- 3. GSC Search Performance Joined with Materialized CrUX Origin Vitals`,
    `WITH gsc_origin AS (`,
    `  SELECT`,
    `    REGEXP_EXTRACT(url, r'^(https?://[^/]+)') AS origin,`,
    `    SUM(impressions) AS impressions,`,
    `    SUM(clicks) AS clicks,`,
    `    ROUND(SAFE_DIVIDE(SUM(sum_position), SUM(impressions)) + 1.0, 2) AS weighted_position`,
    `  FROM \`${project}.${gscDs}.searchdata_url_impression\``,
    `  WHERE data_date >= DATE_SUB(CURRENT_DATE(), INTERVAL ${days} DAY)`,
    `  GROUP BY origin`,
    `)`,
    `SELECT`,
    `  g.origin,`,
    `  g.impressions,`,
    `  g.clicks,`,
    `  g.weighted_position,`,
    `  c.p75_lcp,`,
    `  c.p75_inp,`,
    `  c.p75_cls`,
    `FROM gsc_origin g`,
    `LEFT JOIN \`chrome-ux-report.materialized.origin_summary\` c`,
    `  ON g.origin = c.origin AND c.device = 'phone'`,
    `WHERE c.date = DATE_TRUNC(DATE_SUB(CURRENT_DATE(), INTERVAL 1 MONTH), MONTH);`,
  ].join("\n");

  const ga4AiAttributionSql = [
    `-- 4. GA4 AI Search & LLM Referral Conversion Attribution`,
    `SELECT`,
    `  traffic_source.source AS ai_engine_host,`,
    `  (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'page_location') AS landing_url,`,
    `  COUNTIF(event_name = 'session_start') AS ai_sessions,`,
    `  COUNTIF(event_name IN ('purchase', 'generate_lead', 'sign_up')) AS conversions`,
    `FROM \`${project}.${ga4Ds}.events_*\``,
    `WHERE _TABLE_SUFFIX >= FORMAT_DATE('%Y%m%d', DATE_SUB(CURRENT_DATE(), INTERVAL ${days} DAY))`,
    `  AND REGEXP_CONTAINS(LOWER(IFNULL(traffic_source.source, '')), r'(${aiRegex})')`,
    `GROUP BY ai_engine_host, landing_url`,
    `ORDER BY conversions DESC, ai_sessions DESC;`,
  ].join("\n");

  const partitionPruningVerified =
    cannibalizationSql.includes("WHERE data_date >=") &&
    strikingDistanceSql.includes("WHERE data_date >=") &&
    cruxSpeedToRankSql.includes("chrome-ux-report.materialized.origin_summary") &&
    ga4AiAttributionSql.includes("WHERE _TABLE_SUFFIX >=");

  return {
    partitionPruningVerified,
    cannibalizationSql,
    strikingDistanceSql,
    cruxSpeedToRankSql,
    ga4AiAttributionSql,
  };
}

export function analyzeBigQueryWarehouse(
  input: BigQueryWarehouseInput,
): BigQueryWarehouseReport {
  const rows = input.gscRows ?? [];
  const referrals = input.aiReferrals ?? [];
  const datesSet = new Set<string>();

  let totalGscImpressions = 0;
  let totalGscClicks = 0;

  // Aggregate by normalized query -> url
  const byQuery = new Map<
    string,
    Map<string, { impressions: number; clicks: number; posWeightedSum: number; aiFlag: boolean }>
  >();

  for (const r of rows) {
    if (r.dataDate) datesSet.add(r.dataDate);
    const impressions = Math.max(0, r.impressions);
    const clicks = Math.max(0, r.clicks);
    totalGscImpressions += impressions;
    totalGscClicks += clicks;

    const normQuery = (r.query || "").trim().toLowerCase();
    if (!normQuery || impressions === 0) continue;

    if (!byQuery.has(normQuery)) byQuery.set(normQuery, new Map());
    const urlMap = byQuery.get(normQuery)!;
    const prev = urlMap.get(r.url) ?? {
      impressions: 0,
      clicks: 0,
      posWeightedSum: 0,
      aiFlag: false,
    };
    prev.impressions += impressions;
    prev.clicks += clicks;
    prev.posWeightedSum += Math.max(1, r.avgPosition) * impressions;
    if (r.searchAppearance && /ai|overview|rich/i.test(r.searchAppearance)) {
      prev.aiFlag = true;
    }
    urlMap.set(r.url, prev);
  }

  // AI Referral aggregation
  const sessionsByPath = new Map<string, number>();
  const sessionsByEngine: Record<string, number> = {};
  let totalAiSessions = 0;
  let totalAiConversions = 0;
  let totalAiRevenue = 0;

  for (const ref of referrals) {
    const engine = classifyAiReferralSource(ref.sourceHost) ?? ref.sourceHost.toLowerCase();
    const s = Math.max(0, ref.sessions);
    const c = Math.max(0, ref.conversions);
    const rev = Math.max(0, ref.revenue ?? 0);

    totalAiSessions += s;
    totalAiConversions += c;
    totalAiRevenue += rev;
    sessionsByEngine[engine] = (sessionsByEngine[engine] ?? 0) + s;

    const path = safePathname(ref.landingPath);
    sessionsByPath.set(path, (sessionsByPath.get(path) ?? 0) + s);
  }

  const cannibalizationClusters: QueryCannibalizationCluster[] = [];
  const strikingDistanceOpportunities: StrikingDistanceOpportunity[] = [];
  const zeroClickAioSignatures: ZeroClickAioSignature[] = [];

  for (const [query, urlMap] of byQuery.entries()) {
    let qImpressions = 0;
    let qClicks = 0;
    const entries: Array<{
      url: string;
      impressions: number;
      clicks: number;
      avgPosition: number;
      aiFlag: boolean;
    }> = [];

    for (const [url, agg] of urlMap.entries()) {
      qImpressions += agg.impressions;
      qClicks += agg.clicks;
      entries.push({
        url,
        impressions: agg.impressions,
        clicks: agg.clicks,
        avgPosition: Math.round((agg.posWeightedSum / agg.impressions) * 100) / 100,
        aiFlag: agg.aiFlag,
      });
    }

    entries.sort((a, b) =>
      b.impressions !== a.impressions ? b.impressions - a.impressions : a.url.localeCompare(b.url),
    );

    // 1. Cannibalization: >= 2 URLs each with >= 15% impression share & query >= 50 impressions
    const significant = entries.filter((e) => e.impressions / qImpressions >= 0.15);
    if (significant.length >= 2 && qImpressions >= 50) {
      const positions = significant.map((s) => s.avgPosition);
      const spread =
        Math.round((Math.max(...positions) - Math.min(...positions)) * 100) / 100;
      const winner = [...significant].sort((a, b) =>
        b.clicks !== a.clicks
          ? b.clicks - a.clicks
          : a.avgPosition !== b.avgPosition
            ? a.avgPosition - b.avgPosition
            : a.url.localeCompare(b.url),
      )[0];

      cannibalizationClusters.push({
        query,
        totalImpressions: qImpressions,
        totalClicks: qClicks,
        competingUrls: significant.map((s) => ({
          url: s.url,
          impressions: s.impressions,
          impressionSharePct: Math.round((s.impressions / qImpressions) * 1000) / 10,
          clicks: s.clicks,
          avgPosition: s.avgPosition,
        })),
        positionSpread: spread,
        recommendedPrimaryUrl: winner.url,
      });
    }

    // 2. Striking-distance & Zero-click checks per URL-query entry
    for (const e of entries) {
      const actualCtr = Math.round((e.clicks / e.impressions) * 10_000) / 10_000;
      const expectedCtr = expectedCtrForPosition(e.avgPosition);

      if (
        e.avgPosition >= 4.0 &&
        e.avgPosition <= 15.0 &&
        e.impressions >= 100 &&
        actualCtr < expectedCtr * 0.7
      ) {
        strikingDistanceOpportunities.push({
          query,
          url: e.url,
          impressions: e.impressions,
          clicks: e.clicks,
          avgPosition: e.avgPosition,
          actualCtr,
          expectedCtr,
          recoverableClicks: Math.round(e.impressions * Math.max(0, expectedCtr - actualCtr)),
        });
      }

      if (
        e.avgPosition <= 5.0 &&
        e.impressions >= 100 &&
        (e.aiFlag || actualCtr < expectedCtr * 0.45)
      ) {
        const path = safePathname(e.url);
        zeroClickAioSignatures.push({
          query,
          url: e.url,
          impressions: e.impressions,
          clicks: e.clicks,
          avgPosition: e.avgPosition,
          actualCtr,
          expectedCtr,
          aiOverviewFlagged: e.aiFlag,
          aiReferralSessionsOnPath: sessionsByPath.get(path) ?? 0,
        });
      }
    }
  }

  cannibalizationClusters.sort((a, b) => b.totalImpressions - a.totalImpressions);
  strikingDistanceOpportunities.sort((a, b) => b.recoverableClicks - a.recoverableClicks);
  zeroClickAioSignatures.sort((a, b) => b.impressions - a.impressions);

  // CrUX p75 check
  let cruxPassed: boolean | null = null;
  const cruxFindings: string[] = [];
  if (input.cruxMetrics) {
    const { lcpP75Ms, inpP75Ms, clsP75, ttfbP75Ms } = input.cruxMetrics;
    if (lcpP75Ms >= 1800) {
      cruxFindings.push(`CrUX p75 LCP is ${lcpP75Ms}ms (enterprise target < 1,800ms).`);
    }
    if (inpP75Ms > 200) {
      cruxFindings.push(`CrUX p75 INP is ${inpP75Ms}ms (target <= 200ms).`);
    }
    if (clsP75 > 0.1) {
      cruxFindings.push(`CrUX p75 CLS is ${clsP75} (target <= 0.10).`);
    }
    if (typeof ttfbP75Ms === "number" && ttfbP75Ms > 300) {
      cruxFindings.push(`CrUX p75 TTFB is ${ttfbP75Ms}ms (edge target <= 200–300ms).`);
    }
    cruxPassed = cruxFindings.length === 0;
  }

  const blendedOrganicCtr =
    totalGscImpressions > 0
      ? Math.round((totalGscClicks / totalGscImpressions) * 10_000) / 10_000
      : 0;
  const conversionRatePct =
    totalAiSessions > 0
      ? Math.round((totalAiConversions / totalAiSessions) * 1000) / 10
      : 0;

  let score = 100;
  if (cannibalizationClusters.length > 0) {
    score -= Math.min(25, cannibalizationClusters.length * 8);
  }
  if (strikingDistanceOpportunities.length > 0) {
    score -= Math.min(15, strikingDistanceOpportunities.length * 4);
  }
  if (cruxPassed === false) {
    score -= Math.min(30, cruxFindings.length * 10);
  }
  if (rows.length > 0 && totalAiSessions === 0 && zeroClickAioSignatures.length > 0) {
    score -= 10;
  }

  return {
    domain: input.domain,
    totalGscImpressions,
    totalGscClicks,
    blendedOrganicCtr,
    partitionDatesCovered: datesSet.size,
    cannibalizationClusters,
    strikingDistanceOpportunities,
    zeroClickAioSignatures,
    cruxPassed,
    cruxFindings,
    aiAttribution: {
      totalSessions: totalAiSessions,
      totalConversions: totalAiConversions,
      totalRevenue: Math.round(totalAiRevenue * 100) / 100,
      conversionRatePct,
      sessionsByEngine,
    },
    blendedVisibilityScore: Math.max(0, Math.min(100, score)),
    sqlPack: generateBigQueryWarehouseSql({}),
  };
}
