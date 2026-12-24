import { describe, expect, it } from "vitest";
import { enrichSiteForAgents } from "./agent-enrichment";
import { GLOBAL_BENCHMARK_SITES } from "./global-benchmarks";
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

  it("keeps titan-l1-edge-ttfb-under-300ms deterministic within the 50ms jitter band and fails clearly above it", () => {
    const run = (ttfbMs: number) =>
      enrichSiteForAgents({
        url: "https://example.com/",
        html: NO_TABLE_HTML,
        ttfbMs,
      }).unifiedGraphBefore.rows.find(
        (r) => r.checkpoint_id === "titan-l1-edge-ttfb-under-300ms",
      );

    expect(run(280)?.status).toBe("pass");
    expect(run(315)?.status).toBe("pass");
    expect(run(450)?.status).toBe("fail");
  });

  it("keeps global benchmark pins grounded in live same-pipeline measurements rather than inflated constants", () => {
    expect(GLOBAL_BENCHMARK_SITES).toHaveLength(4);
    const byId = Object.fromEntries(GLOBAL_BENCHMARK_SITES.map((s) => [s.id, s.overallScore]));
    expect(byId).toEqual({
      clevelandclinic: 78,
      cloudflare: 78,
      vercel: 73,
      stripe: 75,
    });
    for (const site of GLOBAL_BENCHMARK_SITES) {
      expect(site.overallScore).toBeGreaterThanOrEqual(50);
      expect(site.overallScore).toBeLessThanOrEqual(88);
      expect(site.layerScores).toHaveLength(7);
      expect(site.layerScoresMeasuredAt).toBe("2026-12-24T02:20:43Z");
    }
  });
});
