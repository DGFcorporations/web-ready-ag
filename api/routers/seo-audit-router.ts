import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicQuery } from "../middleware";
import { validatePublicAuditUrl, MAX_HTML_BYTES, MAX_ROBOTS_BYTES } from "../lib/url-guard";
import { defaultLiveAuditGuard, extractClientKey } from "../lib/rate-limit";
import {
  AuditError,
  CLASSIC_AUDIT_CHECK_COUNT,
  auditHtmlOffline,
  runSeoAudit,
} from "../lib/seo-audit";
import { CATEGORIES, GRADE_THRESHOLDS } from "../lib/seo-audit/grades";
import { DIMENSION_ENGINES, DIMENSION_LAYERS } from "../lib/seo-audit/dimensions";
import { compareReports } from "../lib/seo-audit/compare";
import type { AuditReport } from "../lib/seo-audit/types";

const MAX_URL_LENGTH = 2048;

const categoryIdSchema = z.enum([
  "onpage",
  "links",
  "usability",
  "performance",
  "social",
  "security",
  "ai",
]);

const reportShape = z.object({
  id: z.string().min(1).max(200),
  version: z.literal(1),
  url: z.string().min(1).max(MAX_URL_LENGTH),
  finalUrl: z.string().min(1).max(MAX_URL_LENGTH),
  domain: z.string().min(1).max(255),
  createdAt: z.string().min(1).max(64),
  durationMs: z.number().min(0),
  score: z.number().min(0).max(100),
  grade: z.string().min(1).max(4),
  categories: z
    .array(
      z.object({
        id: categoryIdSchema,
        name: z.string().max(128),
        score: z.number().min(0).max(100),
        grade: z.string().max(4),
        counts: z.object({
          pass: z.number().int().min(0),
          warn: z.number().int().min(0),
          fail: z.number().int().min(0),
          info: z.number().int().min(0),
        }),
      }),
    )
    .max(10),
  checks: z
    .array(
      z.object({
        id: z.string().max(128),
        category: categoryIdSchema,
        title: z.string().max(256),
        status: z.enum(["pass", "warn", "fail", "info"]),
        weight: z.number().min(0),
        priority: z.enum(["high", "medium", "low"]),
        summary: z.string().max(2048),
        recommendation: z.string().max(2048).optional(),
      }),
    )
    .max(200),
  overview: z.object({
    title: z.string().max(512),
    description: z.string().max(2048),
    statusCode: z.number(),
    responseTimeMs: z.number(),
    loadTimeMs: z.number(),
    pageSizeBytes: z.number(),
    htmlBytes: z.number(),
    requests: z.number(),
    wordCount: z.number(),
    truncated: z.boolean().optional(),
    technologies: z.array(z.unknown()).max(200),
    topKeywords: z.array(z.unknown()).max(200),
  }),
  source: z.enum(["web", "embed", "api", "cli", "monitor", "mcp"]),
});

/**
 * Prevents anonymous public callers from burning server PAGESPEED_API_KEY quota (C2).
 * Only authenticated admin callers may trigger server-funded PageSpeed Insights API runs.
 */
export function resolvePageSpeedAccess(params: {
  requested?: boolean;
  apiKey?: string;
  isAdmin: boolean;
}): { enabled: boolean; apiKey?: string } {
  if (!params.isAdmin || !params.apiKey) {
    return { enabled: false, apiKey: undefined };
  }
  return {
    enabled: params.requested ?? true,
    apiKey: params.apiKey,
  };
}

const auditReportInput = z.custom<AuditReport>(
  (value) => reportShape.safeParse(value).success,
  { message: "Invalid audit report." },
);

function toTrpcError(err: unknown): TRPCError {
  if (err instanceof TRPCError) return err;
  if (err instanceof AuditError) {
    const code =
      err.code === "timeout"
        ? "TIMEOUT"
        : err.code === "invalid_url" ||
            err.code === "protocol" ||
            err.code === "private_host" ||
            err.code === "blocked" ||
            err.code === "http_error" ||
            err.code === "not_html" ||
            err.code === "too_large" ||
            err.code === "redirects"
          ? "BAD_REQUEST"
          : "BAD_GATEWAY";

    return new TRPCError({ code, message: err.message });
  }
  // Genericize unexpected internal errors so library parser/runtime internals are never reflected to callers.
  if (err instanceof Error) {
    console.error("[seo-audit-router] unexpected audit error:", err.message);
  }
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Classic audit failed.",
  });
}

export const seoAuditRouter = createRouter({
  getSpec: publicQuery.query(() => {
    return {
      name: "Classic SEO Audit",
      checkCount: CLASSIC_AUDIT_CHECK_COUNT,
      weightsTotal: CATEGORIES.reduce((total, category) => total + category.weight, 0),
      categories: CATEGORIES,
      layers: DIMENSION_LAYERS,
      engines: DIMENSION_ENGINES,
      scoreFormula:
        "Overall score is the average of three equally weighted scores: the category-weighted 74-check score, the average of the 7 layer scores and the average of the 4 engine scores (SEO, AEO, GEO, AIO).",
      gradeThresholds: GRADE_THRESHOLDS,
    };
  }),

  runLive: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        pagespeed: z.boolean().optional(),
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
          message: slot.reason || "Too many live audit requests.",
        });
      }
      try {
        const apiKey = process.env.PAGESPEED_API_KEY?.trim() || undefined;
        const pagespeed = resolvePageSpeedAccess({
          requested: input.pagespeed,
          apiKey,
          isAdmin: ctx.user?.role === "admin",
        });

        // Pass the trimmed user input so runSeoAudit can tell a bare domain from an
        // explicit https:// URL and still try plain HTTP when HTTPS fails.
        return await runSeoAudit(input.url.trim(), {
          pagespeed,
          source: "api",
        });
      } catch (err) {
        throw toTrpcError(err);
      } finally {
        slot.release();
      }
    }),

  auditHtml: publicQuery
    .input(
      z.object({
        url: z.string().min(1).max(MAX_URL_LENGTH),
        html: z.string().max(MAX_HTML_BYTES),
        headers: z
          .record(z.string().max(128), z.string().max(8192))
          .refine((h) => Object.keys(h).length <= 100, {
            message: "Headers map exceeds 100 entries.",
          })
          .optional(),
        statusCode: z.number().int().min(100).max(599).optional(),
        ttfbMs: z.number().min(0).max(60_000).optional(),
        robotsTxt: z.string().max(MAX_ROBOTS_BYTES).optional(),
        hasLlmsTxt: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      try {
        return auditHtmlOffline(input);
      } catch (err) {
        throw toTrpcError(err);
      }
    }),

  compare: publicQuery
    .input(
      z.object({
        first: auditReportInput,
        second: auditReportInput,
        inTimeOrder: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      return compareReports(input.first, input.second, { inTimeOrder: input.inTimeOrder });
    }),
});
