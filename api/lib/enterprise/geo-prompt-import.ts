import { z } from "zod";
import { normalizeGeoPromptKey } from "./geo-benchmark";
import type {
  CitationProvenance,
  GeoPromptRunInput,
  LlmEngineId,
  PromptStage,
  SentimentLabel,
} from "./types";

export const GEO_PROMPT_IMPORT_MAX_RUNS = 500;
export const GEO_PROMPT_IMPORT_MAX_CHARS = 5_000_000;
const GEO_PROMPT_MAX_LENGTH = 500;
const GEO_PROMPT_EXCERPT_MAX_LENGTH = 2000;
const GEO_PROMPT_COMPETITOR_CITATIONS_MAX = 100;

const GEO_PROMPT_STAGES = ["awareness", "consideration", "decision"] as const satisfies readonly PromptStage[];
const GEO_PROMPT_ENGINES = [
  "chatgpt",
  "google_aio",
  "google_ai_mode",
  "perplexity",
  "claude",
  "copilot",
] as const satisfies readonly LlmEngineId[];
const GEO_PROMPT_PROVENANCES = ["owned", "earned_third_party", "competitor"] as const satisfies readonly CitationProvenance[];
const GEO_PROMPT_SENTIMENTS = ["favorable", "neutral", "unfavorable"] as const satisfies readonly SentimentLabel[];

export const geoPromptRunSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1)
    .max(GEO_PROMPT_MAX_LENGTH)
    .transform((value) => value.replace(/\s+/g, " ")),
  stage: z.enum(GEO_PROMPT_STAGES),
  engine: z.enum(GEO_PROMPT_ENGINES),
  citedBrand: z.boolean(),
  competitorCitations: z
    .number()
    .int()
    .min(0)
    .max(GEO_PROMPT_COMPETITOR_CITATIONS_MAX)
    .default(0),
  provenance: z.enum(GEO_PROMPT_PROVENANCES),
  sentiment: z.enum(GEO_PROMPT_SENTIMENTS),
  responseExcerpt: z.string().max(GEO_PROMPT_EXCERPT_MAX_LENGTH).optional(),
});

export const geoPromptRunsSchema = z
  .array(geoPromptRunSchema)
  .min(1)
  .max(GEO_PROMPT_IMPORT_MAX_RUNS);

export type GeoPromptImportFormat = "auto" | "csv" | "json";

export interface GeoPromptImportResult {
  format: "csv" | "json";
  runs: GeoPromptRunInput[];
  uniquePromptCount: number;
  enginesCovered: LlmEngineId[];
}

type ImportField =
  | "prompt"
  | "stage"
  | "engine"
  | "citedBrand"
  | "competitorCitations"
  | "provenance"
  | "sentiment"
  | "responseExcerpt";

const FIELD_BY_NORMALIZED_NAME: Record<string, ImportField> = {
  prompt: "prompt",
  stage: "stage",
  engine: "engine",
  citedbrand: "citedBrand",
  competitorcitations: "competitorCitations",
  provenance: "provenance",
  sentiment: "sentiment",
  responseexcerpt: "responseExcerpt",
};

const REQUIRED_FIELDS: readonly ImportField[] = [
  "prompt",
  "stage",
  "engine",
  "citedBrand",
  "provenance",
  "sentiment",
];

function describeIssues(issues: string[]): string {
  const shown = issues.slice(0, 20);
  const more =
    issues.length > shown.length
      ? `\n... and ${issues.length - shown.length} more issue(s).`
      : "";
  return `Buyer-prompt import failed:\n- ${shown.join("\n- ")}${more}`;
}

export class GeoPromptImportError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(describeIssues(issues));
    this.name = "GeoPromptImportError";
    this.issues = issues;
  }
}

function normalizeFieldName(name: string): string {
  return name.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function normalizeEnumValue(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/_+/g, "_");
}

function validateEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  field: string,
  label: string,
  issues: string[],
): T | null {
  const token = typeof raw === "string" ? normalizeEnumValue(raw) : "";
  if ((allowed as readonly string[]).includes(token)) return token as T;
  const got = typeof raw === "string" && raw.trim() ? ` (got "${raw.trim()}")` : "";
  issues.push(`${label}: ${field} must be one of ${allowed.join(", ")}${got}.`);
  return null;
}

function parseCitedBrand(raw: unknown, label: string, issues: string[]): boolean | null {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number" && (raw === 1 || raw === 0)) return raw === 1;
  if (typeof raw === "string") {
    const token = raw.trim().toLowerCase();
    if (["true", "yes", "y", "1"].includes(token)) return true;
    if (["false", "no", "n", "0"].includes(token)) return false;
  }
  issues.push(`${label}: citedBrand must be true/false, yes/no, or 1/0.`);
  return null;
}

function parseCompetitorCitations(raw: unknown, label: string, issues: string[]): number | null {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    return 0;
  }
  let value: number;
  if (typeof raw === "number") {
    value = raw;
  } else if (typeof raw === "string" && /^\d+$/.test(raw.trim())) {
    value = Number(raw.trim());
  } else {
    issues.push(
      `${label}: competitorCitations must be a whole number from 0 to ${GEO_PROMPT_COMPETITOR_CITATIONS_MAX}.`,
    );
    return null;
  }
  if (!Number.isInteger(value) || value < 0 || value > GEO_PROMPT_COMPETITOR_CITATIONS_MAX) {
    issues.push(
      `${label}: competitorCitations must be a whole number from 0 to ${GEO_PROMPT_COMPETITOR_CITATIONS_MAX}.`,
    );
    return null;
  }
  return value;
}

function parsePrompt(raw: unknown, label: string, issues: string[]): string | null {
  if (typeof raw !== "string") {
    issues.push(`${label}: prompt is required.`);
    return null;
  }
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (!normalized) {
    issues.push(`${label}: prompt is required.`);
    return null;
  }
  if (normalized.length > GEO_PROMPT_MAX_LENGTH) {
    issues.push(`${label}: prompt must be at most ${GEO_PROMPT_MAX_LENGTH} characters.`);
    return null;
  }
  return normalized;
}

function buildRun(
  record: Partial<Record<ImportField, unknown>>,
  label: string,
  issues: string[],
): GeoPromptRunInput | null {
  const startIssueCount = issues.length;
  const prompt = parsePrompt(record.prompt, label, issues);
  const stage = validateEnum(record.stage, GEO_PROMPT_STAGES, "stage", label, issues);
  const engine = validateEnum(record.engine, GEO_PROMPT_ENGINES, "engine", label, issues);
  const citedBrand = parseCitedBrand(record.citedBrand, label, issues);
  const competitorCitations = parseCompetitorCitations(
    record.competitorCitations,
    label,
    issues,
  );
  const provenance = validateEnum(
    record.provenance,
    GEO_PROMPT_PROVENANCES,
    "provenance",
    label,
    issues,
  );
  const sentiment = validateEnum(
    record.sentiment,
    GEO_PROMPT_SENTIMENTS,
    "sentiment",
    label,
    issues,
  );

  let responseExcerpt: string | undefined;
  if (record.responseExcerpt !== undefined && record.responseExcerpt !== null) {
    if (typeof record.responseExcerpt !== "string") {
      issues.push(`${label}: responseExcerpt must be text.`);
    } else {
      const normalized = record.responseExcerpt.replace(/\r\n?/g, "\n").trim();
      if (normalized.length > GEO_PROMPT_EXCERPT_MAX_LENGTH) {
        issues.push(
          `${label}: responseExcerpt must be at most ${GEO_PROMPT_EXCERPT_MAX_LENGTH} characters.`,
        );
      } else if (normalized) {
        responseExcerpt = normalized;
      }
    }
  }

  if (
    issues.length > startIssueCount ||
    prompt === null ||
    stage === null ||
    engine === null ||
    citedBrand === null ||
    competitorCitations === null ||
    provenance === null ||
    sentiment === null
  ) {
    return null;
  }

  return {
    prompt,
    stage,
    engine,
    citedBrand,
    competitorCitations,
    provenance,
    sentiment,
    ...(responseExcerpt !== undefined ? { responseExcerpt } : {}),
  };
}

