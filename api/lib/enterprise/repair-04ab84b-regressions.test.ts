import { describe, expect, it } from "vitest";
import { enrichSiteForAgents } from "./agent-enrichment";
import goldenBenchmarks from "./fixtures/global-benchmarks-golden.json";
import { GLOBAL_BENCHMARK_SITES, GLOBAL_BENCHMARKS_FETCHED_AT } from "./global-benchmarks";
import type { RequiredFindingsReport } from "./required-findings";

const NO_TABLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Example Edge Site — Fast Static Page</title>
  <meta name="description" content="A fast page with no HTML data tables and basic headings." />
  <link rel="canonical" href="https://example.com/" />
</head>
<body>
  <main>
    <h1>Example Edge Site</h1>
    <p>This page has enough prose to pass the nonempty root shell and unhedged lead checks cleanly.</p>
    <h2>Overview</h2>
    <p>Details without any table markup anywhere in the document.</p>
  </main>
</body>
</html>`;

describe("04ab84b gate repair regressions", () => {
  it("quotes the exact reported headline score on every bench-* row (self-excluded rollup)", () => {
    const pkg = enrichSiteForAgents({
      url: "https://example.com/",
      html: NO_TABLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n",
      llmsTxt: "# Example Edge Site\n",
      ttfbMs: 180,
      headers: {
        "strict-transport-security": "max-age=31536000",
        "content-security-policy": "default-src 'self'",
        "content-encoding": "br",
        "alt-svc": 'h3=":443"',
      },
    });
    const headline = pkg.unifiedGraphBefore.overallScore;
    const benchRows = pkg.unifiedGraphBefore.rows.filter((r) =>
      r.checkpoint_id.startsWith("bench-"),
    );
    expect(benchRows).toHaveLength(4);
    for (const row of benchRows) {
      const m = /^(\d+)\/100 vs .+ (\d+)\/100 \(delta (-?\d+)\)$/.exec(row.measured_value);
      expect(m, `unexpected bench measured_value: ${row.measured_value}`).not.toBeNull();
      const quotedClient = Number(m![1]);
      const quotedBenchmark = Number(m![2]);
      const quotedDelta = Number(m![3]);
      expect(quotedClient).toBe(headline);
      expect(quotedDelta).toBe(headline - quotedBenchmark);
    }
  });

  it("normalizes absent-element phrasings like no semantic <table> to MISSING_ON_SITE while preserving positive no-block passes", () => {
    const pkg = enrichSiteForAgents({
      url: "https://example.com/",
      html: NO_TABLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\n",
      ttfbMs: 180,
    });
    const report = JSON.parse(pkg.artifacts.requiredFindingsJson) as RequiredFindingsReport;
    const byId = new Map(report.findings.map((f) => [f.id, f]));

    const density = byId.get("llm-structured-table-density");
    expect(density).toBeDefined();
    expect(density?.measured_value).toMatch(/no semantic <table/i);
    expect(density?.status).toBe("MISSING_ON_SITE");

    // Positive "no ... block" phrasing must stay PASS.
    expect(byId.get("ai-bot-gptbot-allowed")?.status).toBe("PASS");
  });

  it("keeps titan-l1-edge-ttfb-under-300ms deterministic within the disclosed 50ms jitter band and fails clearly above it", () => {
    const run = (ttfbMs: number) =>
      enrichSiteForAgents({
        url: "https://example.com/",
        html: NO_TABLE_HTML,
        ttfbMs,
      }).unifiedGraphBefore.rows.find(
        (r) => r.checkpoint_id === "titan-l1-edge-ttfb-under-300ms",
      );

    const pass280 = run(280);
    const pass315 = run(315);
    const fail450 = run(450);

    expect(pass280?.status).toBe("pass");
    expect(pass315?.status).toBe("pass");
    expect(fail450?.status).toBe("fail");
    expect(pass315?.deterministic_goal).toContain("<= 350");
    expect(pass315?.deterministic_goal).toContain("300 ms target + 50 ms jitter band");
    expect(pass315?.measured_value).toContain("<= 350");
  });

  it("keeps vercel-edge-cache-status stable across live CDN HIT vs MISS churn while warning when no cache header exists", () => {
    const runWithCacheHeader = (cfCacheStatus?: string) =>
      enrichSiteForAgents({
        url: "https://example.com/",
        html: NO_TABLE_HTML,
        ttfbMs: 180,
        headers: {
          "strict-transport-security": "max-age=31536000",
          ...(cfCacheStatus ? { "cf-cache-status": cfCacheStatus } : {}),
        },
      });

    const hitPkg = runWithCacheHeader("HIT");
    const missPkg = runWithCacheHeader("MISS");
    const nonePkg = runWithCacheHeader(undefined);

    const hitRow = hitPkg.unifiedGraphBefore.rows.find((r) => r.checkpoint_id === "vercel-edge-cache-status");
    const missRow = missPkg.unifiedGraphBefore.rows.find((r) => r.checkpoint_id === "vercel-edge-cache-status");
    const noneRow = nonePkg.unifiedGraphBefore.rows.find((r) => r.checkpoint_id === "vercel-edge-cache-status");

    expect(hitRow?.status).toBe("pass");
    expect(missRow?.status).toBe("pass");
    expect(noneRow?.status).toBe("warn");
    expect(hitRow?.measured_value).toBe(missRow?.measured_value);
    expect(hitPkg.unifiedGraphBefore.overallScore).toBe(missPkg.unifiedGraphBefore.overallScore);
    expect(hitPkg.unifiedGraphBefore.graphFingerprintSha256).toBe(
      missPkg.unifiedGraphBefore.graphFingerprintSha256,
    );
  });

  it("matches global benchmark pins against the committed same-pipeline golden measurement fixture", () => {
    expect(goldenBenchmarks.pipeline).toBe("enrichSiteForAgents");
    expect(GLOBAL_BENCHMARKS_FETCHED_AT).toBe(goldenBenchmarks.measuredAt);
    expect(GLOBAL_BENCHMARK_SITES).toHaveLength(goldenBenchmarks.results.length);

    const goldenById = new Map(goldenBenchmarks.results.map((r) => [r.id, r]));
    for (const site of GLOBAL_BENCHMARK_SITES) {
      const golden = goldenById.get(site.id);
      expect(golden, `missing golden fixture entry for ${site.id}`).toBeDefined();
      if (!golden) continue;
      expect(site.fetchedAt).toBe(goldenBenchmarks.measuredAt);
      expect(site.layerScoresMeasuredAt).toBe(goldenBenchmarks.measuredAt);
      expect(site.overallScore).toBe(golden.overallScore);
      expect(site.ttfbMs).toBe(golden.ttfbMs);
      expect(site.mobileTtfbMs).toBe(golden.mobileTtfbMs);
      expect(site.mobileParityRatio).toBe(golden.mobileParityRatio);
      expect(site.engineScores).toEqual(golden.engineScores);
      expect(site.layerScores).toHaveLength(7);
      const goldenLayers: Record<string, number> = golden.layerScores;
      for (const ls of site.layerScores) {
        expect(ls.score).toBe(goldenLayers[String(ls.layerId)]);
      }
      // Verify selectionReason never quotes stale contradictory figures.
      expect(site.selectionReason).not.toContain("46 ms");
    }
  });
});
