import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  clientAuditSnapshots,
  clientDomains,
  clientRemediationItems,
  type ClientAuditSnapshot,
  type ClientDomain,
} from "@db/schema";
import { adminQuery, authedQuery, createRouter, publicQuery } from "../middleware";
import { getDb } from "../queries/connection";
import { loadPromptRunsForDomain } from "../queries/prompt-runs";
import {
  enrichSiteForAgents,
  generatePerSiteSql,
  geoPromptRunsSchema,
  renderClientReportHtml,
  type AgentEnrichmentPackage,
  type GeoPromptRunInput,
} from "../lib/enterprise";
import { buildRequiredFindings } from "../lib/enterprise/required-findings";
import { auditHtmlOffline } from "../lib/seo-audit";
import {
  MAX_HTML_BYTES,
  MAX_ROBOTS_BYTES,
  safeFetchText,
  validatePublicAuditUrl,
} from "../lib/url-guard";
import { defaultLiveAuditGuard, extractClientKey } from "../lib/rate-limit";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function hashShareToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function generateShareToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashShareToken(rawToken) };
}

export function timingSafeTokenMatch(storedHash: string | null, rawToken: string): boolean {
  if (!storedHash || storedHash.length !== 64) return false;
  const candidate = hashShareToken(rawToken);
  const a = Buffer.from(storedHash, "hex");
  const b = Buffer.from(candidate, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function normalizeAssignedDomain(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const validation = validatePublicAuditUrl(withScheme);
  if (!validation.ok || !validation.url) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: validation.reason || "Invalid public domain URL.",
    });
  }
  return validation.url.toString();
}

export function assertTenantAccess(
  domain: Pick<ClientDomain, "userId">,
  user: { id: number; role: string },
): void {
  if (user.role === "admin") return;
  if (Number(domain.userId) !== Number(user.id)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to access this client domain.",
    });
  }
}

export interface PortalSnapshotSummary {
  totalCheckpoints: number;
  overallScore: number;
  grade: string;
  parityScore: number;
  mobileScore: number;
  mobileParityRatio: number | null;
  engines: {
    seo: { score: number; grade: string };
    aeo: { score: number; grade: string };
    geo: { score: number; grade: string };
    aio: { score: number; grade: string };
  };
  layers: Array<{
    layerId: number;
    name: string;
    score: number;
    grade: string;
    passed: number;
    warn: number;
    fail: number;
  }>;
  benchmarkDeltas: Array<{
    id: string;
    name: string;
    role: string;
    benchmarkScore: number;
    clientScore: number;
    scoreDelta: number;
  }>;
  statusCounts: {
    pass: number;
    warn: number;
    fail: number;
    missing: number;
  };
}

