import { sha256Hex } from "./deterministic-ml";
import type { UnifiedCheckpointGraphReport, UnifiedCheckpointRow, UnifiedCheckpointStatus } from "./unified-checkpoint-graph";

export const REQUIRED_FINDINGS_SCHEMA_VERSION = "wra-required-findings/v1";
export const AGENT_EXECUTION_CONTRACT_VERSION = "wra-agent-execution-contract/v1";

export const REQUIRED_FINDINGS_COLUMNS = [
  "step",
  "id",
  "suite",
  "layer",
  "engine",
  "status",
  "measured value",
  "evidence",
  "reason",
  "remediation",
] as const;

export const DETERMINISTIC_EXECUTION_FLOW = [
  "01_validate_canonical_input",
  "02_evaluate_classic_74_in_CHECK_DIMENSIONS_key_order",
  "03_evaluate_titan_33_in_TITAN_CANONICAL_CHECKS_order",
  "04_evaluate_enterprise_parity_53_in_parity_suite_order",
  "05_evaluate_mobile_12_in_mobile_inspection_order",
  "06_evaluate_ai_benchmark_28_in_declared_order",
  "07_evaluate_layer_integrity_7_from_base_evidence_rollups",
  "08_evaluate_geo_prompt_25_from_supplied_measurements_without_fabrication",
  "09_sort_rows_with_deterministic_kahn_topological_order",
  "10_assign_step_order_sequentially_from_1",
  "11_emit_required_findings_without_wall_clock_or_random_fields",
] as const;

export type RequiredFindingStatus =
  | "PASS"
  | "WARN"
  | "FAIL"
  | "INFO"
  | "MISSING_ON_SITE"
  | "UNMEASURED"
  | "NOT_APPLICABLE";

export interface RequiredFindingRow {
  step: number;
  id: string;
  suite: string;
  layer: number;
  layer_name: string;
  engine: string;
  engines: string[];
  status: RequiredFindingStatus;
  checkpoint_status: UnifiedCheckpointStatus;
  measured_value: string;
  evidence: string;
  reason: string;
  remediation: string;
  deterministic_goal: string;
  artifact_target: string;
  depends_on: string[];
}

export interface RequiredFindingsReport {
  schema_version: typeof REQUIRED_FINDINGS_SCHEMA_VERSION;
  execution_contract: {
    version: typeof AGENT_EXECUTION_CONTRACT_VERSION;
    deterministic_flow: readonly string[];
    ordering_rule: string;
    total_required_checkpoints: number;
    ordered_checkpoint_ids: string[];
  };
  target_url: string;
  overall_score: number;
  score_display: string;
  grade: string;
  graph_sha256: string;
  integration_hooks: {
    google_search_console: Record<string, unknown> | null;
    bing_webmaster_tools: Record<string, unknown> | null;
    public_search_engine_rating_links: string[];
  };
  findings: RequiredFindingRow[];
}

const UNMEASURED_RE =
  /not measured|unmeasured|not fetched|not performed|requires live|requires full classic audit pass|not supplied|mobile ua html not fetched/i;
