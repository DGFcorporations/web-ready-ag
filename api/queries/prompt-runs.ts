import { desc, eq } from "drizzle-orm";
import { llmPromptRuns } from "@db/schema";
import { getDb, resolveDatabaseUrl } from "./connection";
import {
  GEO_PROMPT_IMPORT_MAX_RUNS,
  geoPromptRunSchema,
} from "../lib/enterprise/geo-prompt-import";
import type { GeoPromptRunInput } from "../lib/enterprise/types";

export function normalizePromptRunDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return "";
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withScheme).hostname.replace(/^www\./, "").replace(/\.$/, "");
  } catch {
    return trimmed.replace(/^www\./, "").replace(/\/.*$/, "");
  }
}

function toGeoPromptRunInput(row: typeof llmPromptRuns.$inferSelect): GeoPromptRunInput | null {
  const parsed = geoPromptRunSchema.safeParse({
    prompt: row.promptText,
    stage: row.stage,
    engine: row.engine,
    citedBrand: row.citedBrand,
    competitorCitations: row.competitorCitations,
    provenance: row.provenance,
    sentiment: row.sentiment,
    ...(row.responseExcerpt ? { responseExcerpt: row.responseExcerpt } : {}),
  });
  return parsed.success ? parsed.data : null;
}

export async function loadPromptRunsForDomain(
  domain: string,
): Promise<GeoPromptRunInput[] | undefined> {
  const key = normalizePromptRunDomain(domain);
  if (!key || !resolveDatabaseUrl()) return undefined;
  try {
    const rows = await getDb()
      .select()
      .from(llmPromptRuns)
      .where(eq(llmPromptRuns.domain, key))
      .orderBy(desc(llmPromptRuns.measuredAt))
      .limit(GEO_PROMPT_IMPORT_MAX_RUNS);
    const runs = rows
      .map(toGeoPromptRunInput)
      .filter((run): run is GeoPromptRunInput => run !== null);
    return runs.length > 0 ? runs : undefined;
  } catch {
    return undefined;
  }
}