interface CsvRow {
  line: number;
  cells: string[];
}

function parseCsvRows(input: string): CsvRow[] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteClosed = false;
  let line = 1;
  let rowStartLine = 1;
  let quoteStartLine = 1;
  let index = 0;

  const pushRow = () => {
    cells.push(field);
    field = "";
    if (!(cells.length === 1 && cells[0].trim() === "")) {
      rows.push({ line: rowStartLine, cells });
    }
    cells = [];
  };

  while (index < text.length) {
    const ch = text[index];

    if (inQuotes) {
      if (ch === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        quoteClosed = true;
        index += 1;
        continue;
      }
      if (ch === "\r") {
        field += "\n";
        if (text[index + 1] === "\n") index += 2;
        else index += 1;
        line += 1;
        continue;
      }
      if (ch === "\n") {
        field += "\n";
        index += 1;
        line += 1;
        continue;
      }
      field += ch;
      index += 1;
      continue;
    }

    if (quoteClosed) {
      if (ch === ",") {
        cells.push(field);
        field = "";
        quoteClosed = false;
        index += 1;
        continue;
      }
      if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[index + 1] === "\n") index += 2;
        else index += 1;
        quoteClosed = false;
        pushRow();
        line += 1;
        rowStartLine = line;
        continue;
      }
      throw new GeoPromptImportError([
        `CSV quoted field ending on line ${line} has unexpected characters after the closing quote.`,
      ]);
    }

    if (ch === '"' && field === "") {
      inQuotes = true;
      quoteStartLine = line;
      index += 1;
      continue;
    }
    if (ch === ",") {
      cells.push(field);
      field = "";
      index += 1;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[index + 1] === "\n") index += 2;
      else index += 1;
      pushRow();
      line += 1;
      rowStartLine = line;
      continue;
    }
    field += ch;
    index += 1;
  }

  if (inQuotes) {
    throw new GeoPromptImportError([
      `CSV quoted field starting on line ${quoteStartLine} is not closed.`,
    ]);
  }
  if (field.length > 0 || cells.length > 0) {
    pushRow();
  }
  return rows;
}

function parseCsvImport(text: string): { runs: GeoPromptRunInput[]; issues: string[] } {
  const rows = parseCsvRows(text);
  const issues: string[] = [];
  if (rows.length === 0) {
    return { runs: [], issues: ["Import contains no prompt runs."] };
  }

  const headerRow = rows[0];
  const headers = headerRow.cells.map(normalizeFieldName);
  const columnForField = new Map<ImportField, number>();

  headers.forEach((normalizedHeader, index) => {
    const field = FIELD_BY_NORMALIZED_NAME[normalizedHeader];
    if (!field) return;
    if (columnForField.has(field)) {
      issues.push(`header: duplicate column for ${field}.`);
      return;
    }
    columnForField.set(field, index);
  });

  for (const field of REQUIRED_FIELDS) {
    if (!columnForField.has(field)) {
      issues.push(`header: missing required column "${field}".`);
    }
  }

  if (rows.length === 1) {
    issues.push("Import contains no prompt runs.");
  }
  if (rows.length - 1 > GEO_PROMPT_IMPORT_MAX_RUNS) {
    issues.push(
      `Import contains ${rows.length - 1} runs; the maximum is ${GEO_PROMPT_IMPORT_MAX_RUNS}.`,
    );
  }
  if (issues.length > 0) {
    return { runs: [], issues };
  }

  const runs: GeoPromptRunInput[] = [];
  for (const row of rows.slice(1)) {
    const label = `row ${row.line}`;
    const cells = [...row.cells];
    while (cells.length > headers.length && cells[cells.length - 1].trim() === "") {
      cells.pop();
    }
    if (cells.length > headers.length) {
      issues.push(
        `${label}: has ${cells.length} columns; expected ${headers.length}. Quote fields that contain commas.`,
      );
      continue;
    }
    const record: Partial<Record<ImportField, unknown>> = {};
    for (const [field, columnIndex] of columnForField.entries()) {
      record[field] = cells[columnIndex] ?? "";
    }
    const run = buildRun(record, label, issues);
    if (run) runs.push(run);
  }

  return { runs, issues };
}