const PRODUCT_CAPABILITY_RE = /product-capability row|excluded from client score/i;
const POSITIVE_NO_BLOCK_RE = /no (?:gptbot|claudebot|perplexitybot|oai-searchbot|google-extended) block/i;
const MISSING_RE =
  /(?:^|[\s;,.=])(missing|absent|not present|not found|none found|no json-ld|no @graph|no sitemap directive|no xml sitemap|0 h1\(s\)|0 json-ld block\(s\)|0 question heading\(s\)|0 html table\(s\)|no structured data(?: table)?|no structured html data table|no semantic <table[^>]*>|has no [a-z0-9 -]+|there is no [a-z0-9 -]+|couldn(?:'|’)t find(?: an?)? [a-z0-9 -]+|http 404|returned http 404|\/llms\.txt missing|\/llms-full\.txt missing)(?:$|[\s;,.>:()/])/i;

function normalizeStatus(row: UnifiedCheckpointRow): RequiredFindingStatus {
  const measured = row.measured_value || "";
  if (UNMEASURED_RE.test(measured)) return "UNMEASURED";
  if (row.status === "not_applicable") {
    if (PRODUCT_CAPABILITY_RE.test(measured)) return "NOT_APPLICABLE";
    return "NOT_APPLICABLE";
  }
  const negativeMissingEvidence = measured
    .replace(/\b0\s+missing\b/gi, " ")
    .replace(/\bmissing\s*=\s*false\b/gi, " ")
    .replace(/\bno\s+missing\b/gi, " ");
  if ((row.status === "fail" || row.status === "warn") && !POSITIVE_NO_BLOCK_RE.test(measured) && MISSING_RE.test(negativeMissingEvidence)) {
    return "MISSING_ON_SITE";
  }
  return row.status.toUpperCase() as RequiredFindingStatus;
}

function reasonFor(row: UnifiedCheckpointRow, status: RequiredFindingStatus): string {
  const measured = row.measured_value || "no measured value recorded";
  const goal = row.deterministic_goal;
  if (status === "MISSING_ON_SITE") {
    return `Required target-site element or capability is NON_EXISTENT: ${measured.replace(/[.\s]+$/, "")}.`;
  }
  if (status === "UNMEASURED") {
    return `Cannot evaluate deterministically from the supplied evidence: ${measured}.`;
  }
  if (status === "NOT_APPLICABLE") {
    return `Not applicable to this target-site score for the labeled reason: ${measured.replace(/[.\s]+$/, "")}.`;
  }
  if (status === "PASS") {
    return `Checkpoint satisfied: measured "${measured}" against deterministic goal "${goal}".`;
  }
  if (status === "WARN") {
    return `Checkpoint partially satisfied: measured "${measured}" against deterministic goal "${goal}".`;
  }
  if (status === "INFO") {
    return `Informational checkpoint excluded from scoring: ${measured}.`;
  }
  return `Checkpoint failed: measured "${measured}" against deterministic goal "${goal}".`;
}

function rowToFinding(row: UnifiedCheckpointRow): RequiredFindingRow {
  const status = normalizeStatus(row);
  const measured = row.measured_value || "no measured value recorded";
  return {
    step: row.step_order,
    id: row.checkpoint_id,
    suite: row.suite,
    layer: row.layer_id,
    layer_name: row.layer_name,
    engine: row.primary_engine,
    engines: [...row.engines],
    status,
    checkpoint_status: row.status,
    measured_value: measured,
    evidence: `${measured} [artifact target: ${row.artifact_target}]`,
    reason: reasonFor(row, status),
    remediation: row.remediation,
    deterministic_goal: row.deterministic_goal,
    artifact_target: row.artifact_target,
    depends_on: [...row.depends_on],
  };
}

export function buildRequiredFindings(graph: UnifiedCheckpointGraphReport): RequiredFindingsReport {
  const rows = [...graph.rows].sort((a, b) => a.step_order - b.step_order);
  return {
    schema_version: REQUIRED_FINDINGS_SCHEMA_VERSION,
    execution_contract: {
      version: AGENT_EXECUTION_CONTRACT_VERSION,
      deterministic_flow: DETERMINISTIC_EXECUTION_FLOW,
      ordering_rule:
        "Kahn topological order; ready nodes sorted by layer_id ascending, priority high-before-medium-before-low, then checkpoint_id lexicographic; step_order is contiguous from 1.",
      total_required_checkpoints: rows.length,
      ordered_checkpoint_ids: rows.map((r) => r.checkpoint_id),
    },
    target_url: graph.url,
    overall_score: graph.overallScore,
    score_display: `${graph.overallScore}/100 (${graph.grade})`,
    grade: graph.grade,
    graph_sha256: graph.graphFingerprintSha256,
    integration_hooks: {
      google_search_console: null,
      bing_webmaster_tools: null,
      public_search_engine_rating_links: [],
    },
    findings: rows.map(rowToFinding),
  };
}

export function serializeRequiredFindingsJson(report: RequiredFindingsReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function mdCell(v: unknown): string {
  return String(v ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .trim();
}

export function serializeRequiredFindingsMarkdown(report: RequiredFindingsReport): string {
  const lines: string[] = [
    "# WebReady-AG Required Findings — Deterministic Agent Execution Contract",
    "",
    `- Schema: \`${report.schema_version}\``,
    `- Execution contract: \`${report.execution_contract.version}\``,
    `- Target: ${report.target_url}`,
    `- Score: **${report.score_display}**`,
    `- Required checkpoints: ${report.execution_contract.total_required_checkpoints}`,
    `- Graph SHA-256: \`${report.graph_sha256}\``,
    `- Ordering rule: ${report.execution_contract.ordering_rule}`,
    "",
    "## Deterministic Flow",
    "",
    ...report.execution_contract.deterministic_flow.map((s) => `1. ${s}`),
    "",
    "## Future Search-Engine Integration Hooks",
    "",
    "- Google Search Console: `null` (schema reserved; no API call made)",
    "- Bing Webmaster Tools: `null` (schema reserved; no API call made)",
    "- Public search-engine rating links: `[]` (schema reserved; no external call made)",
    "",
    "## Required Findings Table",
    "",
    `| ${REQUIRED_FINDINGS_COLUMNS.join(" | ")} |`,
    `| ${REQUIRED_FINDINGS_COLUMNS.map(() => "---").join(" | ")} |`,
    ...report.findings.map(
      (f) =>
        `| ${[
          f.step,
          f.id,
          f.suite,
          f.layer,
          f.engine,
          f.status,
          f.measured_value,
          f.evidence,
          f.reason,
          f.remediation,
        ]
          .map(mdCell)
          .join(" | ")} |`,
    ),
    "",
  ];
  return lines.join("\n");
}

export function requiredFindingsSha256(report: RequiredFindingsReport): string {
  return sha256Hex(serializeRequiredFindingsJson(report));
}
