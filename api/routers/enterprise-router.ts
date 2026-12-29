import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, publicQuery, adminQuery } from "../middleware";
import { getDb } from "../queries/connection";
import { loadPromptRunsForDomain, normalizePromptRunDomain } from "../queries/prompt-runs";
import {
  aiReferralEvents,
  botAccessProbes,
  crawlTelemetryRuns,
  entityCorroborations,
  gscExportRows,
  llmPromptRuns,
  schemaVerificationJobs,
} from "@db/schema";
import {
  GA4_AI_REFERRAL_DOMAINS,
  GSC_BIGQUERY_EXPORT_TABLES,
  SEARCH_RETRIEVAL_BOTS,
  TRAINING_CRAWLER_BOTS,
  analyzeCrawlLogs,
  analyzeBigQueryWarehouse,
  buildRequiredFindings,
  buildUnifiedCheckpointGraph,
  classifyAiReferralSource,
  corroborateCrossSourceEntities,
  enrichSiteForAgents,
  evaluateEnterprise4Layers,
  evaluateGeoPromptBenchmark,
  extractCleanMarkdown,
  GeoPromptImportError,
  GEO_PROMPT_IMPORT_MAX_CHARS,
  geoPromptRunSchema,
  geoPromptRunsSchema,
  parseGeoPromptImportText,
  runEnterpriseParitySuite,
  serializeCheckpointsCsv,
  serializeCheckpointsMarkdown,
  serializeRequiredFindingsJson,
  serializeRequiredFindingsMarkdown,
  toPublicMlDecisionRecord,
  type ExternalEntitySourceType,
  type GeoPromptImportFormat,
  type GeoPromptImportResult,
  type GeoPromptRunInput,
  type LlmEngineId,
  type PromptStage,
} from "../lib/enterprise";
import {
  MAX_HTML_BYTES,
  MAX_ROBOTS_BYTES,
  probeAndAuditLiveUrl,
  safeFetchText,
  validatePublicAuditUrl,
} from "../lib/url-guard";
import { crawlMultipleSites, crawlSite } from "../lib/site-crawler";
import { auditHtmlOffline } from "../lib/seo-audit";
import { auditHtmlAgainstTitanStandard } from "../lib/titan-engine";
import { defaultLiveAuditGuard, extractClientKey } from "../lib/rate-limit";

const MAX_URL_LENGTH = 2048;

function promptRunInsertRows(domain: string, runs: GeoPromptRunInput[]) {
  const domainKey = normalizePromptRunDomain(domain) || domain.trim();
  return runs.map((r) => ({
    domain: domainKey,
    promptText: r.prompt,
    stage: r.stage,
    engine: r.engine,
    citedBrand: r.citedBrand,
    competitorCitations: r.competitorCitations,
    provenance: r.provenance,
    sentiment: r.sentiment,
    responseExcerpt: r.responseExcerpt ?? null,
  }));
}

function parsePromptImportOrThrow(
  content: string,
  format: GeoPromptImportFormat,
): GeoPromptImportResult {
  try {
    return parseGeoPromptImportText(content, format);
  } catch (err) {
    if (err instanceof GeoPromptImportError) {
      throw new TRPCError({ code: "BAD_REQUEST", message: err.message });
    }
    throw err;
  }
}

const promptImportContentSchema = z.object({
  content: z.string().max(GEO_PROMPT_IMPORT_MAX_CHARS),
  format: z.enum(["auto", "csv", "json"]).default("auto"),
});

const sourceTypeSchema = z.enum([
  "gbp",
  "wikidata",
  "wikipedia",
  "crunchbase",
  "bbb",
  "apple_business_connect",
  "aggregator",
]);

