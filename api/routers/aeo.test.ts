import { describe, it, expect, vi } from "vitest";

let mockDbShouldThrow = false;

vi.mock("../queries/connection", () => ({
  getDb: () => {
    if (mockDbShouldThrow) {
      throw new Error("DB unreachable");
    }
    return {
      query: {
        services: {
          findMany: async () => [
            { name: "Voice AI", slug: "voice-ai", fullDesc: "Answers calls", shortDesc: "calls", features: ["24/7"] },
          ],
        },
        geoPages: {
          findMany: async () => [{ city: "Miami", state: "FL", slug: "miami" }],
        },
        blogPosts: {
          findMany: async () => [
            { title: "AEO [Guide]", slug: "aeo-guide", category: "seo", excerpt: "x", publishedAt: new Date() },
          ],
        },
      },
    };
  },
}));

import { aeoRouter } from "./aeo";
import { lintLlmsTxt, mdLink } from "../lib/llms-txt";

describe("llms.txt standard Markdown links (Lighthouse llms-txt audit)", () => {
  it("mdLink escapes brackets and whitespace in URLs", () => {
    expect(mdLink("A [b]", "https://x.com/a b(1)")).toBe("[A \\[b\\]](https://x.com/a%20b%281%29)");
  });

  it("lintLlmsTxt flags bare-URL documents", () => {
    const findings = lintLlmsTxt("# T\n\n> s\n\n## S\n- Svc — https://x.com/a\n");
    expect(findings.map((f) => f.rule)).toEqual(["link"]);
  });

  it("/llms.txt passes the lint and uses [label](url) links", async () => {
    const res = await aeoRouter.request("/llms.txt");
    const body = await res.text();
    expect(lintLlmsTxt(body)).toEqual([]);
    expect(body).toContain("[Services](https://web-ready.ag/services)");
    expect(body).toContain("[Miami](https://web-ready.ag/locations/miami)");
    expect(body).toContain("[Voice AI](https://web-ready.ag/services)");
  });

  it("/llms-full.txt passes the lint and links locations and posts", async () => {
    const res = await aeoRouter.request("/llms-full.txt");
    const body = await res.text();
    expect(lintLlmsTxt(body)).toEqual([]);
    expect(body).toContain("[Miami, FL](https://web-ready.ag/locations/miami)");
    expect(body).toContain("[AEO \\[Guide\\]](https://web-ready.ag/blog/aeo-guide)");
    expect(body).not.toMatch(/— https:\/\/web-ready\.ag/);
  });

  it("serves segmented <sitemapindex> at /sitemap.xml and child sitemaps with ISO <lastmod>", async () => {
    const indexRes = await aeoRouter.request("/sitemap.xml");
    expect(indexRes.status).toBe(200);
    const indexXml = await indexRes.text();
    expect(indexXml).toContain("<sitemapindex");
    expect(indexXml).toContain("https://web-ready.ag/sitemap-core.xml");
    expect(indexXml).toContain("https://web-ready.ag/sitemap-services.xml");
    expect(indexXml).toContain("https://web-ready.ag/sitemap-locations.xml");
    expect(indexXml).toContain("https://web-ready.ag/sitemap-guides.xml");
    expect(indexXml).toContain("https://web-ready.ag/sitemap-compare.xml");
    expect(indexXml).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);

    const locRes = await aeoRouter.request("/sitemap-locations.xml");
    expect(locRes.status).toBe(200);
    const locXml = await locRes.text();
    expect(locXml).toContain("<urlset");
    expect(locXml).toContain("https://web-ready.ag/locations/miami");
    expect(locXml).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);

    const guidesRes = await aeoRouter.request("/sitemap-guides.xml");
    expect(guidesRes.status).toBe(200);
    expect(await guidesRes.text()).toContain("https://web-ready.ag/blog/aeo-guide");

    const compareRes = await aeoRouter.request("/sitemap-compare.xml");
    expect(compareRes.status).toBe(200);
    expect(await compareRes.text()).toContain("https://web-ready.ag/compare/enterprise-aeo");
  });

  it("/llms-full.txt omits placeholder 555 phone numbers and documents separated training allow policy", async () => {
    const res = await aeoRouter.request("/llms-full.txt");
    const body = await res.text();
    expect(body).not.toContain("555-0147");
    expect(body).toContain("OAI-SearchBot");
    expect(body).toContain("GPTBot");
  });

  it("degrades gracefully with 200 OK XML/Markdown when DB is unreachable", async () => {
    mockDbShouldThrow = true;
    try {
      const smRes = await aeoRouter.request("/sitemap.xml");
      expect(smRes.status).toBe(200);
      expect(await smRes.text()).toContain("https://web-ready.ag/sitemap-compare.xml");

      const llmsRes = await aeoRouter.request("/llms.txt");
      expect(llmsRes.status).toBe(200);
      expect(await llmsRes.text()).toContain("# WEB-READY/AG");
    } finally {
      mockDbShouldThrow = false;
    }
  });

  it("never emits URL #fragments in /sitemap-services.xml", async () => {
    const res = await aeoRouter.request("/sitemap-services.xml");
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("<loc>https://web-ready.ag/services</loc>");
    expect(xml).not.toContain("#");
  });

  it("serves pre-chunked local-LLM RAG stream at /llms-chunks.jsonl and A2A card at /.well-known/agent.json", async () => {
    const chunksRes = await aeoRouter.request("/llms-chunks.jsonl");
    expect(chunksRes.status).toBe(200);
    expect(chunksRes.headers.get("etag")).toBeTruthy();
    const lines = (await chunksRes.text()).trim().split("\n");
    expect(lines.length).toBeGreaterThan(0);
    const first = JSON.parse(lines[0]) as { chunkId: string; tokenEstimate: number; text: string };
    expect(first.chunkId).toMatch(/^[a-f0-9]{16,64}$/);
    expect(first.tokenEstimate).toBeGreaterThan(0);
    expect(first.tokenEstimate).toBeLessThanOrEqual(384);

    const cardRes = await aeoRouter.request("/.well-known/agent.json");
    expect(cardRes.status).toBe(200);
    const card = (await cardRes.json()) as { name: string; capabilities: unknown; endpoints: unknown };
    expect(card.name).toContain("WEB-READY/AG");
    expect(card.capabilities).toBeTruthy();
  });

  it("bounds POST /api/titan-audit and does not inject WebReady's own robots.txt when omitted", async () => {
    const res = await aeoRouter.request("/api/titan-audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://external.example.com/",
        html: "<!doctype html><html><head><title>Ext</title></head><body><h1>Ext</h1></body></html>",
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; audit: { layers: Array<{ checks: Array<{ label: string; passed: boolean }> }> } };
    expect(json.ok).toBe(true);
    const paramFenceCheck = json.audit.layers[0].checks.find((c) => c.label.includes("query-parameter crawl fence"));
    expect(paramFenceCheck?.passed).toBe(false);
  });

  it("extracts clean agent Markdown via POST /api/markdown with Accept negotiation and blocks SSRF on GET /api/markdown", async () => {
    const mdRes = await aeoRouter.request("/api/markdown", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/markdown" },
      body: JSON.stringify({
        url: "https://docs.example.com/guide",
        html: "<!doctype html><html lang='en'><head><title>Guide</title></head><body><main><h1>Agent Guide</h1><p>Deterministic crawl specs.</p></main></body></html>",
      }),
    });
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toContain("text/markdown");
    expect(mdRes.headers.get("vary")).toContain("Accept");
    const mdText = await mdRes.text();
    expect(mdText).toContain("# Agent Guide");
    expect(mdText).toContain("content_sha256:");

    const ssrfRes = await aeoRouter.request("/api/markdown?url=http://127.0.0.1:8080/secret");
    expect(ssrfRes.status).toBe(400);
  });
});
