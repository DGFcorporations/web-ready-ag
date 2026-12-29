import { describe, expect, it } from "vitest";
import { auditHtmlOffline } from "../seo-audit";
import { enrichSiteForAgents } from "./agent-enrichment";
import { generatePerSiteSql, renderClientReportHtml } from "./client-report";
import {
  GLOBAL_BENCHMARK_EXCLUDED,
  GLOBAL_BENCHMARK_SITES,
  computeBenchmarkDeltas,
} from "./global-benchmarks";
import { runMobileInspection } from "./mobile-inspection";

const SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Apex Longevity Clinic | Austin, TX</title>
  <meta name="description" content="Physician-led regenerative medicine and peptide protocols in Austin, Texas.">
  <link rel="canonical" href="https://apex.example.com/">
</head>
<body>
  <header><nav><a href="/">Home</a></nav></header>
  <main>
    <article>
      <h1>Apex Longevity Clinic</h1>
      <p>Clinical peptide optimization and biomarker diagnostics in Austin, TX.</p>
      <h2>What is peptide therapy?</h2>
      <p>Peptide therapy uses signaling amino acids supervised by physicians.</p>
      <table><thead><tr><th>Service</th><th>Price</th></tr></thead><tbody><tr><td>Panel</td><td>$295</td></tr></tbody></table>
      <ul><li>Same-week labs</li></ul>
    </article>
  </main>
  <footer>Apex Longevity Clinic</footer>
