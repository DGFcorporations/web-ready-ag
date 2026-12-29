import { beforeEach, describe, it, expect, vi } from "vitest";

const { storedPromptRuns } = vi.hoisted(() => ({
  storedPromptRuns: { value: undefined as GeoPromptRunInput[] | undefined },
}));

vi.mock("../queries/prompt-runs", () => ({
  loadPromptRunsForDomain: vi.fn(async () => storedPromptRuns.value),
  normalizePromptRunDomain: (raw: string) => raw.trim().toLowerCase(),
}));

import { appRouter } from "../router";
import type { TrpcContext } from "../context";
import { buildEnterpriseRobotsTxt, type GeoPromptRunInput, type LlmEngineId } from "../lib/enterprise";

function createPublicCaller() {
  const ctx: TrpcContext = {
    req: new Request("https://web-ready.ag/api/trpc"),
    resHeaders: new Headers(),
  };
  return appRouter.createCaller(ctx);
}

function createRoleCaller(role: "user" | "admin") {
  const now = new Date();
  const ctx: TrpcContext = {
    req: new Request("https://web-ready.ag/api/trpc"),
    resHeaders: new Headers(),
    user: {
      id: role === "admin" ? 1 : 2,
      unionId: `local:${role}@web-ready.ag`,
      name: role === "admin" ? "Admin" : "Member",
      email: `${role}@web-ready.ag`,
      passwordHash: "scrypt$32768$8$1$c2FsdA==$aGFzaA==",
      avatar: null,
      role,
      phone: null,
      businessName: null,
      location: null,
      industry: null,
      createdAt: now,
      updatedAt: now,
      lastSignInAt: now,
    },
  };
  return appRouter.createCaller(ctx);
}