export const enterpriseRouter = createRouter({
  getGovernancePolicy: publicQuery.query(() => {
    return {
      trainingAllowPolicy: "ALLOW_EXPLICIT_ZERO_PENALTY" as const,
      retrievalBots: SEARCH_RETRIEVAL_BOTS.map((b) => ({
        id: b.id,
        category: b.category,
        purpose: b.purpose,
        policy: "ALLOW",
      })),
      trainingBots: TRAINING_CRAWLER_BOTS.map((b) => ({
        id: b.id,
        category: b.category,
        purpose: b.purpose,
        policy: "ALLOW",
      })),
      ga4AiReferralDomains: [...GA4_AI_REFERRAL_DOMAINS],
      gscBigQueryTables: [...GSC_BIGQUERY_EXPORT_TABLES],
      ga4CustomChannelRule: {
        channelName: "AI Search & LLM Referrals",
        condition: `Source matches regex (${GA4_AI_REFERRAL_DOMAINS.map((d) => d.replace(/\./g, "\\.")).join("|")})`,
      },
    };
  }),

  classifyAiReferral: publicQuery
    .input(z.object({ referrer: z.string().max(1000) }))
    .query(({ input }) => {
      const matchedDomain = classifyAiReferralSource(input.referrer);
      return {
        referrer: input.referrer,
        isAiReferral: matchedDomain !== null,
        channel: matchedDomain ? "AI Search & LLM Referrals" : "Other",
        matchedDomain,
      };
    }),

  auditEnterprisePage: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        finalUrl: z.string().max(MAX_URL_LENGTH).optional(),
        html: z.string().max(MAX_HTML_BYTES),
        renderedHtml: z.string().max(MAX_HTML_BYTES).optional(),
        robotsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        sitemapXml: z.string().max(MAX_ROBOTS_BYTES * 2).optional(),
        knownSitemapUrls: z.array(z.string()).max(2000).optional(),
        lcpMs: z.number().min(0).max(60_000).optional(),
        inpMs: z.number().min(0).max(30_000).optional(),
        cls: z.number().min(0).max(10).optional(),
        crawlLogs: z.string().max(MAX_HTML_BYTES).optional(),
        thirdPartyCitations90d: z.number().int().min(0).optional(),
        favorableSentimentPct: z.number().min(0).max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      return evaluateEnterprise4Layers({
        url: input.url,
        finalUrl: input.finalUrl,
        html: input.html,
        renderedHtml: input.renderedHtml,
        robotsTxt: input.robotsTxt,
        sitemapXml: input.sitemapXml,
        knownSitemapUrls: input.knownSitemapUrls,
        lcpMs: input.lcpMs,
        inpMs: input.inpMs,
        cls: input.cls,
        crawlLogs: input.crawlLogs,
        thirdPartyCitations90d: input.thirdPartyCitations90d,
        favorableSentimentPct: input.favorableSentimentPct,
      });
    }),

  probeLiveEnterprise: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        probeBots: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const validation = validatePublicAuditUrl(input.url);
      if (!validation.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason || "Blocked URL.",
        });
      }
      return probeAndAuditLiveUrl(input.url, { probeBots: input.probeBots });
    }),

  analyzeCrawlLogs: publicQuery
    .input(
      z.object({
        rawLogs: z.string().max(MAX_HTML_BYTES),
        knownSitemapUrls: z.array(z.string()).max(5000).optional(),
        citationsCount: z.number().int().min(0).optional(),
      }),
    )
    .mutation(({ input }) => {
      return analyzeCrawlLogs(input.rawLogs, {
        knownSitemapUrls: input.knownSitemapUrls,
        citationsCount: input.citationsCount,
      });
    }),

  evaluateGeoBenchmark: publicQuery
    .input(
      z.object({
        runs: z.array(geoPromptRunSchema).max(2000),
      }),
    )
    .mutation(({ input }) => {
      return evaluateGeoPromptBenchmark(input.runs);
    }),

  corroborateEntity: publicQuery
    .input(
      z.object({
        canonical: z.object({
          name: z.string().min(1).max(255),
          domain: z.string().min(1).max(255),
          phone: z.string().max(64).optional(),
          street: z.string().max(255).optional(),
          city: z.string().max(120).optional(),
          state: z.string().max(60).optional(),
          postalCode: z.string().max(32).optional(),
        }),
        externalSources: z
          .array(
            z.object({
              source: sourceTypeSchema,
              name: z.string().max(255).optional(),
              domain: z.string().max(255).optional(),
              phone: z.string().max(64).optional(),
              street: z.string().max(255).optional(),
              city: z.string().max(120).optional(),
              state: z.string().max(60).optional(),
              postalCode: z.string().max(32).optional(),
            }),
          )
          .max(25),
        thirdPartyCitations90d: z.number().int().min(0).optional(),
        favorableSentimentPct: z.number().min(0).max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      return corroborateCrossSourceEntities(
        input.canonical,
        input.externalSources.map((s) => ({
          ...s,
          source: s.source as ExternalEntitySourceType,
        })),
        input.thirdPartyCitations90d !== undefined ||
          input.favorableSentimentPct !== undefined
          ? {
              thirdPartyCitations90d: input.thirdPartyCitations90d,
              favorableSentimentPct: input.favorableSentimentPct,
            }
          : undefined,
      );
    }),

  ingestCrawlTelemetry: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        logSource: z.enum(["cloudflare", "nginx", "apache", "manual"]).default("cloudflare"),
        rawLogs: z.string().max(MAX_HTML_BYTES),
        knownSitemapUrls: z.array(z.string()).max(5000).optional(),
        citationsCount: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const analysis = analyzeCrawlLogs(input.rawLogs, {
        knownSitemapUrls: input.knownSitemapUrls,
        citationsCount: input.citationsCount,
      });

      await db.insert(crawlTelemetryRuns).values({
        domain: input.domain,
        logSource: input.logSource,
        totalHits: analysis.totalHits,
        retrievalBotHits: analysis.retrievalBotHits,
        trainingBotHits: analysis.trainingBotHits,
        humanHits: analysis.humanOrOtherHits,
        non200Rate: String(analysis.non200BotRate),
        orphanUrlsJson: analysis.logOrphans,
        crawlTrapUrlsJson: analysis.crawlTrapUrls,
        uncrawledUrlsJson: analysis.uncrawledHighValueUrls,
        crawlWastePercent: String(analysis.crawlWastePercent),
        crawlToCitationRatio:
          analysis.crawlToCitationRatio !== null ? String(analysis.crawlToCitationRatio) : null,
        summaryJson: analysis,
      });

      return analysis;
    }),

  ingestAiReferrals: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        events: z
          .array(
            z.object({
              sourceHost: z.string().min(1).max(120),
              landingPath: z.string().min(1).max(500),
              sessionsCount: z.number().int().min(0),
              conversionsCount: z.number().int().min(0).default(0),
              revenueAmount: z.number().min(0).default(0),
              recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            }),
          )
          .min(1)
          .max(500),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.insert(aiReferralEvents).values(
        input.events.map((ev) => ({
          domain: input.domain,
          sourceHost: classifyAiReferralSource(ev.sourceHost) ?? ev.sourceHost,
          landingPath: ev.landingPath,
          sessionsCount: ev.sessionsCount,
          conversionsCount: ev.conversionsCount,
          revenueAmount: ev.revenueAmount.toFixed(2),
          recordedDate: ev.recordedDate,
        })),
      );
      return { inserted: input.events.length };
    }),

  ingestGscExport: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        bigqueryDataset: z.string().max(120).optional(),
        bigqueryTable: z.string().max(120).optional(),
        rows: z
          .array(
            z.object({
              dataDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
              urlPath: z.string().min(1).max(500),
              queryText: z.string().max(500).optional(),
              clicks: z.number().int().min(0),
              impressions: z.number().int().min(0),
              ctr: z.number().min(0).max(1),
              avgPosition: z.number().min(0),
            }),
          )
          .min(1)
          .max(1000),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.insert(gscExportRows).values(
        input.rows.map((r) => ({
          domain: input.domain,
          dataDate: r.dataDate,
          urlPath: r.urlPath,
          queryText: r.queryText ?? null,
          clicks: r.clicks,
          impressions: r.impressions,
          ctr: r.ctr.toFixed(4),
          avgPosition: r.avgPosition.toFixed(2),
          bigqueryDataset: input.bigqueryDataset ?? null,
          bigqueryTable: input.bigqueryTable ?? null,
        })),
      );
      return { inserted: input.rows.length };
    }),

  recordPromptBatch: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        runs: geoPromptRunsSchema,
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.insert(llmPromptRuns).values(promptRunInsertRows(input.domain, input.runs));
      return evaluateGeoPromptBenchmark(input.runs);
    }),

  previewPromptBatch: adminQuery
    .input(promptImportContentSchema)
    .mutation(({ input }) => {
      const imported = parsePromptImportOrThrow(input.content, input.format);
      return {
        format: imported.format,
        benchmark: evaluateGeoPromptBenchmark(imported.runs),
      };
    }),

  importPromptBatch: adminQuery
    .input(promptImportContentSchema.extend({ domain: z.string().min(1).max(255) }))
    .mutation(async ({ input }) => {
      const imported = parsePromptImportOrThrow(input.content, input.format);
      const db = getDb();
      await db.insert(llmPromptRuns).values(promptRunInsertRows(input.domain, imported.runs));
      return {
        inserted: imported.runs.length,
        benchmark: evaluateGeoPromptBenchmark(imported.runs),
      };
    }),

  listTelemetrySummary: adminQuery
    .input(z.object({ domain: z.string().max(255).optional() }).optional())
    .query(async ({ input }) => {
      const db = getDb();
      const domainFilter = input?.domain;

      const [latestCrawl, referrals, gscRows, promptRows, corroborations, botProbes, jobs] =
        await Promise.all([
          db.query.crawlTelemetryRuns.findMany({
            where: domainFilter ? eq(crawlTelemetryRuns.domain, domainFilter) : undefined,
            orderBy: [desc(crawlTelemetryRuns.createdAt)],
            limit: 10,
          }),
          db.query.aiReferralEvents.findMany({
            where: domainFilter ? eq(aiReferralEvents.domain, domainFilter) : undefined,
            orderBy: [desc(aiReferralEvents.createdAt)],
            limit: 50,
          }),
          db.query.gscExportRows.findMany({
            where: domainFilter ? eq(gscExportRows.domain, domainFilter) : undefined,
            orderBy: [desc(gscExportRows.createdAt)],
            limit: 50,
          }),
          db.query.llmPromptRuns.findMany({
            where: domainFilter ? eq(llmPromptRuns.domain, domainFilter) : undefined,
            orderBy: [desc(llmPromptRuns.measuredAt)],
            limit: 200,
          }),
          db.query.entityCorroborations.findMany({
            where: domainFilter ? eq(entityCorroborations.domain, domainFilter) : undefined,
            orderBy: [desc(entityCorroborations.checkedAt)],
            limit: 20,
          }),
          db.query.botAccessProbes.findMany({
            where: domainFilter ? eq(botAccessProbes.domain, domainFilter) : undefined,
            orderBy: [desc(botAccessProbes.probedAt)],
            limit: 30,
          }),
          db.query.schemaVerificationJobs.findMany({
            where: domainFilter ? eq(schemaVerificationJobs.domain, domainFilter) : undefined,
            orderBy: [desc(schemaVerificationJobs.createdAt)],
            limit: 20,
          }),
        ]);

      const promptBenchmark =
        promptRows.length > 0
          ? evaluateGeoPromptBenchmark(
              promptRows.map((p) => ({
                prompt: p.promptText,
                stage: p.stage as PromptStage,
                engine: p.engine as LlmEngineId,
                citedBrand: p.citedBrand,
                competitorCitations: p.competitorCitations,
                provenance: p.provenance as "owned" | "earned_third_party" | "competitor",
                sentiment: p.sentiment as "favorable" | "neutral" | "unfavorable",
              })),
            )
          : null;

      return {
        hasLiveTelemetry:
          latestCrawl.length > 0 ||
          referrals.length > 0 ||
          gscRows.length > 0 ||
          promptRows.length > 0 ||
          corroborations.length > 0,
        latestCrawl,
        referrals,
        gscRows,
        promptBenchmark,
        corroborations,
        botProbes,
        verificationJobs: jobs,
      };
    }),

  crawlSite: adminQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        maxPages: z.number().int().positive().optional(),
        maxDepth: z.number().int().min(0).optional(),
        concurrency: z.number().int().positive().optional(),
        timeoutBudgetMs: z.number().int().positive().optional(),
        crawlDelayMs: z.number().int().min(0).optional(),
        respectRobotsTxt: z.boolean().optional(),
        maxChildSitemaps: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const validation = validatePublicAuditUrl(input.url);
      if (!validation.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason || "Blocked URL.",
        });
      }
      return crawlSite(input.url, {
        maxPages: input.maxPages,
        maxDepth: input.maxDepth,
        concurrency: input.concurrency,
        timeoutBudgetMs: input.timeoutBudgetMs,
        crawlDelayMs: input.crawlDelayMs,
        respectRobotsTxt: input.respectRobotsTxt,
        maxChildSitemaps: input.maxChildSitemaps,
      });
    }),

  crawlSites: adminQuery
    .input(
      z.object({
        urls: z.array(z.string().min(1).max(MAX_URL_LENGTH)).min(1),
        maxPages: z.number().int().positive().optional(),
        maxDepth: z.number().int().min(0).optional(),
        concurrency: z.number().int().positive().optional(),
        timeoutBudgetMs: z.number().int().positive().optional(),
        crawlDelayMs: z.number().int().min(0).optional(),
        respectRobotsTxt: z.boolean().optional(),
        maxChildSitemaps: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      for (const rawUrl of input.urls) {
        const validation = validatePublicAuditUrl(rawUrl);
        if (!validation.ok) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: validation.reason || `Blocked URL: ${rawUrl}`,
          });
        }
      }
      return crawlMultipleSites(input.urls, {
        maxPages: input.maxPages,
        maxDepth: input.maxDepth,
        concurrency: input.concurrency,
        timeoutBudgetMs: input.timeoutBudgetMs,
        crawlDelayMs: input.crawlDelayMs,
        respectRobotsTxt: input.respectRobotsTxt,
        maxChildSitemaps: input.maxChildSitemaps,
      });
    }),

  runEnterpriseParityAudit: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        html: z.string().max(MAX_HTML_BYTES),
        robotsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        sitemapXml: z.string().max(MAX_ROBOTS_BYTES * 2).optional(),
        llmsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        llmsFullTxt: z.string().max(MAX_HTML_BYTES).optional(),
        llmsChunksJsonl: z.string().max(MAX_HTML_BYTES).optional(),
        // Owner 2A shadow lock: public procedures cannot activate "live" ML mode.
        mlMode: z.enum(["off", "shadow"]).default("shadow"),
      }),
    )
    .mutation(({ input }) => {
      const report = runEnterpriseParitySuite(input);
      return {
        ...report,
        mlDecision: toPublicMlDecisionRecord(report.mlDecision),
      };
    }),

  analyzeBigQueryWarehouse: publicQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        gscRows: z
          .array(
            z.object({
              dataDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
              url: z.string().min(1).max(MAX_URL_LENGTH),
              query: z.string().min(1).max(500),
              clicks: z.number().int().min(0),
              impressions: z.number().int().min(0),
              avgPosition: z.number().min(1).max(500),
              device: z.string().max(32).optional(),
              searchAppearance: z.string().max(120).optional(),
              country: z.string().max(12).optional(),
            }),
          )
          .max(5000)
          .optional(),
        cruxMetrics: z
          .object({
            lcpP75Ms: z.number().min(0).max(60_000),
            inpP75Ms: z.number().min(0).max(30_000),
            clsP75: z.number().min(0).max(10),
            ttfbP75Ms: z.number().min(0).max(60_000).optional(),
            formFactor: z.enum(["phone", "desktop", "tablet"]).optional(),
          })
          .optional(),
        aiReferrals: z
          .array(
            z.object({
              sourceHost: z.string().min(1).max(120),
              landingPath: z.string().min(1).max(500),
              sessions: z.number().int().min(0),
              conversions: z.number().int().min(0),
              revenue: z.number().min(0).optional(),
            }),
          )
          .max(1000)
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      return analyzeBigQueryWarehouse(input);
    }),

  enrichSiteForAgents: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        html: z.string().max(MAX_HTML_BYTES),
        robotsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        sitemapXml: z.string().max(MAX_ROBOTS_BYTES * 2).optional(),
        llmsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        llmsFullTxt: z.string().max(MAX_HTML_BYTES).optional(),
        headers: z.record(z.string().max(128), z.string().max(4096)).optional(),
        ttfbMs: z.number().min(0).max(60_000).optional(),
        mobileHtml: z.string().max(MAX_HTML_BYTES).optional(),
        mobileTtfbMs: z.number().min(0).max(60_000).optional(),
        geoPromptRuns: geoPromptRunsSchema.optional(),
        brandNameOverride: z.string().max(255).optional(),
        targetLocalContextTokens: z
          .union([z.literal(4096), z.literal(8192), z.literal(32768)])
          .optional(),
        // Owner 2A shadow lock: public procedures cannot activate "live" ML mode.
        mlMode: z.enum(["off", "shadow"]).default("shadow"),
      }),
    )
    .mutation(async ({ input }) => {
      const geoPromptRuns =
        input.geoPromptRuns ?? (await loadPromptRunsForDomain(input.url));
      const classicReport = auditHtmlOffline({
        url: input.url,
        html: input.html,
        headers: input.headers,
        robotsTxt: input.robotsTxt,
        hasLlmsTxt: Boolean(input.llmsTxt),
        ttfbMs: input.ttfbMs,
      });
      const firstPass = enrichSiteForAgents({
        ...input,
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
      const bundle = enrichSiteForAgents({
        ...input,
        geoPromptRuns,
        classicReport,
        classicReportAfter,
      });
      return {
        ...bundle,
        parityBefore: {
          ...bundle.parityBefore,
          mlDecision: toPublicMlDecisionRecord(bundle.parityBefore.mlDecision),
        },
        parityAfterPreview: {
          ...bundle.parityAfterPreview,
          mlDecision: toPublicMlDecisionRecord(bundle.parityAfterPreview.mlDecision),
        },
      };
    }),

  enrichLiveUrlForAgents: adminQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        geoPromptRuns: geoPromptRunsSchema.optional(),
        brandNameOverride: z.string().max(255).optional(),
        targetLocalContextTokens: z
          .union([z.literal(4096), z.literal(8192), z.literal(32768)])
          .optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const validation = validatePublicAuditUrl(input.url);
      if (!validation.ok || !validation.origin || !validation.url) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason || "Blocked URL.",
        });
      }
      const slot = defaultLiveAuditGuard.acquire(extractClientKey(ctx.req));
      if (!slot.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: slot.reason || "Too many live enrichment requests.",
        });
      }
      try {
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

      const finalUrl = pageRes.finalUrl || validation.url.toString();
      const robotsTxt = robotsRes.ok ? robotsRes.text : undefined;
      const geoPromptRuns =
        input.geoPromptRuns ?? (await loadPromptRunsForDomain(validation.url.hostname));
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
        brandNameOverride: input.brandNameOverride,
        targetLocalContextTokens: input.targetLocalContextTokens,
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
      } finally {
        slot.release();
      }
    }),

  extractMarkdown: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        html: z.string().max(MAX_HTML_BYTES),
        archetype: z.string().max(64).optional(),
        brandName: z.string().max(255).optional(),
        maxChunkTokens: z.number().int().min(128).max(1024).optional(),
      }),
    )
    .mutation(({ input }) => {
      const validation = validatePublicAuditUrl(input.url);
      if (!validation.ok || !validation.url) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason || "Blocked URL.",
        });
      }
      return extractCleanMarkdown({
        url: validation.url.toString(),
        html: input.html,
        archetype: input.archetype,
        brandName: input.brandName,
        maxChunkTokens: input.maxChunkTokens,
      });
    }),

  extractLiveMarkdown: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        maxChunkTokens: z.number().int().min(128).max(1024).optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const validation = validatePublicAuditUrl(input.url);
      if (!validation.ok || !validation.url) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason || "Blocked URL.",
        });
      }
      const slot = defaultLiveAuditGuard.acquire(extractClientKey(ctx.req));
      if (!slot.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: slot.reason || "Too many live markdown extraction requests.",
        });
      }
      try {
        const pageRes = await safeFetchText(validation.url.toString(), { maxBytes: MAX_HTML_BYTES });
        if (!pageRes.ok) {
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: `Failed to fetch target URL (HTTP ${pageRes.status ?? 0}).`,
          });
        }
        return extractCleanMarkdown({
          url: pageRes.finalUrl || validation.url.toString(),
          html: pageRes.text,
          maxChunkTokens: input.maxChunkTokens,
        });
      } finally {
        slot.release();
      }
    }),

  runUnifiedCheckpointGraph: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        html: z.string().max(MAX_HTML_BYTES),
        headers: z.record(z.string().max(128), z.string().max(4096)).optional(),
        robotsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        sitemapXml: z.string().max(MAX_ROBOTS_BYTES * 2).optional(),
        hasLlmsTxt: z.boolean().optional(),
        hasLlmsFullTxt: z.boolean().optional(),
        ttfbMs: z.number().min(0).max(60_000).optional(),
        mobileHtml: z.string().max(MAX_HTML_BYTES).optional(),
        mobileTtfbMs: z.number().min(0).max(60_000).optional(),
        geoPromptRuns: geoPromptRunsSchema.optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const validation = validatePublicAuditUrl(input.url);
      if (!validation.ok || !validation.url) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason || "Blocked URL.",
        });
      }
      const canonical = validation.url.toString();
      const geoPromptRuns =
        input.geoPromptRuns ?? (await loadPromptRunsForDomain(validation.url.hostname));
      const classicReport = auditHtmlOffline({
        url: canonical,
        html: input.html,
        headers: input.headers,
        robotsTxt: input.robotsTxt,
        hasLlmsTxt: input.hasLlmsTxt,
        ttfbMs: input.ttfbMs,
      });
      const titanReport = auditHtmlAgainstTitanStandard({
        url: canonical,
        html: input.html,
        robotsTxt: input.robotsTxt,
        sitemapXml: input.sitemapXml,
        hasLlmsTxt: input.hasLlmsTxt,
        hasLlmsFullTxt: input.hasLlmsFullTxt,
        ttfbMs: input.ttfbMs,
        pageHeaders: input.headers,
      });
      const report = buildUnifiedCheckpointGraph({
        url: canonical,
        html: input.html,
        classicReport,
        titanLayers: titanReport.layers,
        robotsTxt: input.robotsTxt,
        sitemapXml: input.sitemapXml,
        hasLlmsTxt: input.hasLlmsTxt,
        hasLlmsFullTxt: input.hasLlmsFullTxt,
        headers: input.headers,
        ttfbMs: input.ttfbMs,
        mobileHtml: input.mobileHtml,
        mobileTtfbMs: input.mobileTtfbMs,
        geoPromptRuns,
      });
      const requiredFindings = buildRequiredFindings(report);
      return {
        report,
        csv: serializeCheckpointsCsv(report),
        markdownRunbook: serializeCheckpointsMarkdown(report),
        requiredFindingsJson: serializeRequiredFindingsJson(requiredFindings),
        requiredFindingsMd: serializeRequiredFindingsMarkdown(requiredFindings),
      };
    }),

  recordEntityCorroboration: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        sourceType: sourceTypeSchema,
        expectedJson: z.record(z.string(), z.unknown()).optional(),
        observedJson: z.record(z.string(), z.unknown()).optional(),
        conflictCount: z.number().int().min(0),
        conflictsJson: z.array(z.unknown()).max(100).optional(),
        thirdPartyCitations90d: z.number().int().min(0).default(0),
        favorableSentimentPct: z.number().min(0).max(100).default(0),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.insert(entityCorroborations).values({
        domain: input.domain,
        sourceType: input.sourceType,
        expectedJson: input.expectedJson ?? null,
        observedJson: input.observedJson ?? null,
        conflictCount: input.conflictCount,
        conflictsJson: input.conflictsJson ?? [],
        thirdPartyCitations90d: input.thirdPartyCitations90d,
        favorableSentimentPct: input.favorableSentimentPct.toFixed(2),
      });
      return { recorded: true };
    }),

  recordBotProbes: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        targetUrl: z.string().min(1).max(500),
        probes: z
          .array(
            z.object({
              bot: z.string().min(1).max(64),
              category: z.enum(["search_retrieval", "model_training", "other"]),
              status: z.number().int().nullable(),
              wafBlocked: z.boolean(),
              challengeDetected: z.boolean(),
              robotsAllowed: z.boolean().default(true),
              ok: z.boolean(),
            }),
          )
          .min(1)
          .max(50),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.insert(botAccessProbes).values(
        input.probes.map((p) => ({
          domain: input.domain,
          targetUrl: input.targetUrl,
          botName: p.bot,
          botCategory: p.category,
          httpStatus: p.status,
          wafBlocked: p.wafBlocked,
          challengeDetected: p.challengeDetected,
          robotsAllowed: p.robotsAllowed,
        })),
      );
      return { inserted: input.probes.length };
    }),

  enqueueSchemaVerificationJob: adminQuery
    .input(
      z.object({
        domain: z.string().min(1).max(255),
        targetUrl: z.string().min(1).max(500),
        triggerSource: z.enum(["manual", "sentinel", "ci", "cli"]).default("manual"),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.insert(schemaVerificationJobs).values({
        domain: input.domain,
        targetUrl: input.targetUrl,
        status: "pending",
        triggerSource: input.triggerSource,
      });
      return { queued: true };
    }),
});