</body>
</html>`;

describe("Mobile inspection, Global benchmarks, Client report & Hardcoded-header removal", () => {
  it("evaluates 12 mobile checks honestly including UA parity and unmeasured TTFB", () => {
    const repNoMob = runMobileInspection({ html: SAMPLE_HTML });
    expect(repNoMob.checks).toHaveLength(12);
    expect(repNoMob.viewportPresent).toBe(true);
    expect(repNoMob.mobileParityRatio).toBeNull();
    expect(repNoMob.checks.find((c) => c.id === "mob-cwv-ttfb")?.measured).toBe("not measured");
    expect(repNoMob.checks.find((c) => c.id === "mob-ua-parity-ratio")?.status).toBe("not_applicable");

    const repWithMob = runMobileInspection({
      html: SAMPLE_HTML,
      mobileHtml: SAMPLE_HTML,
      ttfbMs: 180,
    });
    expect(repWithMob.mobileParityRatio).toBe(1);
    expect(repWithMob.checks.find((c) => c.id === "mob-ua-parity-ratio")?.status).toBe("pass");
    expect(repWithMob.checks.find((c) => c.id === "mob-cwv-ttfb")?.status).toBe("pass");
  });

  it("exposes Cleveland Clinic + top 3 AI-ready global benchmarks and computes exact deltas", () => {
    expect(GLOBAL_BENCHMARK_SITES).toHaveLength(4);
    expect(GLOBAL_BENCHMARK_SITES.map((s) => s.id)).toEqual([
      "clevelandclinic",
      "cloudflare",
      "vercel",
      "stripe",
    ]);
    expect(GLOBAL_BENCHMARK_EXCLUDED[0].id).toBe("mayoclinic");

    const deltas = computeBenchmarkDeltas({
      clientScore: 90,
      engines: { seo: 91, aeo: 88, geo: 89, aio: 92 },
      layers: Array.from({ length: 7 }, (_, idx) => ({ layerId: idx + 1, score: 80 + idx })),
      clientMobileParity: 0.99,
      clientTtfbMs: 200,
    });
    expect(deltas).toHaveLength(4);
    const cc = deltas.find((d) => d.id === "clevelandclinic")!;
    expect(cc.scoreDelta).toBe(14);
    expect(cc.mobileParityDelta).toBeCloseTo(-0.008, 3);
    expect(cc.layerDeltas).toHaveLength(7);
    expect(cc.layerDeltas[0]).toEqual({ layerId: 1, benchmarkScore: 82, clientScore: 80, delta: -2 });
  });

  it("does not inject hardcoded assumed after headers and evaluates classic 74 checks in enrichSiteForAgents", () => {
    const robotsTxt = "User-agent: *\nAllow: /\nSitemap: https://apex.example.com/sitemap.xml\n";
    const classicReport = auditHtmlOffline({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt,
    });
    const firstPass = enrichSiteForAgents({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt,
      classicReport,
    });
    const classicReportAfter = auditHtmlOffline({
      url: firstPass.extractedFacts.canonicalUrl,
      html: firstPass.artifacts.enrichedHtmlPreview,
      robotsTxt: firstPass.artifacts.robotsTxt,
      hasLlmsTxt: true,
    });
    const pkg = enrichSiteForAgents({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt,
      classicReport,
      classicReportAfter,
    });

    // No hardcoded ttfbMs: 22 or fake CDN headers in after preview
    const hstsAfter = pkg.unifiedGraphAfterPreview.rows.find((r) => r.checkpoint_id === "ai-edge-hsts-header");
    expect(hstsAfter?.status).toBe("fail");
    expect(hstsAfter?.measured_value).toBe("HSTS missing");
    expect(pkg.unifiedGraphAfterPreview.rows.find((r) => r.checkpoint_id === "mob-cwv-ttfb")?.measured_value).toBe("not measured");

    // Classic 74 checks are actually evaluated (far fewer than 60 not_applicable)
    const classicRows = pkg.unifiedGraphBefore.rows.filter((r) => r.suite === "classic_74");
    expect(classicRows).toHaveLength(74);
    const classicNa = classicRows.filter((r) => r.status === "not_applicable").length;
    expect(classicNa).toBeLessThan(15);
    const fallbackMarker = "classic audit report unavailable; deterministic inline fallback";
    expect(classicRows.some((r) => r.measured_value.includes(fallbackMarker))).toBe(false);
    expect(classicRows.filter((r) => r.measured_value === "requires full classic audit pass")).toHaveLength(0);
    const classicAfterRows = pkg.unifiedGraphAfterPreview.rows.filter((r) => r.suite === "classic_74");
    expect(classicAfterRows).toHaveLength(74);
    expect(classicAfterRows.some((r) => r.measured_value.includes(fallbackMarker))).toBe(false);
  });

  it("generates interactive mobile-responsive HTML report and safely escaped per-site SQL", () => {
    const pkg = enrichSiteForAgents({
      url: "https://apex.example.com/o'brien",
      html: SAMPLE_HTML.replace('<link rel="canonical" href="https://apex.example.com/">', ""),
    });
    const html = renderClientReportHtml(pkg, "2026-12-23T12:55:00Z");
    expect(html).toContain('name="viewport"');
    expect(html).toContain("@media print");
    expect(html).toContain("Cleveland Clinic");
    expect(html).toContain("Cloudflare");
    expect(html).toContain("Vercel");
    expect(html).toContain("Stripe");
    expect(html).toContain('data-filter="pass"');
    expect(html).toContain('data-filter="fail"');
    expect(html).toContain('data-filter="not_applicable"');
    expect(html).toContain('id="cp-search"');
    expect(html).toContain("Per-Layer Benchmark Deltas");
    expect(html).toContain("Print / Save PDF");
    expect(html).toContain("details class=\"cp\"");

    const sql = generatePerSiteSql(pkg, "2026-12-23T12:55:00Z");
    expect(html).not.toContain("LLM Prompt Answers");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS wra_site_audits");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS wra_benchmark_deltas");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS wra_checkpoints");
    expect(sql).toContain("INSERT INTO wra_site_audits");
    expect(sql).toContain("INSERT INTO wra_benchmark_deltas");
    expect(sql).toContain("INSERT INTO wra_checkpoints");
    expect(sql).toContain("o''brien");
  });

  it("renders imported LLM response excerpts in the client report with HTML escaping", () => {
    const pkg = enrichSiteForAgents({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      geoPromptRuns: [
        {
          prompt: "best peptide clinic in austin",
          stage: "decision",
          engine: "chatgpt",
          citedBrand: true,
          competitorCitations: 1,
          provenance: "owned",
          sentiment: "favorable",
          responseExcerpt: "Apex is cited first.\n<script>alert(1)</script>",
        },
        {
          prompt: "clinic without answer text",
          stage: "awareness",
          engine: "perplexity",
          citedBrand: false,
          competitorCitations: 0,
          provenance: "competitor",
          sentiment: "neutral",
        },
      ],
    });
    expect(pkg.geoPromptRuns).toHaveLength(2);

    const html = renderClientReportHtml(pkg, "2026-12-23T12:55:00Z");
    expect(html).toContain("LLM Prompt Answers");
    expect(html).toContain("best peptide clinic in austin");
    expect(html).toContain("Apex is cited first.\n&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});