function parseJsonImport(text: string): { runs: GeoPromptRunInput[]; issues: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { runs: [], issues: [`Invalid JSON: ${reason}`] };
  }

  let items: unknown[];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { runs?: unknown }).runs)
  ) {
    items = (parsed as { runs: unknown[] }).runs;
  } else {
    return {
      runs: [],
      issues: ['JSON import must be an array of prompt runs or an object with a "runs" array.'],
    };
  }

  if (items.length === 0) {
    return { runs: [], issues: ["Import contains no prompt runs."] };
  }
  if (items.length > GEO_PROMPT_IMPORT_MAX_RUNS) {
    return {
      runs: [],
      issues: [
        `Import contains ${items.length} runs; the maximum is ${GEO_PROMPT_IMPORT_MAX_RUNS}.`,
      ],
    };
  }

  const runs: GeoPromptRunInput[] = [];
  const issues: string[] = [];

  items.forEach((item, index) => {
    const label = `item ${index + 1}`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      issues.push(`${label}: must be an object.`);
      return;
    }
    const record: Partial<Record<ImportField, unknown>> = {};
    for (const [key, value] of Object.entries(item as Record<string, unknown>)) {
      const field = FIELD_BY_NORMALIZED_NAME[normalizeFieldName(key)];
      if (!field) continue;
      if (Object.prototype.hasOwnProperty.call(record, field)) {
        issues.push(`${label}: duplicate field "${field}".`);
        continue;
      }
      record[field] = value;
    }
    const run = buildRun(record, label, issues);
    if (run) runs.push(run);
  });

  return { runs, issues };
}

function resolveFormat(text: string, format: GeoPromptImportFormat): "csv" | "json" {
  if (format === "csv" || format === "json") return format;
  const cleaned = text.replace(/^\uFEFF/, "").trimStart();
  return cleaned.startsWith("[") || cleaned.startsWith("{") ? "json" : "csv";
}

export function parseGeoPromptImportText(
  text: string,
  format: GeoPromptImportFormat = "auto",
): GeoPromptImportResult {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new GeoPromptImportError(["Import is empty."]);
  }
  if (text.length > GEO_PROMPT_IMPORT_MAX_CHARS) {
    throw new GeoPromptImportError([
      `Import is too large (${text.length} characters); the maximum is ${GEO_PROMPT_IMPORT_MAX_CHARS}.`,
    ]);
  }

  const resolvedFormat = resolveFormat(text, format);
  const parsed = resolvedFormat === "json" ? parseJsonImport(text) : parseCsvImport(text);
  if (parsed.issues.length > 0) {
    throw new GeoPromptImportError(parsed.issues);
  }
  if (parsed.runs.length === 0) {
    throw new GeoPromptImportError(["Import contains no prompt runs."]);
  }

  const uniquePrompts = new Set<string>();
  const engines: LlmEngineId[] = [];
  for (const run of parsed.runs) {
    uniquePrompts.add(normalizeGeoPromptKey(run.prompt));
    if (!engines.includes(run.engine)) engines.push(run.engine);
  }

  return {
    format: resolvedFormat,
    runs: parsed.runs,
    uniquePromptCount: uniquePrompts.size,
    enginesCovered: engines,
  };
}
