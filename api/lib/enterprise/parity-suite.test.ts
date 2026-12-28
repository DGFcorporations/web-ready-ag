import { describe, expect, it } from "vitest";
import { buildEnterpriseRobotsTxt } from "./bot-governance";
import {
  ENTERPRISE_PARITY_CHECK_COUNT,
  computeInternalPageRank,
  runEnterpriseParitySuite,
} from "./parity-suite";

describe("53-Check Enterprise Parity Suite — BigQuery, Semrush, Ahrefs, Vercel/Cloud & LLMs (parity-suite)", () => {
  it("defines exactly 53 unique enterprise checks across all 5 pillars", () => {
    const report = runEnterpriseParitySuite({
      url: "https://example.com/",
      html: "<!doctype html><html lang='en'><head><title>Example</title></head><body><main><h1>Example</h1><p>Short text.</p></main></body></html>",
    });

    expect(ENTERPRISE_PARITY_CHECK_COUNT).toBe(53);
    expect(report.checks).toHaveLength(53);
    expect(new Set(report.checks.map((c) => c.id)).size).toBe(53);
    expect(Object.keys(report.pillars).sort()).toEqual([
      "bigqueryWarehouse",
      "cloudVercelEdge",
      "crawlEquity",
      "llmAgentIngestion",
      "schemaIntegrity",
    ]);
    expect(report.cleanMarkdown.fullMarkdown).toContain("# Example");
  });

  it("fails live AI bot governance when a retrieval bot HTTP probe is blocked by WAF", () => {
    const report = runEnterpriseParitySuite({
      url: "https://example.com/",
      html: "<!doctype html><html lang='en'><head><title>Example</title></head><body><main><h1>Example</h1><p>Content.</p></main></body></html>",
      robotsTxt: buildEnterpriseRobotsTxt("https://example.com"),
      botProbes: [
        {
          bot: "OAI-SearchBot",
          category: "search_retrieval",
          status: 403,
          wafBlocked: true,
          challengeDetected: true,
          ok: false,
        },
      ],
    });
    const check = report.checks.find((c) => c.id === "agent-content-signal-policy");
    expect(check?.status).toBe("fail");
    expect(check?.summary).toContain("OAI-SearchBot");
  });

  it("fails live AI bot governance when a probe cannot fetch the target", () => {
    const report = runEnterpriseParitySuite({
      url: "https://example.com/",
      html: "<!doctype html><html lang='en'><head><title>Example</title></head><body><main><h1>Example</h1><p>Content.</p></main></body></html>",
      robotsTxt: buildEnterpriseRobotsTxt("https://example.com"),
      botProbes: [
        {
          bot: "PerplexityBot",
          category: "search_retrieval",
          status: null,
          wafBlocked: false,
          challengeDetected: false,
          ok: false,
        },
      ],
    });
    const check = report.checks.find((c) => c.id === "agent-content-signal-policy");
    expect(check?.status).toBe("fail");
    expect(check?.summary).toContain("PerplexityBot");
  });

  it("computes deterministic Internal PageRank power iteration and detects equity sinks and non-indexable inlinks", () => {
    const pr = computeInternalPageRank([
      { path: "/", outLinks: ["/services", "/dead-end", "/noindex-page"] },
      { path: "/services", outLinks: ["/", "/pricing"] },
      { path: "/pricing", outLinks: ["/", "/services"] },
      { path: "/dead-end", outLinks: [] },
      { path: "/noindex-page", outLinks: ["/"] },
      { path: "/orphan", outLinks: [] },
    ]);

    const sumScores = Object.values(pr.scoresByPath).reduce((a, b) => a + b, 0);
    expect(sumScores).toBeCloseTo(1, 3);
    expect(pr.scoresByPath["/"]).toBeGreaterThan(pr.scoresByPath["/orphan"]);
    expect(pr.equitySinkPaths).toContain("/dead-end");
  });

  it("catches hreflang non-reciprocal return tags, SimHash near-duplicates, soft-404s, and OWL sameAs identity pollution", () => {
    const pollutedHtml = `<!doctype html>
<html lang="en">
<head>
  <title>404 Page Not Found</title>
  <link rel="canonical" href="https://clinic.example.com/en" />
  <link rel="alternate" hreflang="en" href="https://clinic.example.com/en" />
  <link rel="alternate" hreflang="es" href="https://clinic.example.com/es" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://clinic.example.com/#org",
        "name": "Austin Clinic",
        "url": "https://clinic.example.com",
        "sameAs": ["https://www.wikidata.org/entity/Q180711"],
        "address": { "@type": "PostalAddress", "addressLocality": "Austin", "addressRegion": "TX" },
        "areaServed": { "@type": "City", "name": "Austin", "sameAs": "https://www.wikidata.org/entity/Q812" }
      }
    ]
  }
  </script>
</head>
<body><main><h1>Page Not Found</h1><p>Sorry, this page does not exist.</p></main></body>
</html>`;

    const esWithoutReturnHtml = `<!doctype html>
<html lang="es">
<head>
  <title>Clinica</title>
  <link rel="canonical" href="https://clinic.example.com/es" />
  <link rel="alternate" hreflang="es" href="https://clinic.example.com/es" />
</head>
<body><main><h1>Clinica</h1><p>${"regenerative peptide longevity clinic treatment pricing details ".repeat(15)}</p></main></body>
</html>`;

    const esNearDupHtml = `<!doctype html>
<html lang="es">
<head>
  <title>Clinica Duplicada</title>
  <link rel="canonical" href="https://clinic.example.com/es-copy" />
</head>
<body><main><h1>Clinica</h1><p>${"regenerative peptide longevity clinic treatment pricing details ".repeat(15)}</p></main></body>
</html>`;

    const report = runEnterpriseParitySuite({
      url: "https://clinic.example.com/en",
      html: pollutedHtml,
      crawledPages: [
        { url: "https://clinic.example.com/en", html: pollutedHtml },
        { url: "https://clinic.example.com/es", html: esWithoutReturnHtml },
        { url: "https://clinic.example.com/es-copy", html: esNearDupHtml },
      ],
    });

    const hreflangCheck = report.checks.find((c) => c.id === "ahrefs-hreflang-matrix");
    const simhashCheck = report.checks.find((c) => c.id === "semrush-near-duplicate-simhash");
    const soft404Check = report.checks.find((c) => c.id === "ahrefs-soft-404");
    const sameAsCheck = report.checks.find((c) => c.id === "schema-owl-sameas-purity");
    const geoQidCheck = report.checks.find((c) => c.id === "schema-wikidata-geo-accuracy");

    expect(hreflangCheck?.status).not.toBe("pass");
    expect(simhashCheck?.status).not.toBe("pass");
    expect(soft404Check?.status).toBe("fail");
    expect(sameAsCheck?.status).toBe("warn");
    expect(geoQidCheck?.status).toBe("fail");
  });
});
