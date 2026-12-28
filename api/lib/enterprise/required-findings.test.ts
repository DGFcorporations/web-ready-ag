// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { gradeFor } from "../seo-audit/grades";
import { auditHtmlOffline } from "../seo-audit";
import { sha256Hex } from "./deterministic-ml";
import { enrichSiteForAgents } from "./agent-enrichment";
import { generatePerSiteSql } from "./client-report";
import { buildRequiredFindings, serializeRequiredFindingsJson, type RequiredFindingsReport } from "./required-findings";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");

const SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Apex Longevity Clinic | Austin, TX</title>
  <meta name="description" content="Physician-led regenerative medicine and peptide protocols in Austin, Texas.">
  <link rel="canonical" href="https://apex.example.com/">
</head>
<body>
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
</body>
</html>`;

const INPUT = {
  url: "https://apex.example.com/",
  html: SAMPLE_HTML,
  robotsTxt: "User-agent: *\nAllow: /\nSitemap: https://apex.example.com/sitemap.xml\n",
  sitemapXml: "<?xml version=\"1.0\"?><urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\"></urlset>",
  ttfbMs: 180,
  mobileHtml: SAMPLE_HTML,
  mobileTtfbMs: 190,
} as const;

function parseFindings(json: string): RequiredFindingsReport {
  return JSON.parse(json) as RequiredFindingsReport;
}

describe("deterministic required findings contract", () => {
  it("emits all 232 rows in fixed order with byte-identical JSON and Markdown for identical inputs", () => {
    const pkg1 = enrichSiteForAgents({ ...INPUT });
    const pkg2 = enrichSiteForAgents({ ...INPUT });

    expect(pkg1.artifacts.requiredFindingsJson).toBe(pkg2.artifacts.requiredFindingsJson);
    expect(pkg1.artifacts.requiredFindingsMd).toBe(pkg2.artifacts.requiredFindingsMd);
    expect(sha256Hex(pkg1.artifacts.requiredFindingsJson)).toBe(sha256Hex(pkg2.artifacts.requiredFindingsJson));

    const parsed = parseFindings(pkg1.artifacts.requiredFindingsJson);
    expect(parsed.schema_version).toBe("wra-required-findings/v1");
    expect(parsed.execution_contract.version).toBe("wra-agent-execution-contract/v1");
    expect(parsed.execution_contract.deterministic_flow).toContain(
      "07_evaluate_layer_integrity_7_from_base_evidence_rollups",
    );
    expect(parsed.execution_contract.deterministic_flow).toContain(
      "08_evaluate_geo_prompt_25_from_supplied_measurements_without_fabrication",
    );
    expect(parsed.execution_contract.total_required_checkpoints).toBe(232);
    expect(parsed.execution_contract.ordered_checkpoint_ids).toHaveLength(232);
    expect(parsed.findings).toHaveLength(232);
    expect(parsed.findings.map((f) => f.step)).toEqual(Array.from({ length: 232 }, (_, i) => i + 1));
    expect(parsed.score_display).toBe(`${pkg1.unifiedGraphBefore.overallScore}/100 (${pkg1.unifiedGraphBefore.grade})`);
    expect(parsed.integration_hooks.google_search_console).toBeNull();
    expect(parsed.integration_hooks.bing_webmaster_tools).toBeNull();
    expect(parsed.integration_hooks.public_search_engine_rating_links).toEqual([]);
    expect(pkg1.artifacts.requiredFindingsMd).toContain("| step | id | suite | layer | engine | status | measured value | evidence | reason | remediation |");
  });

  it("labels non-existent target-site elements and never leaves evidence, reason, or remediation empty", () => {
    const sparse = `<!doctype html><html><head><title>Sparse</title></head><body><main><p>Thin content.</p></main></body></html>`;
    const pkg = enrichSiteForAgents({
      url: "https://sparse.example.com/",
      html: sparse,
      classicReport: auditHtmlOffline({ url: "https://sparse.example.com/", html: sparse }),
    });
    const parsed = parseFindings(pkg.artifacts.requiredFindingsJson);
    const byId = new Map(parsed.findings.map((f) => [f.id, f]));

    expect(byId.get("classic-h1")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("classic-h1")?.reason).toContain("NON_EXISTENT");
    expect(byId.get("ai-llms-txt-present")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("ai-jsonld-block-depth")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("ai-question-headings-aeo")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("agent-a2a-card-discovery")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("titan-l4-structured-empirical-table")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("titan-l6-llms-full-corpus")?.status).toBe("MISSING_ON_SITE");
    expect(byId.get("classic-ssl-certificate")?.status).toBe("UNMEASURED");
    expect(byId.get("classic-email-auth")?.status).toBe("UNMEASURED");
    expect(byId.get("classic-http2")?.status).toBe("UNMEASURED");

    for (const finding of parsed.findings) {
      expect(finding.measured_value.length).toBeGreaterThan(0);
      expect(finding.evidence.length).toBeGreaterThan(0);
      expect(finding.reason.length).toBeGreaterThan(0);
      expect(finding.remediation.length).toBeGreaterThan(0);
      if (finding.status === "NOT_APPLICABLE" || finding.status === "UNMEASURED") {
        expect(finding.reason).toMatch(/labeled reason|Cannot evaluate deterministically/);
      }
    }
  });

  it("uses the canonical grade table at boundaries and across graph/parity outputs", () => {
    expect(gradeFor(95)).toBe("A+");
    expect(gradeFor(90)).toBe("A");
    expect(gradeFor(65)).toBe("C+");
    expect(gradeFor(40)).toBe("D-");
    expect(gradeFor(39)).toBe("F");

    const pkg = enrichSiteForAgents({ ...INPUT });
    expect(pkg.unifiedGraphBefore.grade).toBe(gradeFor(pkg.unifiedGraphBefore.overallScore));
    expect(pkg.unifiedGraphAfterPreview.grade).toBe(gradeFor(pkg.unifiedGraphAfterPreview.overallScore));
    expect(pkg.parityBefore.grade).toBe(gradeFor(pkg.parityBefore.overallScore));
    expect(pkg.parityAfterPreview.grade).toBe(gradeFor(pkg.parityAfterPreview.overallScore));
    for (const layer of pkg.unifiedGraphBefore.layerBenchmarks) {
      expect(layer.grade).toBe(gradeFor(layer.score));
    }
    for (const engine of Object.values(pkg.unifiedGraphBefore.engineBenchmarks)) {
      expect(engine.grade).toBe(gradeFor(engine.score));
    }
  });


  it("measures the four mobile UA/TTFB checkpoints when mobile evidence is wired and leaves them unmeasured when absent", () => {
    const measured = enrichSiteForAgents({ ...INPUT });
    const measuredById = new Map(measured.unifiedGraphBefore.mobileReport.checks.map((c) => [c.id, c]));
    for (const id of ["mob-cwv-ttfb", "mob-ua-parity-ratio", "mob-ua-viewport-parity", "mob-ua-heading-parity"]) {
      expect(measuredById.get(id)?.status).toBe("pass");
      expect(measuredById.get(id)?.score).toBe(100);
    }

    const unmeasured = enrichSiteForAgents({ url: INPUT.url, html: INPUT.html });
    const unmeasuredById = new Map(unmeasured.unifiedGraphBefore.mobileReport.checks.map((c) => [c.id, c]));
    for (const id of ["mob-cwv-ttfb", "mob-ua-parity-ratio", "mob-ua-viewport-parity", "mob-ua-heading-parity"]) {
      expect(unmeasuredById.get(id)?.status).toBe("not_applicable");
      expect(unmeasuredById.get(id)?.score).toBeNull();
    }
  });

  it("excludes product-capability deliverable rows from the client site score", () => {
    const pkg = enrichSiteForAgents({ ...INPUT });
    const rows = pkg.unifiedGraphBefore.rows.filter((r) => r.checkpoint_id.startsWith("deliverable-"));
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.status).toBe("not_applicable");
      expect(row.score).toBeNull();
      expect(row.measured_value).toContain("product-capability row");
    }
  });

  it("generates SQLite-loadable site-audit-results SQL with graph row counts, layer deltas, escaping, and integration hooks", () => {
    const pkg = enrichSiteForAgents({
      ...INPUT,
      url: "https://apex.example.com/o'brien",
      html: SAMPLE_HTML.replace(/\s*<link rel="canonical"[^>]*>\n?/, ""),
    });
    const sql = generatePerSiteSql(pkg, "2026-12-23T15:00:00Z");
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(sql);
      const checkpointCount = db.prepare("SELECT COUNT(*) AS count FROM wra_checkpoints").get() as { count: number };
      const layerDeltaCount = db.prepare("SELECT COUNT(*) AS count FROM wra_benchmark_layer_deltas").get() as { count: number };
      const audit = db.prepare("SELECT site_url, google_search_console_payload, bing_webmaster_tools_payload, public_search_engine_rating_links_json FROM wra_site_audits").get() as {
        site_url: string;
        google_search_console_payload: string | null;
        bing_webmaster_tools_payload: string | null;
        public_search_engine_rating_links_json: string;
      };
      expect(checkpointCount.count).toBe(pkg.unifiedGraphBefore.rows.length);
      expect(layerDeltaCount.count).toBe(4 * 7);
      expect(audit.site_url).toBe("https://apex.example.com/o'brien");
      expect(audit.google_search_console_payload).toBeNull();
      expect(audit.bing_webmaster_tools_payload).toBeNull();
      expect(audit.public_search_engine_rating_links_json).toBe("[]");
    } finally {
      db.close();
    }
  });

  it("keeps benchmark layer delta rows explicit even when benchmark-side measurements are unavailable", () => {
    const pkg = enrichSiteForAgents({ ...INPUT });
    expect(pkg.unifiedGraphBefore.benchmarkDeltas).toHaveLength(4);
    for (const delta of pkg.unifiedGraphBefore.benchmarkDeltas) {
      expect(delta.layerDeltas).toHaveLength(7);
      expect(delta.layerDeltas.map((ld) => ld.layerId)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      for (const layerDelta of delta.layerDeltas) {
        expect(layerDelta.clientScore).not.toBeNull();
        expect(typeof layerDelta.benchmarkScore).toBe("number");
        expect(layerDelta.delta).toBe((layerDelta.clientScore ?? 0) - (layerDelta.benchmarkScore ?? 0));
      }
    }
    const html = pkg.artifacts.requiredFindingsJson;
    const direct = serializeRequiredFindingsJson(buildRequiredFindings(pkg.unifiedGraphBefore));
    expect(html).toBe(direct);
  });
});
