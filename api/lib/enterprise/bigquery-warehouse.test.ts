import { describe, expect, it } from "vitest";
import {
  analyzeBigQueryWarehouse,
  generateBigQueryWarehouseSql,
} from "./bigquery-warehouse";

describe("BigQuery Enterprise SEO Warehouse & Attribution Engine (bigquery-warehouse)", () => {
  it("detects GSC query cannibalization, striking-distance CTR residuals, and AI Overview zero-click absorption", () => {
    const report = analyzeBigQueryWarehouse({
      domain: "apexmedspa.example.com",
      gscRows: [
        // Cannibalized query across 2 URLs
        {
          dataDate: "2026-12-20",
          url: "https://apexmedspa.example.com/services/peptide-therapy",
          query: "peptide therapy naples",
          clicks: 22,
          impressions: 600,
          avgPosition: 4.2,
          device: "MOBILE",
        },
        {
          dataDate: "2026-12-20",
          url: "https://apexmedspa.example.com/blog/peptide-guide",
          query: "peptide therapy naples",
          clicks: 8,
          impressions: 400,
          avgPosition: 7.8,
          device: "MOBILE",
        },
        // Striking-distance low-CTR opportunity (pos 6.5, 1200 impressions, 6 clicks = 0.5% CTR vs ~4.5% expected)
        {
          dataDate: "2026-12-20",
          url: "https://apexmedspa.example.com/pricing",
          query: "trt clinic cost per month",
          clicks: 6,
          impressions: 1200,
          avgPosition: 6.5,
          device: "MOBILE",
        },
        // Zero-click AI Overview signature (pos 2.1, 2000 impressions, 12 clicks = 0.6% CTR)
        {
          dataDate: "2026-12-20",
          url: "https://apexmedspa.example.com/what-is-nad-therapy",
          query: "what is nad iv therapy benefits",
          clicks: 12,
          impressions: 2000,
          avgPosition: 2.1,
          searchAppearance: "AI_OVERVIEW",
          device: "MOBILE",
        },
      ],
      cruxMetrics: {
        lcpP75Ms: 1420,
        inpP75Ms: 110,
        clsP75: 0.02,
        ttfbP75Ms: 135,
      },
      aiReferrals: [
        {
          sourceHost: "perplexity.ai",
          landingPath: "/what-is-nad-therapy",
          sessions: 85,
          conversions: 9,
          revenue: 2655,
        },
        {
          sourceHost: "chatgpt.com",
          landingPath: "/pricing",
          sessions: 120,
          conversions: 18,
          revenue: 5310,
        },
      ],
    });

    expect(report.cannibalizationClusters.length).toBe(1);
    expect(report.cannibalizationClusters[0].query).toBe("peptide therapy naples");
    expect(report.cannibalizationClusters[0].recommendedPrimaryUrl).toBe(
      "https://apexmedspa.example.com/services/peptide-therapy",
    );

    expect(report.strikingDistanceOpportunities.length).toBeGreaterThanOrEqual(1);
    expect(
      report.strikingDistanceOpportunities.some((o) => o.query === "trt clinic cost per month"),
    ).toBe(true);

    expect(report.zeroClickAioSignatures.length).toBeGreaterThanOrEqual(1);
    expect(report.zeroClickAioSignatures[0].aiReferralSessionsOnPath).toBe(85);
    expect(report.cruxPassed).toBe(true);
    expect(report.aiAttribution.totalSessions).toBe(205);
    expect(report.aiAttribution.totalConversions).toBe(27);
  });

  it("generates partition-pruned BigQuery Standard SQL joining GSC, materialized CrUX, and GA4 AI referrals", () => {
    const sqlPack = generateBigQueryWarehouseSql({
      gcpProjectId: "enterprise-seo-prod",
      gscDataset: "searchconsole",
      ga4Dataset: "analytics_401928374",
      lookbackDays: 28,
    });

    expect(sqlPack.partitionPruningVerified).toBe(true);
    expect(sqlPack.cannibalizationSql).toContain("searchdata_url_impression");
    expect(sqlPack.cannibalizationSql).toContain("WHERE data_date >=");
    expect(sqlPack.cruxSpeedToRankSql).toContain("chrome-ux-report.materialized.origin_summary");
    expect(sqlPack.ga4AiAttributionSql).toContain("perplexity\\.ai");
    expect(sqlPack.ga4AiAttributionSql).toContain("chatgpt\\.com");
  });
});
