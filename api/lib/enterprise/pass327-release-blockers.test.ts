import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createPinnedLookupFn, MAX_REDIRECT_HOPS } from "../url-guard";
import { resolveCityWikidataUri } from "../json-ld";
import { generateTitanLayerArtifacts } from "../artifact-generator";
import { enterpriseRouter } from "../../routers/enterprise-router";
import { aeoRouter } from "../../routers/aeo";
import { extractCleanMarkdown } from "./markdown-extractor";
import { enrichSiteForAgents } from "./agent-enrichment";
import { buildUnifiedCheckpointGraph } from "./unified-checkpoint-graph";

describe("pass327 release-blocker regressions", () => {
  it("pins DNS lookup deterministically to validated public addresses", async () => {
    const pinned = createPinnedLookupFn([{ address: "93.184.216.34", family: 4 }]);
    const single = await new Promise<{ address: string; family: number }>((resolve, reject) => {
      pinned("rebind.example.com", { all: false }, (err, address, family) => {
        if (err) reject(err);
        else resolve({ address: String(address), family: family ?? 0 });
      });
    });
    expect(single).toEqual({ address: "93.184.216.34", family: 4 });
    expect(MAX_REDIRECT_HOPS).toBe(3);

    const all = await new Promise<Array<{ address: string; family: number }>>((resolve, reject) => {
      pinned("rebind.example.com", { all: true }, (err, addresses) => {
        if (err) reject(err);
        else resolve(addresses as Array<{ address: string; family: number }>);
      });
    });
    expect(all).toEqual([{ address: "93.184.216.34", family: 4 }]);
  });

  it("never caches dynamic POST /api/markdown responses publicly", async () => {
    const req = new Request("http://localhost/api/markdown", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/markdown",
      },
      body: JSON.stringify({
        url: "https://example.com/page",
        html: "<html><head><title>Dynamic</title></head><body><h1>Hello</h1><p>Content body.</p></body></html>",
      }),
    });
    const res = await aeoRouter.fetch(req);
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("cache-control") || "";
    expect(cacheControl).toContain("private");
    expect(cacheControl).toContain("no-store");
    expect(cacheControl).not.toContain("public");
  });

  it("rejects mlMode='live' on public enterprise procedures and guarantees exact byte-repeatability", async () => {
    const caller = enterpriseRouter.createCaller({ req: new Request("http://localhost"), user: null } as never);
    const sampleInput = {
      url: "https://example.com/",
      html: "<html><head><title>Example</title></head><body><h1>Example Service</h1><p>Details here.</p></body></html>",
    };

    await expect(
      caller.runEnterpriseParityAudit({ ...sampleInput, mlMode: "live" } as never),
    ).rejects.toThrow();
    await expect(
      caller.enrichSiteForAgents({ ...sampleInput, mlMode: "live" } as never),
    ).rejects.toThrow();

    const first = await caller.runEnterpriseParityAudit({ ...sampleInput, mlMode: "shadow" });
    const second = await caller.runEnterpriseParityAudit({ ...sampleInput, mlMode: "shadow" });
    expect("latencyUs" in first.mlDecision).toBe(false);
    expect("cacheHit" in first.mlDecision).toBe(false);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("never fabricates dates, reviewers, credentials, LinkedIn search URLs, or Florida/SEO Wikidata fallbacks", () => {
    expect(resolveCityWikidataUri("Nonexistentville", "XX")).toBeNull();

    const sparseHtml = "<html><head><title>Sparse Clinic</title></head><body><h1>Sparse Clinic</h1><p>Basic info.</p></body></html>";
    const pkg = enrichSiteForAgents({ url: "https://sparse.example.com/", html: sparseHtml });
    expect(pkg.artifacts.jsonLdGraph).not.toContain("2026-12-22");
    expect(pkg.artifacts.jsonLdGraph).not.toContain("Editorial & Architecture Board");
    expect(pkg.artifacts.jsonLdGraph).not.toContain("Verified Domain Reviewer");
    expect(pkg.artifacts.jsonLdGraph).not.toContain("First-Party Primary Fact Verification");
    expect(pkg.artifacts.jsonLdGraph).not.toContain("linkedin.com/search/results");
    expect(pkg.missingRequiredFactSlots.some((s) => s.property === "dateModified")).toBe(true);

    const bundle = generateTitanLayerArtifacts({
      domain: "https://sparse.example.com",
      brandName: "Sparse Co",
      niche: "Consulting",
      city: "Nowheretown",
      state: "ZZ",
    });
    expect(bundle.jsonLdGraph).not.toContain("https://www.wikidata.org/entity/Q812");
    expect(bundle.llmsTxt).toContain("unverified");
  });

  it("marks unmeasured Titan runtime/crawl/contrast checkpoints as not_applicable instead of hard-coded pass", () => {
    const graph = buildUnifiedCheckpointGraph({
      url: "https://unmeasured.example.com/",
      html: "<html><head><title>Test</title></head><body><h1>Test</h1></body></html>",
    });
    const byId = new Map(graph.rows.map((r) => [r.checkpoint_id, r]));
    for (const id of [
      "titan-l1-mobile-tbt-under-200ms",
      "titan-l3-zero-orphan-link-mesh",
      "titan-l5-wcag-aa-contrast-compliance",
      "titan-l7-clean-client-runtime",
    ]) {
      const row = byId.get(id);
      expect(row?.status).toBe("not_applicable");
      expect(row?.score).toBeNull();
    }
  });

  it("enforces <= 384-token chunk cap even with attacker-controlled long entity, heading, and unbroken tokens", () => {
    const longHeading = "H".repeat(2500);
    const longEntity = "E".repeat(2500);
    const unbrokenWord = "X".repeat(3000);
    const html = `<html><body><main><h2>${longHeading}</h2><p>${unbrokenWord}</p></main></body></html>`;
    const result = extractCleanMarkdown({
      url: "https://attacker.example.com/",
      html,
      brandName: longEntity,
      maxChunkTokens: 384,
    });
    expect(result.chunks.length).toBeGreaterThan(1);
    for (const chunk of result.chunks) {
      expect(chunk.tokenEstimate).toBeLessThanOrEqual(384);
    }
  });

  it("prevents regression to assumed TTFB, literal unmeasured Titan passes, or hardcoded Vercel after headers", () => {
    const graphSource = readFileSync(path.join(process.cwd(), "api/lib/enterprise/unified-checkpoint-graph.ts"), "utf8");
    const enrichmentSource = readFileSync(path.join(process.cwd(), "api/lib/enterprise/agent-enrichment.ts"), "utf8");
    expect(graphSource).not.toContain("ttfbMs ?? 80");
    for (const id of [
      "titan-l1-mobile-tbt-under-200ms",
      "titan-l3-zero-orphan-link-mesh",
      "titan-l5-wcag-aa-contrast-compliance",
      "titan-l7-clean-client-runtime",
    ]) {
      expect(graphSource).not.toContain(`"${id}": true`);
      expect(graphSource).not.toContain(`${id}: true`);
    }
    for (const forbidden of [
      'ttfbMs: 22',
      '"x-vercel-cache": "HIT"',
      'edge;dur=22',
      'h3=":443"',
      '"content-encoding": "br"',
    ]) {
      expect(enrichmentSource).not.toContain(forbidden);
    }
  });

});