describe("tRPC Enterprise 4-Layer Router (enterprise-router)", () => {
  beforeEach(() => {
    storedPromptRuns.value = undefined;
  });

  it("getGovernancePolicy returns separated retrieval vs training bots (training allowed) and telemetry specs", async () => {
    const caller = createPublicCaller();
    const policy = await caller.enterprise.getGovernancePolicy();

    expect(policy.retrievalBots.some((b) => b.id === "OAI-SearchBot")).toBe(true);
    expect(policy.trainingBots.some((b) => b.id === "GPTBot")).toBe(true);
    expect(policy.trainingAllowPolicy).toBe("ALLOW_EXPLICIT_ZERO_PENALTY");
    expect(policy.ga4AiReferralDomains).toContain("chatgpt.com");
    expect(policy.gscBigQueryTables).toContain("searchdata_url_impression");
  });

  it("analyzeCrawlLogs parses NDJSON logs cleanly via tRPC", async () => {
    const caller = createPublicCaller();
    const log = JSON.stringify({
      ClientRequestPath: "/pricing",
      EdgeResponseStatus: 200,
      ClientRequestUserAgent: "Mozilla/5.0 (compatible; PerplexityBot/1.0)",
    });

    const result = await caller.enterprise.analyzeCrawlLogs({
      rawLogs: log,
      knownSitemapUrls: ["/pricing", "/services"],
      citationsCount: 1,
    });

    expect(result.retrievalBotHits).toBe(1);
    expect(result.uncrawledHighValueUrls).toEqual(["/services"]);
    expect(result.crawlToCitationRatio).toBe(1);
  });

  it("corroborateEntity validates NAP & domain consistency across external snapshots", async () => {
    const caller = createPublicCaller();
    const result = await caller.enterprise.corroborateEntity({
      canonical: {
        name: "WEB-READY/AG",
        domain: "https://web-ready.ag",
        city: "Tampa",
        state: "FL",
      },
      externalSources: [
        { source: "gbp", name: "WEB-READY/AG", domain: "https://www.web-ready.ag", city: "Tampa", state: "FL" },
      ],
      thirdPartyCitations90d: 22,
      favorableSentimentPct: 92,
    });

    expect(result.entityConflictCount).toBe(0);
    expect(result.passed).toBe(true);
  });

  it("auditEnterprisePage evaluates raw HTML + robots.txt across all 4 enterprise layers", async () => {
    const caller = createPublicCaller();
    const report = await caller.enterprise.auditEnterprisePage({
      url: "https://web-ready.ag/pricing",
      html: `<!doctype html><html><head><link rel="canonical" href="https://web-ready.ag/pricing" /><title>Pricing</title></head><body><main><h1>Pricing</h1><p>Last Updated: 2026-11-12</p></main></body></html>`,
      robotsTxt: buildEnterpriseRobotsTxt("https://web-ready.ag"),
      lcpMs: 1100,
    });

    expect(report.botGovernance.allTrainingBotsAllowed).toBe(true);
    expect(report.layers.seo).toBeDefined();
    expect(report.layers.aeo).toBeDefined();
    expect(report.layers.geo).toBeDefined();
    expect(report.layers.aio).toBeDefined();
  });

  it("enforces adminQuery auth and SSRF guard on crawlSite and crawlSites with zero artificial caps", async () => {
    const publicCaller = createPublicCaller();
    const userCaller = createRoleCaller("user");
    const adminCaller = createRoleCaller("admin");

    await expect(
      publicCaller.enterprise.crawlSite({ url: "https://example.com/" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    await expect(
      userCaller.enterprise.crawlSite({ url: "https://example.com/" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      publicCaller.enterprise.crawlSites({ urls: ["https://example.com/"] }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    await expect(
      userCaller.enterprise.crawlSites({ urls: ["https://example.com/"] }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Admin caller passes auth and is stopped by SSRF validation on private/loopback URLs
    await expect(
      adminCaller.enterprise.crawlSite({
        url: "http://127.0.0.1:8080/",
        maxPages: 5000,
        maxDepth: 50,
        concurrency: 20,
        timeoutBudgetMs: 600_000,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    // Admin caller with > 5 URLs containing private/loopback fails SSRF validation rather than a site-count cap
    await expect(
      adminCaller.enterprise.crawlSites({
        urls: [
          "https://a.example.com/",
          "https://b.example.com/",
          "https://c.example.com/",
          "https://d.example.com/",
          "https://e.example.com/",
          "http://169.254.169.254/latest/meta-data/",
        ],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("scores supplied buyer-prompt runs in unified graph and enrichment endpoints and gates prompt batch import", async () => {
    const publicCaller = createPublicCaller();
    const userCaller = createRoleCaller("user");
    const adminCaller = createRoleCaller("admin");
    const sampleHtml = "<!doctype html><html lang='en'><head><title>Austin Longevity Clinic</title></head><body><main><h1>Austin Longevity Clinic</h1><p>Peptide therapy in Austin, TX starting at $275/mo.</p></main></body></html>";
    const engines: LlmEngineId[] = ["chatgpt", "google_aio", "google_ai_mode", "perplexity", "claude"];
    const geoPromptRuns: GeoPromptRunInput[] = engines.map((engine) => ({
      prompt: "best peptide clinic in austin",
      stage: "decision",
      engine,
      citedBrand: true,
      competitorCitations: 0,
      provenance: "owned",
      sentiment: "favorable",
    }));

    const unified = await publicCaller.enterprise.runUnifiedCheckpointGraph({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
      geoPromptRuns,
    });
    expect(unified.report.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status).toBe("pass");
    expect(unified.report.rows.find((r) => r.checkpoint_id === "geo-prompt-02")?.status).toBe("fail");

    const enriched = await publicCaller.enterprise.enrichSiteForAgents({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
      geoPromptRuns,
    });
    expect(enriched.unifiedGraphBefore.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status).toBe("pass");
    expect(enriched.unifiedGraphAfterPreview.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status).toBe("pass");

    await expect(
      publicCaller.enterprise.importPromptBatch({ domain: "example.com", content: "prompt" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      userCaller.enterprise.importPromptBatch({ domain: "example.com", content: "prompt" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      adminCaller.enterprise.importPromptBatch({
        domain: "example.com",
        content: "prompt,stage\nhello,decision",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      publicCaller.enterprise.previewPromptBatch({ content: "prompt" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      userCaller.enterprise.previewPromptBatch({ content: "prompt" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      adminCaller.enterprise.previewPromptBatch({
        content:
          "prompt,stage,engine,citedBrand,provenance,sentiment\nhello,decision,chatgpt,maybe,owned,favorable\n",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("row 2: citedBrand"),
    });
    const preview = await adminCaller.enterprise.previewPromptBatch({
      content:
        "prompt,stage,engine,citedBrand,provenance,sentiment\nhello,decision,chatgpt,true,owned,favorable\n",
    });
    expect(preview).toMatchObject({
      format: "csv",
      benchmark: { totalRuns: 1, uniquePromptsCount: 1, enginesCovered: ["chatgpt"] },
    });
    expect(preview.benchmark.passes5EngineMinimum).toBe(false);
  });

  it("auto-loads stored prompt runs for the audited domain when none are supplied", async () => {
    const sampleHtml = "<!doctype html><html lang='en'><head><title>Austin Longevity Clinic</title></head><body><main><h1>Austin Longevity Clinic</h1><p>Peptide therapy in Austin, TX starting at $275/mo.</p></main></body></html>";
    const engines: LlmEngineId[] = ["chatgpt", "google_aio", "google_ai_mode", "perplexity", "claude"];
    storedPromptRuns.value = engines.map((engine) => ({
      prompt: "best peptide clinic in austin",
      stage: "decision",
      engine,
      citedBrand: true,
      competitorCitations: 0,
      provenance: "owned",
      sentiment: "favorable",
    }));

    const caller = createPublicCaller();
    const unified = await caller.enterprise.runUnifiedCheckpointGraph({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
    });
    expect(unified.report.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status).toBe("pass");

    const enriched = await caller.enterprise.enrichSiteForAgents({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
    });
    expect(
      enriched.unifiedGraphBefore.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status,
    ).toBe("pass");

    const explicit = await caller.enterprise.runUnifiedCheckpointGraph({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
      geoPromptRuns: [storedPromptRuns.value[0]],
    });
    expect(explicit.report.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status).toBe("warn");
  });

  it("exposes runEnterpriseParityAudit, analyzeBigQueryWarehouse, and enrichSiteForAgents and gates live/DB telemetry writes with adminQuery", async () => {
    const publicCaller = createPublicCaller();
    const userCaller = createRoleCaller("user");
    const adminCaller = createRoleCaller("admin");

    const parity = await publicCaller.enterprise.runEnterpriseParityAudit({
      url: "https://austinclinic.example.com/",
      html: "<!doctype html><html lang='en'><head><title>Austin Longevity Clinic</title></head><body><main><h1>Austin Longevity Clinic</h1><p>Peptide therapy in Austin, TX starting at $275/mo.</p></main></body></html>",
    });
    expect(parity.checks).toHaveLength(53);
    expect(parity.mlDecision.mode).toBe("shadow");

    const extractedMd = await publicCaller.enterprise.extractMarkdown({
      url: "https://austinclinic.example.com/",
      html: "<!doctype html><html lang='en'><head><title>Austin Longevity Clinic</title></head><body><main><h1>Austin Longevity Clinic</h1><p>Peptide therapy in Austin, TX starting at $275/mo.</p></main></body></html>",
    });
    expect(extractedMd.fullMarkdown).toContain("# Austin Longevity Clinic");
    expect(extractedMd.chunks.length).toBeGreaterThan(0);

    const sampleHtml = "<!doctype html><html lang='en'><head><title>Austin Longevity Clinic</title><meta name='viewport' content='width=device-width, initial-scale=1'></head><body><main><h1>Austin Longevity Clinic</h1><p>Peptide therapy in Austin, TX starting at $275/mo.</p></main></body></html>";
    const unified = await publicCaller.enterprise.runUnifiedCheckpointGraph({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
      ttfbMs: 180,
      mobileHtml: sampleHtml,
      mobileTtfbMs: 190,
    });
    expect(unified.report.totalCheckpoints).toBe(232);
    expect(unified.report.cycleFree).toBe(true);
    expect(unified.report.graph.nodeCount).toBe(249);
    expect(unified.csv.trim().split("\n")).toHaveLength(233);
    expect(unified.markdownRunbook).toContain("Unified 232-Checkpoint Agent Execution Runbook");
    expect(unified.report.mobileReport.mobileParityRatio).toBe(1);
    expect(unified.report.mobileReport.checks.find((c) => c.id === "mob-cwv-ttfb")?.status).toBe("pass");
    expect(JSON.parse(unified.requiredFindingsJson).findings).toHaveLength(232);
    expect(unified.requiredFindingsMd).toContain("| step | id | suite | layer | engine | status | measured value | evidence | reason | remediation |");

    const bq = await publicCaller.enterprise.analyzeBigQueryWarehouse({
      domain: "austinclinic.example.com",
      gscRows: [
        {
          dataDate: "2026-12-20",
          url: "https://austinclinic.example.com/a",
          query: "peptide therapy austin",
          clicks: 15,
          impressions: 500,
          avgPosition: 4.5,
        },
        {
          dataDate: "2026-12-20",
          url: "https://austinclinic.example.com/b",
          query: "peptide therapy austin",
          clicks: 10,
          impressions: 350,
          avgPosition: 7.2,
        },
      ],
    });
    expect(bq.cannibalizationClusters).toHaveLength(1);
    expect(bq.sqlPack.partitionPruningVerified).toBe(true);

    const enriched = await publicCaller.enterprise.enrichSiteForAgents({
      url: "https://austinclinic.example.com/",
      html: sampleHtml,
      ttfbMs: 180,
      mobileHtml: sampleHtml,
      mobileTtfbMs: 190,
    });
    expect(enriched.parityAfterPreview.overallScore).toBeGreaterThan(enriched.parityBefore.overallScore);
    expect(enriched.unifiedGraphBefore.mobileReport.mobileParityRatio).toBe(1);
    expect(JSON.parse(enriched.artifacts.requiredFindingsJson).findings).toHaveLength(232);
    const fallbackMarker = "classic audit report unavailable; deterministic inline fallback";
    expect(enriched.unifiedGraphBefore.rows.filter((r) => r.suite === "classic_74").some((r) => r.measured_value.includes(fallbackMarker))).toBe(false);
    expect(enriched.unifiedGraphAfterPreview.rows.filter((r) => r.suite === "classic_74").some((r) => r.measured_value.includes(fallbackMarker))).toBe(false);

    await expect(
      publicCaller.enterprise.enrichLiveUrlForAgents({ url: "https://example.com/" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      userCaller.enterprise.recordEntityCorroboration({
        domain: "example.com",
        sourceType: "gbp",
        conflictCount: 0,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      userCaller.enterprise.recordBotProbes({
        domain: "example.com",
        targetUrl: "https://example.com/",
        probes: [{ bot: "BraveBot", category: "search_retrieval", status: 200, wafBlocked: false, challengeDetected: false, ok: true }],
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      userCaller.enterprise.enqueueSchemaVerificationJob({
        domain: "example.com",
        targetUrl: "https://example.com/",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      adminCaller.enterprise.enrichLiveUrlForAgents({ url: "http://127.0.0.1/" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