export function buildSnapshotPersistencePayload(pkg: AgentEnrichmentPackage, generatedAt = new Date().toISOString()) {
  const g = pkg.unifiedGraphBefore;
  const findings = buildRequiredFindings(g);
  const passCount = findings.findings.filter((f) => f.status === "PASS").length;
  const warnCount = findings.findings.filter((f) => f.status === "WARN").length;
  const failCount = findings.findings.filter((f) => f.status === "FAIL").length;
  const missingCount = findings.findings.filter((f) => f.status === "MISSING_ON_SITE").length;

  const summary: PortalSnapshotSummary = {
    totalCheckpoints: g.totalCheckpoints,
    overallScore: g.overallScore,
    grade: g.grade,
    parityScore: pkg.parityBefore.overallScore,
    mobileScore: g.mobileReport.score,
    mobileParityRatio: g.mobileReport.mobileParityRatio,
    engines: {
      seo: { score: g.engineBenchmarks.seo.score, grade: g.engineBenchmarks.seo.grade },
      aeo: { score: g.engineBenchmarks.aeo.score, grade: g.engineBenchmarks.aeo.grade },
      geo: { score: g.engineBenchmarks.geo.score, grade: g.engineBenchmarks.geo.grade },
      aio: { score: g.engineBenchmarks.aio.score, grade: g.engineBenchmarks.aio.grade },
    },
    layers: g.layerBenchmarks.map((l) => ({
      layerId: l.layerId,
      name: l.name,
      score: l.score,
      grade: l.grade,
      passed: l.passed,
      warn: l.warn,
      fail: l.fail,
    })),
    benchmarkDeltas: g.benchmarkDeltas.map((b) => ({
      id: b.id,
      name: b.name,
      role: b.role,
      benchmarkScore: b.benchmarkScore,
      clientScore: b.clientScore,
      scoreDelta: b.scoreDelta,
    })),
    statusCounts: {
      pass: passCount,
      warn: warnCount,
      fail: failCount,
      missing: missingCount,
    },
  };

  const actionableFindings = findings.findings
    .filter((f) => f.status === "FAIL" || f.status === "MISSING_ON_SITE" || f.status === "WARN")
    .slice(0, 60)
    .map((f) => ({
      checkpointId: f.id,
      layerId: f.layer,
      engine: f.engine,
      priority: f.status === "FAIL" ? "critical" : f.status === "MISSING_ON_SITE" ? "high" : "medium",
      status: "open" as const,
      title: `${f.id} (${f.status})`.slice(0, 255),
      remediation: f.remediation,
      artifactTarget: f.artifact_target.slice(0, 80),
    }));

  return {
    targetUrl: g.url,
    overallScore: g.overallScore,
    grade: g.grade,
    parityScore: pkg.parityBefore.overallScore,
    mobileScore: g.mobileReport.score,
    seoScore: g.engineBenchmarks.seo.score,
    aeoScore: g.engineBenchmarks.aeo.score,
    geoScore: g.engineBenchmarks.geo.score,
    aioScore: g.engineBenchmarks.aio.score,
    passCount,
    warnCount,
    failCount,
    missingCount,
    graphSha256: g.graphFingerprintSha256,
    reportHtml: renderClientReportHtml(pkg, generatedAt),
    perSiteSql: generatePerSiteSql(pkg, generatedAt),
    summaryJson: summary,
    remediationDrafts: actionableFindings,
  };
}

