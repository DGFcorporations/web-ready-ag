import { describe, expect, it } from "vitest";
import {
  AuditError,
  CLASSIC_AUDIT_CHECK_COUNT,
  auditHtmlOffline,
  compareReports,
  gradeFor,
  runSeoAudit,
} from "./index";
import { CATEGORIES } from "./grades";

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Example Plumbing Services in Tampa | Example Co</title>
  <meta name="description" content="Emergency plumbing repair, drain cleaning and water heater service in Tampa. Licensed local plumbers available every day of the week.">
  <link rel="canonical" href="https://example.com/">
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Example Co"}</script>
</head>
<body>
  <header><nav><a href="/services">Services</a></nav></header>
  <main>
    <h1>Plumbing services in Tampa</h1>
    <h2>What we fix</h2>
    <p>${"Our licensed plumbers fix leaks, clogs and water heaters across Tampa. ".repeat(40)}</p>
    <a href="/contact">Contact us</a>
  </main>
  <footer>Example Co</footer>
</body>
</html>`;

describe("classic audit engine", () => {
  it("runs the offline HTML audit with 7 weighted categories, 72 checks and a matching grade", () => {
    const report = auditHtmlOffline({
      url: "https://example.com/",
      html: PAGE,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
    });

    expect(report.version).toBe(1);
    expect(report.domain).toBe("example.com");
    expect(report.categories).toHaveLength(7);
    expect(report.categories.map((c) => c.id)).toEqual(CATEGORIES.map((c) => c.id));
    expect(report.categories.reduce((n, c) => n + CATEGORIES.find((s) => s.id === c.id)!.weight, 0)).toBe(100);
    expect(report.checks).toHaveLength(CLASSIC_AUDIT_CHECK_COUNT - 2);
    expect(report.grade).toBe(gradeFor(report.score));
    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);
    expect(report.layers).toHaveLength(7);
    expect(report.engines.map((e) => e.id)).toEqual(["seo", "aeo", "geo", "aio"]);
    expect(report.score).toBe(
      Math.round(
        (report.scoreBreakdown.checks +
          report.scoreBreakdown.layers +
          report.scoreBreakdown.engines) /
          3,
      ),
    );
    expect(report.checks.every((c) => c.layer != null && c.engine != null)).toBe(true);
    expect(report.overview.title).toContain("Example Plumbing Services");
    const indexable = report.checks.find((c) => c.id === "indexable");
    expect(indexable?.status).toBe("pass");
    const title = report.checks.find((c) => c.id === "title");
    expect(title?.status).toBe("pass");
    const contentInHtml = report.checks.find((c) => c.id === "content-in-html");
    expect(contentInHtml?.status).toBe("pass");
  });

  it("compares two offline audits of the same page and reports the score change", () => {
    const before = auditHtmlOffline({
      url: "https://example.com/",
      html: "<html><head><title>Short</title></head><body><h1>Hi</h1></body></html>",
    });
    const after = auditHtmlOffline({ url: "https://example.com/", html: PAGE });
    const comparison = compareReports(before, after);
    expect(comparison.samePage).toBe(true);
    expect(comparison.scoreChange).toBe(after.score - before.score);
    expect(comparison.checks.find((c) => c.id === "title")?.kind).toBe("fixed");
    expect(comparison.a.label).toBe("Before");
    expect(comparison.b.label).toBe("After");
  });

  it("rejects private and non-public URLs before any network request", async () => {
    await expect(runSeoAudit("http://127.0.0.1/")).rejects.toBeInstanceOf(AuditError);
    await expect(runSeoAudit("http://169.254.169.254/latest/meta-data/")).rejects.toMatchObject({
      code: "private_host",
    });
    expect(() =>
      auditHtmlOffline({ url: "http://localhost/", html: "<html></html>" }),
    ).toThrow(AuditError);
  });
});
