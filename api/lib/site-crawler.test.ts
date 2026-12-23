import { describe, it, expect } from "vitest";
import {
  crawlMultipleSites,
  crawlSite,
  extractSitemapIndexChildUrls,
  isCrawlTrapOrAssetUrl,
  isPathDisallowedByRobots,
} from "./site-crawler";

describe("In-House Multi-Site Crawler — Slice 1 (Single-Site BFS Engine)", () => {
  it("filters query-parameter crawl traps and binary/static asset extensions", () => {
    expect(isCrawlTrapOrAssetUrl("https://example.com/services?sort=asc")).toBe(true);
    expect(isCrawlTrapOrAssetUrl("https://example.com/blog?page=2")).toBe(true);
    expect(isCrawlTrapOrAssetUrl("https://example.com/pricing?utm_source=google")).toBe(true);
    expect(isCrawlTrapOrAssetUrl("https://example.com/brochure.pdf")).toBe(true);
    expect(isCrawlTrapOrAssetUrl("https://example.com/assets/hero.webp")).toBe(true);
    expect(isCrawlTrapOrAssetUrl("https://example.com/services/peptide-therapy")).toBe(false);
    expect(isCrawlTrapOrAssetUrl("https://example.com/")).toBe(false);
  });

  it("evaluates robots.txt disallow and allow rules with longest-match precedence", () => {
    const robots = [
      "User-agent: *",
      "Disallow: /admin",
      "Disallow: /private/",
      "Allow: /private/public-guide",
      "",
      "User-agent: WebReadyAG-Crawler",
      "Disallow: /staging-only",
    ].join("\n");

    // Generic bot falls back to the wildcard (*) group
    expect(isPathDisallowedByRobots(robots, "/admin", "GenericBot")).toBe(true);
    expect(isPathDisallowedByRobots(robots, "/admin/users", "GenericBot")).toBe(true);
    expect(isPathDisallowedByRobots(robots, "/private/secret", "GenericBot")).toBe(true);
    expect(isPathDisallowedByRobots(robots, "/private/public-guide", "GenericBot")).toBe(false);
    expect(isPathDisallowedByRobots(robots, "/services", "GenericBot")).toBe(false);

    // Specific user-agent group takes precedence per RFC 9309
    expect(isPathDisallowedByRobots(robots, "/staging-only", "WebReadyAG-Crawler")).toBe(true);
    expect(isPathDisallowedByRobots(robots, "/admin", "WebReadyAG-Crawler")).toBe(false);
  });

  it("extracts same-origin child sitemap URLs from <sitemapindex> and ignores cross-origin entries", () => {
    const indexXml = `
      <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <sitemap><loc>https://example.com/sitemap-pages.xml</loc></sitemap>
        <sitemap><loc>https://example.com/sitemap-blog.xml</loc></sitemap>
        <sitemap><loc>https://evil.other.com/sitemap-foreign.xml</loc></sitemap>
      </sitemapindex>
    `;
    expect(extractSitemapIndexChildUrls(indexXml, "https://example.com")).toEqual([
      "https://example.com/sitemap-pages.xml",
      "https://example.com/sitemap-blog.xml",
    ]);
  });

  it("crawls an entire site uncapped by default, expands sitemapindex, detects orphans, broken links, duplicate titles, and canonical mismatches", async () => {
    const pages: Record<string, { status: number; body: string; headers?: Record<string, string> }> = {
      "https://clinic.example.com/": {
        status: 200,
        body: `<!doctype html><html><head><title>Clinic Home</title><link rel="canonical" href="https://clinic.example.com/" /><script type="application/ld+json">{"@type":"MedicalClinic"}</script></head><body><h1>Home</h1><a href="/services">Services</a><a href="/about/">About</a><a href="/broken">Broken</a><a href="/services?utm_source=x">Trap</a><a href="/brochure.pdf">PDF</a></body></html>`,
      },
      "https://clinic.example.com/services": {
        status: 200,
        body: `<!doctype html><html><head><title>Shared Title</title><link rel="canonical" href="https://clinic.example.com/services" /></head><body><h1>Services</h1><a href="/contact">Contact</a></body></html>`,
      },
      "https://clinic.example.com/about": {
        status: 200,
        body: `<!doctype html><html><head><title>Shared Title</title><link rel="canonical" href="https://clinic.example.com/wrong-canonical" /></head><body><h1>About</h1></body></html>`,
      },
      "https://clinic.example.com/contact": {
        status: 200,
        body: `<!doctype html><html><head><title>Contact</title><link rel="canonical" href="https://clinic.example.com/contact" /></head><body><h1>Contact</h1></body></html>`,
      },
      "https://clinic.example.com/orphan": {
        status: 200,
        body: `<!doctype html><html><head><title>Orphan Page</title><link rel="canonical" href="https://clinic.example.com/orphan" /></head><body><h1>Orphan</h1></body></html>`,
      },
      "https://clinic.example.com/broken": {
        status: 404,
        body: "Not Found",
        headers: { "content-type": "text/plain" },
      },
      "https://clinic.example.com/robots.txt": {
        status: 200,
        body: "User-agent: *\nAllow: /\nDisallow: /secret\n",
        headers: { "content-type": "text/plain" },
      },
      "https://clinic.example.com/sitemap.xml": {
        status: 200,
        body: `<sitemapindex><sitemap><loc>https://clinic.example.com/sitemap-core.xml</loc></sitemap></sitemapindex>`,
        headers: { "content-type": "application/xml" },
      },
      "https://clinic.example.com/sitemap-core.xml": {
        status: 200,
        body: `<urlset><url><loc>https://clinic.example.com/</loc></url><url><loc>https://clinic.example.com/services</loc></url><url><loc>https://clinic.example.com/orphan</loc></url></urlset>`,
        headers: { "content-type": "application/xml" },
      },
    };

    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const entry = pages[urlStr] ?? pages[urlStr.replace(/\/$/, "")];
      if (!entry) {
        return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain" } });
      }
      return new Response(entry.body, {
        status: entry.status,
        headers: entry.headers ?? { "content-type": "text/html; charset=utf-8" },
      });
    };

    const report = await crawlSite("https://clinic.example.com/", {
      fetchImpl: mockFetch,
      crawlDelayMs: 0,
    });

    expect(report.status).toBe("complete");
    expect(report.childSitemapsExpanded).toBe(1);
    expect(report.pagesCrawled).toBe(6); // /, /services, /about, /contact, /orphan, /broken
    expect(report.brokenInternalLinks).toEqual([
      { sourcePath: "/", targetPath: "/broken", status: 404, error: "HTTP 404" },
    ]);
    expect(report.duplicateTitles).toEqual([
      { title: "Shared Title", paths: ["/about", "/services"] },
    ]);
    expect(report.canonicalMismatches.some((m) => m.path === "/about")).toBe(true);
    expect(report.linkGraph.orphanPages).toContain("/orphan");
    expect(report.siteAudit.overallScore).toBeGreaterThanOrEqual(0);
    // Trap and PDF were never crawled
    expect(report.pages.some((p) => p.url.includes("utm_source") || p.url.endsWith(".pdf"))).toBe(false);
    // Raw HTML is never exposed on page summaries
    expect("html" in report.pages[0]).toBe(false);
  });

  it("respects robots.txt by default (owner 2A) and allows explicit override", async () => {
    const requested: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      requested.push(urlStr);
      if (urlStr.endsWith("/robots.txt")) {
        return new Response("User-agent: *\nDisallow: /staging\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      if (urlStr === "https://owned.example.com/" || urlStr === "https://owned.example.com/staging") {
        return new Response(
          `<html><head><title>${urlStr}</title></head><body><a href="/staging">Staging</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const polite = await crawlSite("https://owned.example.com/", {
      fetchImpl: mockFetch,
      crawlDelayMs: 0,
    });
    expect(polite.pages.some((p) => p.normalizedPath === "/staging")).toBe(false);

    requested.length = 0;
    const overridden = await crawlSite("https://owned.example.com/", {
      fetchImpl: mockFetch,
      crawlDelayMs: 0,
      respectRobotsTxt: false,
    });
    expect(overridden.pages.some((p) => p.normalizedPath === "/staging")).toBe(true);
  });

  it("trips per-origin circuit breaker immediately on HTTP 429 and preserves collected pages", async () => {
    let subpageFetches = 0;
    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (urlStr === "https://ratelimit.example.com/") {
        return new Response(
          `<html><head><title>Home</title></head><body><a href="/p1">1</a><a href="/p2">2</a><a href="/p3">3</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (urlStr.includes("/p")) {
        subpageFetches += 1;
        return new Response("Too Many Requests", { status: 429 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const report = await crawlSite("https://ratelimit.example.com/", {
      fetchImpl: mockFetch,
      concurrency: 1,
      crawlDelayMs: 0,
    });

    expect(report.status).toBe("partial");
    expect(report.truncatedReason).toBe("rate_limited");
    expect(subpageFetches).toBe(1);
    expect(report.pages.some((p) => p.normalizedPath === "/")).toBe(true);
  });

  it("contains cross-origin redirects without crawling the external host and aborts immediately on blocked seed", async () => {
    const requested: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      requested.push(urlStr);
      if (urlStr === "https://redir.example.com/") {
        return new Response(
          `<html><head><title>Home</title></head><body><a href="/go-out">Out</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (urlStr === "https://redir.example.com/go-out") {
        return new Response("", {
          status: 302,
          headers: { location: "https://external.other.com/landing" },
        });
      }
      if (urlStr === "https://external.other.com/landing") {
        return new Response(
          `<html><head><title>External</title></head><body><a href="/external-child">Child</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const report = await crawlSite("https://redir.example.com/", {
      fetchImpl: mockFetch,
      crawlDelayMs: 0,
    });
    const outPage = report.pages.find((p) => p.normalizedPath === "/go-out");
    expect(outPage?.redirectedOffOrigin).toBe(true);
    expect(requested.some((u) => u.includes("/external-child"))).toBe(false);

    // Blocked seed (403) aborts immediately
    const blocked = await crawlSite("https://blocked.example.com/", {
      fetchImpl: async () => new Response("Access Denied", { status: 403 }),
      crawlDelayMs: 0,
    });
    expect(blocked.status).toBe("blocked");
    expect(blocked.pagesCrawled).toBe(1);
  });

  it("rejects private/loopback URLs via SSRF guard", async () => {
    await expect(crawlSite("http://127.0.0.1:8080/")).rejects.toThrow(/blocked|private|loopback|port/i);
  });
});

describe("In-House Multi-Site Crawler — Slice 2 (Multi-Site Batch Orchestrator & Rollup)", () => {
  it("crawls multiple domains without artificial site count caps, isolates per-site failures, and builds comparison rollup", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (urlStr.startsWith("https://site-a.example.com")) {
        if (urlStr === "https://site-a.example.com/") {
          return new Response(
            `<!doctype html><html><head><title>Site A</title><link rel="canonical" href="https://site-a.example.com/" /></head><body><h1>Site A</h1><a href="/about">About</a></body></html>`,
            { status: 200, headers: { "content-type": "text/html" } },
          );
        }
        if (urlStr === "https://site-a.example.com/about") {
          return new Response(
            `<!doctype html><html><head><title>About A</title><link rel="canonical" href="https://site-a.example.com/about" /></head><body><h1>About A</h1></body></html>`,
            { status: 200, headers: { "content-type": "text/html" } },
          );
        }
        return new Response("Not Found", { status: 404 });
      }
      if (urlStr.startsWith("https://site-b.example.com")) {
        return new Response("Access Denied", { status: 403 });
      }
      if (urlStr.startsWith("https://site-c.example.com")) {
        if (urlStr === "https://site-c.example.com/") {
          return new Response(
            `<!doctype html><html><head><title>Site C</title><link rel="canonical" href="https://site-c.example.com/" /></head><body><h1>Site C</h1><a href="/dead">Dead</a></body></html>`,
            { status: 200, headers: { "content-type": "text/html" } },
          );
        }
        return new Response("Not Found", { status: 404 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const batch = await crawlMultipleSites(
      [
        "https://site-a.example.com/",
        "http://127.0.0.1/blocked-ssrf",
        "https://site-b.example.com/",
        "https://site-c.example.com/",
      ],
      { fetchImpl: mockFetch, crawlDelayMs: 0 },
    );

    expect(batch.sitesRequested).toBe(4);
    expect(batch.sitesCompleted).toBe(2); // site-a and site-c
    expect(batch.sitesFailed).toBe(2); // 127.0.0.1 SSRF rejected + site-b 403 blocked
    expect(batch.sites).toHaveLength(4);
    expect(batch.comparison).toHaveLength(4);

    const rowA = batch.comparison.find((r) => r.origin === "https://site-a.example.com");
    const rowC = batch.comparison.find((r) => r.origin === "https://site-c.example.com");
    const rowB = batch.comparison.find((r) => r.origin === "https://site-b.example.com");

    expect(rowA?.status).toBe("complete");
    expect(rowA?.pagesCrawled).toBe(2);
    expect(rowA?.brokenLinksCount).toBe(0);
    expect(rowB?.status).toBe("blocked");
    expect(rowC?.status).toBe("complete");
    expect(rowC?.brokenLinksCount).toBe(1);
    expect(rowA?.overallScore).toBe(batch.sites[0].siteAudit.overallScore);
  });

  it("handles more than 5 sites in a single batch (proving zero artificial site caps per owner 3C)", async () => {
    const urls = Array.from({ length: 7 }, (_, idx) => `https://clinic-${idx + 1}.example.com/`);
    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (urlStr.endsWith("/")) {
        return new Response(
          `<!doctype html><html><head><title>${urlStr}</title></head><body><h1>${urlStr}</h1></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const batch = await crawlMultipleSites(urls, { fetchImpl: mockFetch, crawlDelayMs: 0 });
    expect(batch.sitesRequested).toBe(7);
    expect(batch.sitesCompleted).toBe(7);
    expect(batch.sitesFailed).toBe(0);
    expect(batch.comparison).toHaveLength(7);
  });

  it("reconciles true click depth for orphan sitemap pages and runs subpage audits when includeSubpageAudits is true", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (urlStr === "https://depth.example.com/") {
        return new Response(
          `<!doctype html><html><head><title>Home</title><link rel="canonical" href="https://depth.example.com/" /></head><body><h1>Home</h1><a href="/linked">Linked</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (urlStr === "https://depth.example.com/sitemap.xml") {
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>https://depth.example.com/</loc></url><url><loc>https://depth.example.com/linked</loc></url><url><loc>https://depth.example.com/orphan-page</loc></url></urlset>`,
          { status: 200, headers: { "content-type": "application/xml" } },
        );
      }
      if (urlStr === "https://depth.example.com/linked") {
        return new Response(
          `<!doctype html><html><head><title>Linked</title><link rel="canonical" href="https://depth.example.com/linked" /></head><body><h1>Linked</h1></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (urlStr === "https://depth.example.com/orphan-page") {
        return new Response(
          `<!doctype html><html><head><title>Orphan</title><link rel="canonical" href="https://depth.example.com/orphan-page" /></head><body><h1>Orphan</h1></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const report = await crawlSite("https://depth.example.com/", {
      fetchImpl: mockFetch,
      crawlDelayMs: 0,
      includeSubpageAudits: true,
    });

    const orphanSummary = report.pages.find((p) => p.normalizedPath === "/orphan-page");
    expect(orphanSummary?.depth).toBe(-1);
    expect(report.subpageAudits).toBeDefined();
    expect(report.subpageAudits?.length).toBe(2);
  });
});
