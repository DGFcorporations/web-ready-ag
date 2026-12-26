import { describe, it, expect } from "vitest";
import { appRouter } from "../router";
import type { TrpcContext } from "../context";
import { auditHtmlOffline } from "../lib/seo-audit";

function createTestCaller() {
  const ctx: TrpcContext = {
    req: new Request("https://web-ready.ag/api/trpc"),
    resHeaders: new Headers(),
  };
  return appRouter.createCaller(ctx);
}

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Classic SEO Audit Test Page | Example</title>
  <meta name="description" content="A test page with a clear title, description, headings and readable text for the classic SEO audit engine.">
</head>
<body><main><h1>Classic SEO audit</h1><h2>Details</h2><p>${"Readable content for the audit engine. ".repeat(30)}</p></main></body>
</html>`;

describe("tRPC Classic SEO Audit Router (seo-audit-router)", () => {
  it("getSpec reports 74 checks, 7 weighted categories and the A+ to F grade scale", async () => {
    const caller = createTestCaller();
    const spec = await caller.seoAudit.getSpec();

    expect(spec.name).toBe("Classic SEO Audit");
    expect(spec.checkCount).toBe(74);
    expect(spec.weightsTotal).toBe(100);
    expect(spec.categories).toHaveLength(7);
    expect(spec.categories.find((c) => c.id === "onpage")?.weight).toBe(30);
    expect(spec.layers).toHaveLength(7);
    expect(spec.engines.map((e) => e.id)).toEqual(["seo", "aeo", "geo", "aio"]);
    expect(spec.scoreFormula).toMatch(/74/);
    expect(spec.gradeThresholds[0]).toEqual([95, "A+"]);
  });

  it("auditHtml returns a full weighted report and keeps the Titan engine separate", async () => {
    const caller = createTestCaller();
    const report = await caller.seoAudit.auditHtml({
      url: "https://example.com/",
      html: PAGE,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
    });

    expect(report.score).toBeGreaterThan(0);
    expect(report.grade).toMatch(/^[A-F][+-]?$/);
    expect(report.categories).toHaveLength(7);
    expect(report.layers).toHaveLength(7);
    expect(report.engines).toHaveLength(4);
    expect(report.checks.length).toBe(72);
    expect(report.checks.find((c) => c.id === "title")?.status).toBe("pass");
    expect(report.checks.find((c) => c.id === "canonical")?.status).toBe("warn");
  });

  it("compare returns the check-by-check comparison for two reports", async () => {
    const caller = createTestCaller();
    const before = auditHtmlOffline({ url: "https://example.com/", html: "<html><body></body></html>" });
    const after = auditHtmlOffline({ url: "https://example.com/", html: PAGE });
    const comparison = await caller.seoAudit.compare({ first: before, second: after });

    expect(comparison.samePage).toBe(true);
    expect(comparison.scoreChange).toBe(after.score - before.score);
    expect(comparison.checks.some((c) => c.id === "title" && c.kind === "fixed")).toBe(true);
    expect(comparison.categories).toHaveLength(7);
    expect(comparison.metrics.some((m) => m.id === "responseTimeMs")).toBe(true);
  });

  it("runLive rejects private, loopback and metadata URLs with BAD_REQUEST", async () => {
    const caller = createTestCaller();

    await expect(
      caller.seoAudit.runLive({ url: "http://169.254.169.254/latest/meta-data/" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringMatching(/Blocked|private|metadata/i),
    });
    await expect(
      caller.seoAudit.runLive({ url: "http://127.0.0.1:8000/health" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringMatching(/Blocked|private|loopback/i),
    });
  });

  it("auditHtml rejects private URLs with BAD_REQUEST", async () => {
    const caller = createTestCaller();
    await expect(
      caller.seoAudit.auditHtml({ url: "http://localhost/", html: "<html></html>" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringMatching(/Blocked|internal|loopback/i),
    });
  });

  it("protects server PAGESPEED_API_KEY from anonymous public spend (C2) and bounds oversized header maps (C3)", async () => {
    const { resolvePageSpeedAccess } = await import("./seo-audit-router");
    expect(resolvePageSpeedAccess({ requested: undefined, apiKey: "secret-key", isAdmin: false })).toEqual({
      enabled: false,
      apiKey: undefined,
    });
    expect(resolvePageSpeedAccess({ requested: true, apiKey: "secret-key", isAdmin: false })).toEqual({
      enabled: false,
      apiKey: undefined,
    });
    expect(resolvePageSpeedAccess({ requested: undefined, apiKey: "secret-key", isAdmin: true })).toEqual({
      enabled: true,
      apiKey: "secret-key",
    });

    const caller = createTestCaller();
    const tooManyHeaders: Record<string, string> = {};
    for (let i = 0; i < 105; i += 1) {
      tooManyHeaders[`x-h-${i}`] = "v";
    }
    await expect(
      caller.seoAudit.auditHtml({ url: "https://example.com/", html: PAGE, headers: tooManyHeaders }),
    ).rejects.toThrow();
  });

  it("enforces live-audit rate limiting (C1) and marks failed HTTPS redirect probes as warn", async () => {
    const { defaultLiveAuditGuard } = await import("../lib/rate-limit");
    const { securityChecks } = await import("../lib/seo-audit/checks/security");
    const { parsePage } = await import("../lib/seo-audit/parse");

    defaultLiveAuditGuard.reset();
    // Exhaust per-client window for a test IP
    const held: Array<() => void> = [];
    for (let i = 0; i < 10; i += 1) {
      const slot = defaultLiveAuditGuard.acquire("198.51.100.77");
      expect(slot.allowed).toBe(true);
      held.push(slot.release);
      slot.release();
    }
    const limitedCaller = appRouter.createCaller({
      req: new Request("https://web-ready.ag/api/trpc", {
        headers: { "x-forwarded-for": "198.51.100.77" },
      }),
      resHeaders: new Headers(),
    });
    await expect(
      limitedCaller.seoAudit.runLive({ url: "https://example.com/" }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    defaultLiveAuditGuard.reset();

    // Verify failed HTTP->HTTPS redirect probe produces warn, never false pass
    const safePage = {
      url: "https://example.com/",
      status: 200,
      ok: true,
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
      redirects: [],
      body: Buffer.from(PAGE, "utf8"),
      bytes: Buffer.byteLength(PAGE, "utf8"),
      wireBytes: Buffer.byteLength(PAGE, "utf8"),
      truncated: false,
      ttfbMs: 50,
      totalMs: 60,
      contentType: "text/html; charset=utf-8",
    };
    const parsed = parsePage(safePage);
    const secChecks = securityChecks({
      ...parsed,
      page: safePage,
      inputUrl: "https://example.com/",
      finalUrl: new URL("https://example.com/"),
      domain: "example.com",
      statusCode: 200,
      headers: safePage.headers,
      redirects: [],
      htmlBytes: PAGE.length,
      ttfbMs: 50,
      totalMs: 60,
      robots: { found: false, blocked: false, sitemaps: [], groups: [], isAllowed: () => true },
      sitemap: { found: false, urls: 0, sitemaps: [] },
      llmsTxt: { found: false },
      httpRedirect: { checked: true, redirectsToHttps: false, error: "ECONNREFUSED" },
      tls: null,
      dns: null,
      assets: [],
      brokenLinks: { checked: 0, broken: [], skipped: 0 },
      pagespeed: null,
      technologies: [],
      topKeywords: [],
    } as never);
    expect(secChecks.find((c) => c.id === "https-redirect")?.status).toBe("warn");
  });
});