async function runLiveEnrichmentForUrl(
  targetUrl: string,
  geoPromptRuns?: GeoPromptRunInput[],
): Promise<AgentEnrichmentPackage> {
  const validation = validatePublicAuditUrl(targetUrl);
  if (!validation.ok || !validation.origin || !validation.url) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: validation.reason || "Blocked domain URL.",
    });
  }
  const origin = validation.origin;
  const mobileUserAgent =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 WebReadyAG-MobileAudit/1.0";
  const [pageRes, mobilePageRes, robotsRes, sitemapRes, llmsRes, llmsFullRes, chunksRes, apiCatRes, agentCardRes] =
    await Promise.all([
      safeFetchText(validation.url.toString(), { maxBytes: MAX_HTML_BYTES }),
      safeFetchText(validation.url.toString(), {
        maxBytes: MAX_HTML_BYTES,
        userAgent: mobileUserAgent,
      }),
      safeFetchText(`${origin}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
      safeFetchText(`${origin}/sitemap.xml`, { maxBytes: MAX_ROBOTS_BYTES * 2 }),
      safeFetchText(`${origin}/llms.txt`, { maxBytes: MAX_ROBOTS_BYTES }),
      safeFetchText(`${origin}/llms-full.txt`, { maxBytes: MAX_HTML_BYTES }),
      safeFetchText(`${origin}/llms-chunks.jsonl`, { maxBytes: MAX_HTML_BYTES }),
      safeFetchText(`${origin}/.well-known/api-catalog`, { maxBytes: MAX_ROBOTS_BYTES }),
      safeFetchText(`${origin}/.well-known/agent.json`, { maxBytes: MAX_ROBOTS_BYTES }),
    ]);

  if (!pageRes.ok && pageRes.status === null) {
    throw new TRPCError({
      code: "BAD_GATEWAY",
      message: pageRes.error || "Unable to fetch target domain for live 200-point audit.",
    });
  }

  const finalUrl = pageRes.finalUrl || validation.url.toString();
  const robotsTxt = robotsRes.ok ? robotsRes.text : undefined;
  const classicReport = auditHtmlOffline({
    url: finalUrl,
    html: pageRes.text,
    headers: pageRes.headers,
    robotsTxt,
    hasLlmsTxt: llmsRes.ok,
    ttfbMs: pageRes.status === null ? undefined : pageRes.ttfbMs,
  });

  const enrichmentInput = {
    url: finalUrl,
    html: pageRes.text,
    status: pageRes.status ?? 200,
    headers: pageRes.headers,
    ttfbMs: pageRes.status === null ? undefined : pageRes.ttfbMs,
    mobileHtml: mobilePageRes.ok ? mobilePageRes.text : undefined,
    mobileTtfbMs: mobilePageRes.status === null ? undefined : mobilePageRes.ttfbMs,
    robotsTxt,
    classicReport,
    sitemapXml: sitemapRes.ok ? sitemapRes.text : undefined,
    llmsTxt: llmsRes.ok ? llmsRes.text : undefined,
    llmsFullTxt: llmsFullRes.ok ? llmsFullRes.text : undefined,
    llmsChunksJsonl: chunksRes.ok ? chunksRes.text : undefined,
    apiCatalog: {
      status: apiCatRes.status,
      contentType: apiCatRes.headers?.["content-type"] ?? null,
      body: apiCatRes.text,
      truncated: Boolean(apiCatRes.truncated),
    },
    agentCardJson: {
      status: agentCardRes.status,
      contentType: agentCardRes.headers?.["content-type"] ?? null,
      body: agentCardRes.text,
      truncated: Boolean(agentCardRes.truncated),
    },
    geoPromptRuns,
  };

  const firstPass = enrichSiteForAgents(enrichmentInput);
  const classicReportAfter = auditHtmlOffline({
    url: firstPass.extractedFacts.canonicalUrl,
    html: firstPass.artifacts.enrichedHtmlPreview,
    robotsTxt: firstPass.artifacts.robotsTxt,
    hasLlmsTxt: true,
    ttfbMs: enrichmentInput.ttfbMs,
  });
  return enrichSiteForAgents({
    ...enrichmentInput,
    classicReportAfter,
  });
}

function toPublicDomainView(domain: ClientDomain) {
  return {
    id: domain.id,
    domain: domain.domain,
    displayName: domain.displayName,
    brandAccent: domain.brandAccent,
    shareEnabled: domain.shareEnabled,
    createdAt: domain.createdAt,
    updatedAt: domain.updatedAt,
  };
}

function toTrendPoint(s: ClientAuditSnapshot) {
  return {
    id: s.id,
    overallScore: s.overallScore,
    grade: s.grade,
    parityScore: s.parityScore,
    mobileScore: s.mobileScore,
    seoScore: s.seoScore,
    aeoScore: s.aeoScore,
    geoScore: s.geoScore,
    aioScore: s.aioScore,
    passCount: s.passCount,
    warnCount: s.warnCount,
    failCount: s.failCount,
    missingCount: s.missingCount,
    graphSha256: s.graphSha256,
    createdAt: s.createdAt,
  };
}

export const clientPortalRouter = createRouter({
  assignDomain: adminQuery
    .input(
      z.object({
        userId: z.number().int().positive(),
        domain: z.string().min(3).max(255),
        displayName: z.string().min(1).max(255),
        brandAccent: z.string().regex(HEX_COLOR_RE).default("#C8A45C"),
      }),
    )
    .mutation(async ({ input }) => {
      const normalized = normalizeAssignedDomain(input.domain);
      const db = getDb();
      const [inserted] = await db
        .insert(clientDomains)
        .values({
          userId: input.userId,
          domain: normalized,
          displayName: input.displayName.trim(),
          brandAccent: input.brandAccent,
          shareEnabled: false,
          shareTokenHash: null,
        })
        .$returningId();

      return {
        id: inserted.id,
        userId: input.userId,
        domain: normalized,
        displayName: input.displayName.trim(),
        brandAccent: input.brandAccent,
        shareEnabled: false,
      };
    }),

  saveOfflineSnapshot: adminQuery
    .input(
      z.object({
        clientDomainId: z.number().int().positive(),
        html: z.string().min(1).max(MAX_HTML_BYTES),
        robotsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        sitemapXml: z.string().max(MAX_ROBOTS_BYTES * 2).optional(),
        llmsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        llmsFullTxt: z.string().max(MAX_HTML_BYTES).optional(),
        headers: z.record(z.string().max(128), z.string().max(4096)).optional(),
        ttfbMs: z.number().min(0).max(60_000).optional(),
        geoPromptRuns: geoPromptRunsSchema.optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(eq(clientDomains.id, input.clientDomainId))
        .limit(1);
      if (!domain) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Client domain not found." });
      }

      const geoPromptRuns =
        input.geoPromptRuns ?? (await loadPromptRunsForDomain(domain.domain));
      const classicReport = auditHtmlOffline({
        url: domain.domain,
        html: input.html,
        headers: input.headers,
        robotsTxt: input.robotsTxt,
        hasLlmsTxt: Boolean(input.llmsTxt),
        ttfbMs: input.ttfbMs,
      });
      const firstPass = enrichSiteForAgents({
        url: domain.domain,
        html: input.html,
        headers: input.headers,
        robotsTxt: input.robotsTxt,
        sitemapXml: input.sitemapXml,
        llmsTxt: input.llmsTxt,
        llmsFullTxt: input.llmsFullTxt,
        ttfbMs: input.ttfbMs,
        geoPromptRuns,
        classicReport,
      });
      const classicReportAfter = auditHtmlOffline({
        url: firstPass.extractedFacts.canonicalUrl,
        html: firstPass.artifacts.enrichedHtmlPreview,
        robotsTxt: firstPass.artifacts.robotsTxt,
        hasLlmsTxt: true,
        ttfbMs: input.ttfbMs,
      });
      const pkg = enrichSiteForAgents({
        url: domain.domain,
        html: input.html,
        headers: input.headers,
        robotsTxt: input.robotsTxt,
        sitemapXml: input.sitemapXml,
        llmsTxt: input.llmsTxt,
        llmsFullTxt: input.llmsFullTxt,
        ttfbMs: input.ttfbMs,
        geoPromptRuns,
        classicReport,
        classicReportAfter,
      });

      const payload = buildSnapshotPersistencePayload(pkg);
      const [saved] = await db
        .insert(clientAuditSnapshots)
        .values({
          clientDomainId: domain.id,
          userId: domain.userId,
          targetUrl: payload.targetUrl,
          overallScore: payload.overallScore,
          grade: payload.grade,
          parityScore: payload.parityScore,
          mobileScore: payload.mobileScore,
          seoScore: payload.seoScore,
          aeoScore: payload.aeoScore,
          geoScore: payload.geoScore,
          aioScore: payload.aioScore,
          passCount: payload.passCount,
          warnCount: payload.warnCount,
          failCount: payload.failCount,
          missingCount: payload.missingCount,
          graphSha256: payload.graphSha256,
          reportHtml: payload.reportHtml,
          perSiteSql: payload.perSiteSql,
          summaryJson: payload.summaryJson,
        })
        .$returningId();

      if (payload.remediationDrafts.length > 0) {
        await db.insert(clientRemediationItems).values(
          payload.remediationDrafts.map((item) => ({
            clientDomainId: domain.id,
            snapshotId: saved.id,
            ...item,
          })),
        );
      }

      return {
        snapshotId: saved.id,
        overallScore: payload.overallScore,
        grade: payload.grade,
        remediationCount: payload.remediationDrafts.length,
        graphSha256: payload.graphSha256,
      };
    }),

  rotateShareToken: adminQuery
    .input(z.object({ clientDomainId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(eq(clientDomains.id, input.clientDomainId))
        .limit(1);
      if (!domain) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Client domain not found." });
      }
      const { rawToken, tokenHash } = generateShareToken();
      await db
        .update(clientDomains)
        .set({ shareTokenHash: tokenHash, shareEnabled: true })
        .where(eq(clientDomains.id, domain.id));
      return {
        clientDomainId: domain.id,
        shareEnabled: true,
        shareToken: rawToken,
        portalPath: `/portal/${rawToken}`,
      };
    }),

  revokeShareToken: adminQuery
    .input(z.object({ clientDomainId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db
        .update(clientDomains)
        .set({ shareTokenHash: null, shareEnabled: false })
        .where(eq(clientDomains.id, input.clientDomainId));
      return { clientDomainId: input.clientDomainId, shareEnabled: false };
    }),

  myDomains: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const rows =
      ctx.user.role === "admin"
        ? await db.select().from(clientDomains).orderBy(desc(clientDomains.updatedAt)).limit(100)
        : await db
            .select()
            .from(clientDomains)
            .where(eq(clientDomains.userId, ctx.user.id))
            .orderBy(desc(clientDomains.updatedAt));
    return rows.map(toPublicDomainView);
  }),

  domainOverview: authedQuery
    .input(z.object({ clientDomainId: z.number().int().positive() }))
    .query(async ({ input, ctx }) => {
      const db = getDb();
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(eq(clientDomains.id, input.clientDomainId))
        .limit(1);
      if (!domain) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Client domain not found." });
      }
      assertTenantAccess(domain, ctx.user);

      const snapshots = await db
        .select()
        .from(clientAuditSnapshots)
        .where(eq(clientAuditSnapshots.clientDomainId, domain.id))
        .orderBy(desc(clientAuditSnapshots.createdAt))
        .limit(24);

      const latest = snapshots[0] ?? null;
      const remediationItems = latest
        ? await db
            .select()
            .from(clientRemediationItems)
            .where(
              and(
                eq(clientRemediationItems.clientDomainId, domain.id),
                eq(clientRemediationItems.snapshotId, latest.id),
              ),
            )
        : [];

      return {
        domain: toPublicDomainView(domain),
        latestSnapshot: latest
          ? {
              ...toTrendPoint(latest),
              summary: latest.summaryJson as PortalSnapshotSummary,
            }
          : null,
        trend: [...snapshots].reverse().map(toTrendPoint),
        remediationItems,
      };
    }),

  downloadReport: authedQuery
    .input(
      z.object({
        clientDomainId: z.number().int().positive(),
        snapshotId: z.number().int().positive().optional(),
      }),
    )
    .query(async ({ input, ctx }) => {
      const db = getDb();
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(eq(clientDomains.id, input.clientDomainId))
        .limit(1);
      if (!domain) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Client domain not found." });
      }
      assertTenantAccess(domain, ctx.user);

      const rows = input.snapshotId
        ? await db
            .select()
            .from(clientAuditSnapshots)
            .where(
              and(
                eq(clientAuditSnapshots.id, input.snapshotId),
                eq(clientAuditSnapshots.clientDomainId, domain.id),
              ),
            )
            .limit(1)
        : await db
            .select()
            .from(clientAuditSnapshots)
            .where(eq(clientAuditSnapshots.clientDomainId, domain.id))
            .orderBy(desc(clientAuditSnapshots.createdAt))
            .limit(1);

      const snap = rows[0];
      if (!snap) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No saved audit snapshot found." });
      }
      return {
        snapshotId: snap.id,
        domain: domain.domain,
        reportHtml: snap.reportHtml,
        perSiteSql: snap.perSiteSql,
      };
    }),

  updateRemediationStatus: authedQuery
    .input(
      z.object({
        itemId: z.number().int().positive(),
        status: z.enum(["open", "in_progress", "verified", "wont_fix"]),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const [item] = await db
        .select()
        .from(clientRemediationItems)
        .where(eq(clientRemediationItems.id, input.itemId))
        .limit(1);
      if (!item) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Remediation item not found." });
      }
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(eq(clientDomains.id, item.clientDomainId))
        .limit(1);
      if (!domain) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Client domain not found." });
      }
      assertTenantAccess(domain, ctx.user);

      await db
        .update(clientRemediationItems)
        .set({ status: input.status, updatedBy: ctx.user.id })
        .where(eq(clientRemediationItems.id, item.id));

      return { itemId: item.id, status: input.status };
    }),

  requestRescan: authedQuery
    .input(
      z.object({
        clientDomainId: z.number().int().positive(),
        geoPromptRuns: geoPromptRunsSchema.optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(eq(clientDomains.id, input.clientDomainId))
        .limit(1);
      if (!domain) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Client domain not found." });
      }
      assertTenantAccess(domain, ctx.user);

      const slot = defaultLiveAuditGuard.acquire(extractClientKey(ctx.req));
      if (!slot.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: slot.reason || "Too many live re-scan requests. Please wait a moment.",
        });
      }

      try {
        const geoPromptRuns =
          input.geoPromptRuns ?? (await loadPromptRunsForDomain(domain.domain));
        const pkg = await runLiveEnrichmentForUrl(domain.domain, geoPromptRuns);
        const payload = buildSnapshotPersistencePayload(pkg);
        const [saved] = await db
          .insert(clientAuditSnapshots)
          .values({
            clientDomainId: domain.id,
            userId: domain.userId,
            targetUrl: payload.targetUrl,
            overallScore: payload.overallScore,
            grade: payload.grade,
            parityScore: payload.parityScore,
            mobileScore: payload.mobileScore,
            seoScore: payload.seoScore,
            aeoScore: payload.aeoScore,
            geoScore: payload.geoScore,
            aioScore: payload.aioScore,
            passCount: payload.passCount,
            warnCount: payload.warnCount,
            failCount: payload.failCount,
            missingCount: payload.missingCount,
            graphSha256: payload.graphSha256,
            reportHtml: payload.reportHtml,
            perSiteSql: payload.perSiteSql,
            summaryJson: payload.summaryJson,
          })
          .$returningId();

        if (payload.remediationDrafts.length > 0) {
          await db.insert(clientRemediationItems).values(
            payload.remediationDrafts.map((item) => ({
              clientDomainId: domain.id,
              snapshotId: saved.id,
              ...item,
            })),
          );
        }

        return {
          snapshotId: saved.id,
          overallScore: payload.overallScore,
          grade: payload.grade,
          remediationCount: payload.remediationDrafts.length,
        };
      } finally {
        slot.release();
      }
    }),

  getSharedPortal: publicQuery
    .input(z.object({ token: z.string().min(16).max(256) }))
    .query(async ({ input }) => {
      const tokenHash = hashShareToken(input.token);
      const db = getDb();
      const [domain] = await db
        .select()
        .from(clientDomains)
        .where(and(eq(clientDomains.shareTokenHash, tokenHash), eq(clientDomains.shareEnabled, true)))
        .limit(1);

      if (!domain || !timingSafeTokenMatch(domain.shareTokenHash, input.token)) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Shared client portal link is invalid or has been revoked.",
        });
      }

      const snapshots = await db
        .select()
        .from(clientAuditSnapshots)
        .where(eq(clientAuditSnapshots.clientDomainId, domain.id))
        .orderBy(desc(clientAuditSnapshots.createdAt))
        .limit(24);

      const latest = snapshots[0] ?? null;
      const remediationItems = latest
        ? await db
            .select()
            .from(clientRemediationItems)
            .where(
              and(
                eq(clientRemediationItems.clientDomainId, domain.id),
                eq(clientRemediationItems.snapshotId, latest.id),
              ),
            )
        : [];

      return {
        domain: {
          domain: domain.domain,
          displayName: domain.displayName,
          brandAccent: domain.brandAccent,
        },
        latestSnapshot: latest
          ? {
              ...toTrendPoint(latest),
              summary: latest.summaryJson as PortalSnapshotSummary,
              reportHtml: latest.reportHtml,
              perSiteSql: latest.perSiteSql,
            }
          : null,
        trend: [...snapshots].reverse().map(toTrendPoint),
        remediationItems: remediationItems.map((r) => ({
          id: r.id,
          checkpointId: r.checkpointId,
          layerId: r.layerId,
          engine: r.engine,
          priority: r.priority,
          status: r.status,
          title: r.title,
          remediation: r.remediation,
          artifactTarget: r.artifactTarget,
        })),
      };
    }),
});
