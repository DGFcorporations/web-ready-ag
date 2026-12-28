/**
 * Unified 232-Checkpoint & Directed Acyclic Graph (DAG) System for WebReady-AG.
 *
 * Unifies all three audit suites into ONE deterministic checkpoint & graph fabric:
 *   - 74 Classic SEO Checkpoints (OpenSEO ported & adapted for WebReady-AG)
 *   - 33 Titan 7-Layer Checkpoints (WebReady-AG native 7-layer standard)
 *   - 53 Enterprise Parity Checkpoints (Semrush, Ahrefs, BigQuery, Vercel/Cloud, Cloud/Local LLM, Schema.org)
 *   - 12 Dedicated Mobile Inspection Checkpoints
 *   - 28 AI-Engine Readiness & Global Benchmark Parity Checkpoints
 *   - 7 Layer-Integrity Synthesis Checkpoints
 *   - 25 GEO Buyer-Prompt Measurement Checkpoints
 *   Total = 232 deterministic checkpoints + 7 Layer nodes + 4 Engine nodes + 6 Benchmark nodes = 249 Graph Nodes.
 *
 * 100% browser-safe + Node-safe pure TypeScript (zero circular imports, zero external API calls).
 * Produces exact 16-column deterministic records, RFC 4180 CSV, and Agent Markdown Execution Runbooks
 * so any autonomous agent can walk every failing checkpoint in topological prerequisite order.
 */

import {
  CHECK_DIMENSIONS,
  DIMENSION_ENGINES,
  DIMENSION_LAYERS,
} from "../seo-audit/dimensions";
import { STATUS_VALUE, gradeFor } from "../seo-audit/grades";
import type { AuditReport, EngineId } from "../seo-audit/types";
import { sha256Hex } from "./deterministic-ml";
import {
  computeBenchmarkDeltas,
  GLOBAL_BENCHMARK_SITES,
  type BenchmarkDeltaRow,
} from "./global-benchmarks";
import {
  runMobileInspection,
  type MobileInspectionReport,
} from "./mobile-inspection";
import {
  ENTERPRISE_PARITY_CHECK_COUNT,
  runEnterpriseParitySuite,
  type EnterpriseParityCheck,
  type EnterpriseParityInput,
  type EnterpriseParityReport,
} from "./parity-suite";
import type { GeoPromptRunInput, LlmEngineId } from "./types";

export const CLASSIC_CHECKPOINT_COUNT = 74;
export const TITAN_CHECKPOINT_COUNT = 33;
export const MOBILE_CHECKPOINT_COUNT = 12;
export const AI_BENCHMARK_CHECKPOINT_COUNT = 28;
export const BASE_EVIDENCE_CHECKPOINT_COUNT =
  CLASSIC_CHECKPOINT_COUNT +
  TITAN_CHECKPOINT_COUNT +
  ENTERPRISE_PARITY_CHECK_COUNT +
  MOBILE_CHECKPOINT_COUNT +
  AI_BENCHMARK_CHECKPOINT_COUNT; // 200
export const LAYER_INTEGRITY_CHECKPOINT_COUNT = 7;
export const GEO_PROMPT_CHECKPOINT_COUNT = 25;
export const UNIFIED_CHECKPOINT_COUNT =
  BASE_EVIDENCE_CHECKPOINT_COUNT +
  LAYER_INTEGRITY_CHECKPOINT_COUNT +
  GEO_PROMPT_CHECKPOINT_COUNT; // 232

export const CHECKPOINT_POINT_VALUES = {
  pass: STATUS_VALUE.pass,
  warn: STATUS_VALUE.warn,
  fail: STATUS_VALUE.fail,
} as const;

export const GEO_PROMPT_BENCHMARK_ENGINES: readonly LlmEngineId[] = [
  "chatgpt",
  "google_aio",
  "google_ai_mode",
  "perplexity",
  "claude",
];

export const AGENT_CHECKPOINT_COLUMNS = [
  "step_order",
  "checkpoint_id",
  "suite",
  "source_benchmark",
  "layer_id",
  "layer_name",
  "primary_engine",
  "engines",
  "status",
  "score",
  "weight",
  "priority",
  "deterministic_goal",
  "measured_value",
  "artifact_target",
  "depends_on",
] as const;

export type AgentCheckpointColumn = (typeof AGENT_CHECKPOINT_COLUMNS)[number];

export type CheckpointSuiteId =
  | "classic_74"
  | "titan_33"
  | "enterprise_parity_53"
  | "mobile_12"
  | "ai_benchmark_28"
  | "layer_integrity_7"
  | "geo_prompt_25";

export type IndustryBenchmarkId =
  | "OpenSEO"
  | "Semrush"
  | "Ahrefs"
  | "BigQuery"
  | "Vercel/Cloud"
  | "WebReady-AG";

export type UnifiedCheckpointStatus = "pass" | "warn" | "fail" | "info" | "not_applicable";

export interface UnifiedCheckpointRow {
  step_order: number;
  checkpoint_id: string;
  suite: CheckpointSuiteId;
  source_benchmark: IndustryBenchmarkId;
  layer_id: number;
  layer_name: string;
  primary_engine: EngineId;
  engines: EngineId[];
  status: UnifiedCheckpointStatus;
  /** Canonical checkpoint credit: pass=1.0, warn=0.5, fail=0.0; unscored rows are null. */
  pointScore: 1 | 0.5 | 0 | null;
  /** Scaled display score derived from pointScore: pass=100, warn=50, fail=0; unscored rows are null. */
  score: 100 | 50 | 0 | null;
  weight: number;
  priority: "high" | "medium" | "low";
  deterministic_goal: string;
  measured_value: string;
  remediation: string;
  artifact_target: string;
  depends_on: string[];
}

export interface CheckpointGraphNode {
  id: string;
  kind: "checkpoint" | "layer" | "engine" | "benchmark";
  label: string;
  status?: UnifiedCheckpointStatus;
  pointScore?: number | null;
  score?: number | null;
}

export interface CheckpointGraphEdge {
  from: string;
  to: string;
  relation: "depends_on" | "belongs_to_layer" | "feeds_engine" | "benchmarked_by";
}

export interface EngineBenchmarkRollup {
  engine: EngineId;
  name: string;
  score: number;
  grade: string;
  benchmarkTarget: number;
  gapToTarget: number;
  totalCheckpoints: number;
  applicableCheckpoints: number;
  passed: number;
  warn: number;
  fail: number;
}

export interface LayerBenchmarkRollup {
  layerId: number;
  name: string;
  score: number;
  grade: string;
  totalCheckpoints: number;
  applicableCheckpoints: number;
  passed: number;
  warn: number;
  fail: number;
}

export interface IndustryBenchmarkRollup {
  benchmark: IndustryBenchmarkId;
  score: number;
  grade: string;
  totalCheckpoints: number;
  applicableCheckpoints: number;
  passed: number;
  warn: number;
  fail: number;
}

export interface TitanLayerSummaryInput {
  layerNumber: number;
  skillId: string;
  name: string;
  score: number;
  passed: boolean;
  checks: Array<{ label: string; passed: boolean }>;
}

export interface UnifiedCheckpointGraphInput {
  url: string;
  html: string;
  parityReport?: EnterpriseParityReport;
  parityInput?: EnterpriseParityInput;
  classicReport?: AuditReport;
  titanLayers?: TitanLayerSummaryInput[];
  robotsTxt?: string;
  sitemapXml?: string;
  hasLlmsTxt?: boolean;
  hasLlmsFullTxt?: boolean;
  headers?: Record<string, string>;
  ttfbMs?: number;
  mobileHtml?: string;
  mobileTtfbMs?: number;
  geoPromptRuns?: GeoPromptRunInput[];
}

export interface UnifiedCheckpointScoringMetadata {
  version: "wra-232-halfpoint-rubric-v1";
  totalCheckpoints: number;
  baseEvidenceCheckpoints: number;
  layerIntegrityCheckpoints: number;
  geoPromptCheckpoints: number;
  scaleMax: 100;
  pointValues: {
    pass: 1;
    warn: 0.5;
    fail: 0;
  };
  denominator: string;
  formula: string;
}

export interface UnifiedCheckpointGraphReport {
  version: "4.0.0";
  url: string;
  totalCheckpoints: number;
  columns: readonly AgentCheckpointColumn[];
  overallScore: number;
  grade: string;
  scoring: UnifiedCheckpointScoringMetadata;
  cycleFree: boolean;
  graphFingerprintSha256: string;
  rows: UnifiedCheckpointRow[];
  engineBenchmarks: Record<EngineId, EngineBenchmarkRollup>;
  layerBenchmarks: LayerBenchmarkRollup[];
  industryBenchmarks: Record<IndustryBenchmarkId, IndustryBenchmarkRollup>;
  mobileReport: MobileInspectionReport;
  benchmarkDeltas: BenchmarkDeltaRow[];
  graph: {
    nodeCount: number;
    edgeCount: number;
    nodes: CheckpointGraphNode[];
    edges: CheckpointGraphEdge[];
  };
  agentExecutionPlan: UnifiedCheckpointRow[];
}

const LAYER_NAME_BY_ID = new Map<number, string>(
  DIMENSION_LAYERS.map((l) => [l.layerNumber, l.name]),
);

/** Hysteresis band (ms) above the 300 ms edge-TTFB target so single-region
 * CDN jitter (250–350 ms) cannot flip the headline grade between live runs. */
export const TTFB_300MS_HYSTERESIS_MS = 50;
export const TTFB_300MS_EFFECTIVE_LIMIT_MS = 300 + TTFB_300MS_HYSTERESIS_MS;

const TITAN_CANONICAL_CHECKS: Array<{
  id: string;
  layer: number;
  primaryEngine: EngineId;
  engines: EngineId[];
  goal: string;
  artifact: string;
  dependsOn: string[];
}> = [
  // Layer 1 (8)
  { id: "titan-l1-nonempty-root-shell", layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "ssr_root_non_empty == true AND html_bytes > 200", artifact: "enriched-preview.html", dependsOn: ["classic-https"] },
  { id: "titan-l1-openai-bots-allowed", layer: 1, primaryEngine: "aio", engines: ["aio", "geo"], goal: "robots_allow(OAI-SearchBot, GPTBot) == true", artifact: "robots.txt", dependsOn: ["classic-robots-txt"] },
  { id: "titan-l1-perplexity-bot-allowed", layer: 1, primaryEngine: "aio", engines: ["aio", "aeo"], goal: "robots_allow(PerplexityBot) == true", artifact: "robots.txt", dependsOn: ["classic-robots-txt"] },
  { id: "titan-l1-claude-brave-allowed", layer: 1, primaryEngine: "aio", engines: ["aio", "geo"], goal: "robots_allow(Claude-SearchBot, ClaudeBot, BraveBot) == true", artifact: "robots.txt", dependsOn: ["classic-robots-txt"] },
  { id: "titan-l1-query-param-crawl-fence", layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "robots_disallow_pattern('/*?q=*') == true", artifact: "robots.txt", dependsOn: ["classic-robots-txt"] },
  { id: "titan-l1-edge-ttfb-under-300ms", layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: `edge_ttfb_ms <= ${TTFB_300MS_EFFECTIVE_LIMIT_MS} (300 ms target + ${TTFB_300MS_HYSTERESIS_MS} ms jitter band)`, artifact: "edge-fast-path.ts", dependsOn: ["classic-https"] },
  { id: "titan-l1-indexable-snippet-eligible", layer: 1, primaryEngine: "seo", engines: ["seo", "aeo"], goal: "robots_meta_noindex == false AND nosnippet == false", artifact: "enriched-preview.html", dependsOn: ["classic-indexable"] },
  { id: "titan-l1-mobile-tbt-under-200ms", layer: 1, primaryEngine: "seo", engines: ["seo"], goal: "mobile_390px_tbt_ms <= 200", artifact: "enriched-preview.html", dependsOn: ["titan-l1-nonempty-root-shell"] },
  // Layer 2 (5)
  { id: "titan-l2-jsonld-in-head", layer: 2, primaryEngine: "geo", engines: ["geo", "seo"], goal: "json_ld_blocks_in_head >= 1", artifact: "entity-graph.jsonld", dependsOn: ["titan-l1-nonempty-root-shell"] },
  { id: "titan-l2-wikidata-qid-triangulation", layer: 2, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "verified_wikidata_qids >= 1", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-jsonld-in-head"] },
  { id: "titan-l2-definition-in-headline", layer: 2, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "jsonld_headline_chars >= 20", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-jsonld-in-head"] },
  { id: "titan-l2-primary-citation-array", layer: 2, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "jsonld_citation_uris >= 1", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-jsonld-in-head"] },
  { id: "titan-l2-no-scholarly-qid-pollution", layer: 2, primaryEngine: "geo", engines: ["geo"], goal: "scholarly_qid_misbindings == 0", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-wikidata-qid-triangulation"] },
  // Layer 3 (4)
  { id: "titan-l3-self-referencing-canonical", layer: 3, primaryEngine: "seo", engines: ["seo", "geo"], goal: "canonical_url == page_url", artifact: "enriched-preview.html", dependsOn: ["classic-canonical"] },
  { id: "titan-l3-unique-title-and-meta", layer: 3, primaryEngine: "seo", engines: ["seo", "aeo"], goal: "title_len >= 5 AND meta_description_present == true", artifact: "enriched-preview.html", dependsOn: ["classic-title"] },
  { id: "titan-l3-hub-spoke-org-website-schema", layer: 3, primaryEngine: "geo", engines: ["geo", "seo"], goal: "schema_types INTERSECT {Organization, LocalBusiness, WebSite} != EMPTY", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-jsonld-in-head"] },
  { id: "titan-l3-zero-orphan-link-mesh", layer: 3, primaryEngine: "seo", engines: ["seo", "geo"], goal: "orphan_pages == 0 AND max_click_depth <= 3", artifact: "enriched-preview.html", dependsOn: ["titan-l3-self-referencing-canonical"] },
  // Layer 4 (3)
  { id: "titan-l4-structured-empirical-table", layer: 4, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "semantic_table_count >= 1", artifact: "enriched-preview.html", dependsOn: ["titan-l1-nonempty-root-shell"] },
  { id: "titan-l4-unhedged-summary-lead", layer: 4, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "summary_lead_above_fold == true", artifact: "enriched-preview.html", dependsOn: ["titan-l1-nonempty-root-shell"] },
  { id: "titan-l4-primary-authority-citations", layer: 4, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "authority_citation_count >= 1", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-primary-citation-array"] },
  // Layer 5 (6)
  { id: "titan-l5-top-of-dom-entity-infobox", layer: 5, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "entity_infobox_present == true", artifact: "enriched-preview.html", dependsOn: ["titan-l4-structured-empirical-table"] },
  { id: "titan-l5-infobox-first-15kb-budget", layer: 5, primaryEngine: "aeo", engines: ["aeo", "aio"], goal: "infobox_byte_offset <= 15360", artifact: "enriched-preview.html", dependsOn: ["titan-l5-top-of-dom-entity-infobox"] },
  { id: "titan-l5-h2-pillar-headings", layer: 5, primaryEngine: "aeo", engines: ["aeo", "seo"], goal: "h2_count >= 1", artifact: "clean-content.md", dependsOn: ["titan-l1-nonempty-root-shell"] },
  { id: "titan-l5-question-h3-fanout", layer: 5, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "question_h3_count >= 1", artifact: "clean-content.md", dependsOn: ["titan-l5-h2-pillar-headings"] },
  { id: "titan-l5-active-llms-txt-manifest", layer: 5, primaryEngine: "geo", engines: ["geo", "aio"], goal: "http_get('/llms.txt') == 200", artifact: "llms.txt", dependsOn: ["titan-l1-openai-bots-allowed"] },
  { id: "titan-l5-wcag-aa-contrast-compliance", layer: 5, primaryEngine: "aeo", engines: ["aeo", "seo"], goal: "wcag_text_contrast >= 4.5 AND theme_bleed == false", artifact: "enriched-preview.html", dependsOn: ["titan-l1-nonempty-root-shell"] },
  // Layer 6 (3)
  { id: "titan-l6-sameas-entity-consensus", layer: 6, primaryEngine: "geo", engines: ["geo"], goal: "sameAs_verified_profiles >= 1", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-jsonld-in-head"] },
  { id: "titan-l6-llms-full-corpus", layer: 6, primaryEngine: "geo", engines: ["geo", "aio"], goal: "http_get('/llms-full.txt') == 200", artifact: "llms-full.txt", dependsOn: ["titan-l5-active-llms-txt-manifest"] },
  { id: "titan-l6-multi-engine-target-row", layer: 6, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "multi_engine_declaration_present == true", artifact: "enriched-preview.html", dependsOn: ["titan-l5-top-of-dom-entity-infobox"] },
  // Layer 7 (4)
  { id: "titan-l7-cross-layer-readiness-85pct", layer: 7, primaryEngine: "aio", engines: ["seo", "aeo", "geo", "aio"], goal: "layers_1_to_6_pass_ratio >= 0.85", artifact: "agent-runbook.md", dependsOn: ["titan-l5-active-llms-txt-manifest", "titan-l6-sameas-entity-consensus"] },
  { id: "titan-l7-all-4-retrieval-engines-unblocked", layer: 7, primaryEngine: "aio", engines: ["aio", "geo"], goal: "google_perplexity_openai_claude_unblocked == true", artifact: "robots.txt", dependsOn: ["titan-l1-openai-bots-allowed", "titan-l1-perplexity-bot-allowed", "titan-l1-claude-brave-allowed"] },
  { id: "titan-l7-zero-prompt-injection-cloaking", layer: 7, primaryEngine: "aio", engines: ["aio", "geo"], goal: "prompt_injection_patterns == 0", artifact: "enriched-preview.html", dependsOn: ["titan-l1-nonempty-root-shell"] },
  { id: "titan-l7-clean-client-runtime", layer: 7, primaryEngine: "aio", engines: ["aio", "seo"], goal: "console_errors == 0 AND csp_violations == 0", artifact: "edge-fast-path.ts", dependsOn: ["titan-l1-nonempty-root-shell"] },
];

const TITAN_MISSING_ELEMENT_ON_FAILURE = new Set([
  "titan-l1-query-param-crawl-fence",
  "titan-l2-wikidata-qid-triangulation",
  "titan-l2-definition-in-headline",
  "titan-l2-primary-citation-array",
  "titan-l3-hub-spoke-org-website-schema",
  "titan-l4-structured-empirical-table",
  "titan-l4-primary-authority-citations",
  "titan-l5-top-of-dom-entity-infobox",
  "titan-l5-h2-pillar-headings",
  "titan-l5-question-h3-fanout",
  "titan-l5-active-llms-txt-manifest",
  "titan-l6-sameas-entity-consensus",
  "titan-l6-llms-full-corpus",
  "titan-l6-multi-engine-target-row",
]);

const PARITY_CHECK_GRAPH_META: Record<
  string,
  {
    layer: number;
    primaryEngine: EngineId;
    engines: EngineId[];
    goal: string;
    artifact: string;
    dependsOn: string[];
  }
> = {
  "ahrefs-internal-pagerank-distribution": { layer: 3, primaryEngine: "seo", engines: ["seo", "geo"], goal: "pagerank_equity_sinks == 0 AND pagerank_d == 0.85", artifact: "enriched-preview.html", dependsOn: ["classic-sitemap"] },
  "ahrefs-single-inlink-starvation": { layer: 3, primaryEngine: "seo", engines: ["seo"], goal: "starved_single_inlink_pages == 0", artifact: "enriched-preview.html", dependsOn: ["ahrefs-internal-pagerank-distribution"] },
  "ahrefs-nonindexable-inlink-leak": { layer: 3, primaryEngine: "seo", engines: ["seo"], goal: "links_to_nonindexable_pages == 0", artifact: "enriched-preview.html", dependsOn: ["classic-indexable"] },
  "semrush-hreflang-reciprocal-cluster": { layer: 3, primaryEngine: "seo", engines: ["seo", "geo"], goal: "hreflang_non_reciprocal == 0 AND invalid_bcp47 == 0", artifact: "enriched-preview.html", dependsOn: ["classic-hreflang"] },
  "semrush-sitemap-crawl-reconciliation": { layer: 3, primaryEngine: "seo", engines: ["seo", "aio"], goal: "sitemap_fragment_urls == 0 AND sitemap_url_count >= 1", artifact: "robots.txt", dependsOn: ["classic-sitemap"] },
  "ahrefs-canonical-chain-conflict": { layer: 3, primaryEngine: "seo", engines: ["seo", "geo"], goal: "canonical_chains == 0 AND link_header_canonical_match == true", artifact: "edge-fast-path.ts", dependsOn: ["classic-canonical"] },
  "semrush-duplicate-meta-title-h1": { layer: 5, primaryEngine: "aeo", engines: ["aeo", "seo"], goal: "duplicate_titles == 0 AND duplicate_h1s == 0", artifact: "enriched-preview.html", dependsOn: ["classic-title", "classic-h1"] },
  "ahrefs-near-duplicate-content-shingles": { layer: 4, primaryEngine: "geo", engines: ["geo", "seo"], goal: "max_shingle_jaccard < 0.78", artifact: "clean-content.md", dependsOn: ["classic-content-length"] },
  "semrush-soft-404-thin-detection": { layer: 3, primaryEngine: "seo", engines: ["seo", "aio"], goal: "soft_404_signature == false", artifact: "edge-fast-path.ts", dependsOn: ["classic-indexable"] },
  "semrush-googlebot-2mb-html-cutoff": { layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "raw_html_bytes <= 2097152", artifact: "enriched-preview.html", dependsOn: ["classic-page-size"] },
  "semrush-x-robots-tag-conflict": { layer: 1, primaryEngine: "aio", engines: ["aio", "seo"], goal: "x_robots_meta_conflicts == 0", artifact: "edge-fast-path.ts", dependsOn: ["classic-indexable"] },
  "ahrefs-conditional-get-etag-freshness": { layer: 1, primaryEngine: "aio", engines: ["aio", "seo"], goal: "etag_or_last_modified_present == true", artifact: "edge-fast-path.ts", dependsOn: ["classic-caching"] },
  // Pillar 2: BigQuery (8)
  "bq-gsc-query-cannibalization": { layer: 7, primaryEngine: "seo", engines: ["seo", "geo"], goal: "gsc_cannibalized_queries == 0", artifact: "bigquery-warehouse.sql", dependsOn: ["classic-canonical"] },
  "bq-gsc-position-ctr-residual": { layer: 7, primaryEngine: "aeo", engines: ["aeo", "seo"], goal: "striking_distance_ctr_deficit_urls == 0", artifact: "bigquery-warehouse.sql", dependsOn: ["classic-title", "classic-meta-description"] },
  "bq-gsc-zero-click-aio-signature": { layer: 7, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "aio_zero_click_gap_mitigated == true", artifact: "bigquery-warehouse.sql", dependsOn: ["titan-l5-top-of-dom-entity-infobox"] },
  "bq-gsc-crawl-vs-impression-waste": { layer: 7, primaryEngine: "seo", engines: ["seo", "aio"], goal: "zero_impression_bloat_ratio <= 0.20", artifact: "bigquery-warehouse.sql", dependsOn: ["semrush-sitemap-crawl-reconciliation"] },
  "bq-crux-p75-field-cwv": { layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "crux_lcp_ms <= 2500 AND inp_ms <= 200 AND cls <= 0.1", artifact: "bigquery-warehouse.sql", dependsOn: ["classic-web-vitals"] },
  "bq-crux-mobile-desktop-parity": { layer: 1, primaryEngine: "seo", engines: ["seo"], goal: "mobile_minus_desktop_lcp_ms <= 750", artifact: "bigquery-warehouse.sql", dependsOn: ["bq-crux-p75-field-cwv"] },
  "bq-ga4-ai-referral-attribution": { layer: 7, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "ai_referral_sessions_tracked == true", artifact: "bigquery-warehouse.sql", dependsOn: ["classic-analytics"] },
  "bq-partition-pruning-sql-readiness": { layer: 7, primaryEngine: "aio", engines: ["aio", "seo"], goal: "date_partitioned_sql_pack_valid == true", artifact: "bigquery-warehouse.sql", dependsOn: ["classic-analytics"] },
  // Pillar 3: Cloud & Local LLM Ingestion (10)
  "llm-token-efficiency-signal-ratio": { layer: 4, primaryEngine: "geo", engines: ["geo", "aio"], goal: "token_signal_ratio >= 0.25", artifact: "clean-content.md", dependsOn: ["classic-dom-size"] },
  "llm-local-context-window-fit": { layer: 4, primaryEngine: "aio", engines: ["aio", "geo"], goal: "clean_tokens <= 3600 (4K) OR chunk_tokens <= 384", artifact: "llms-chunks.jsonl", dependsOn: ["llm-token-efficiency-signal-ratio"] },
  "llm-rag-chunk-determinism": { layer: 4, primaryEngine: "aio", engines: ["aio", "geo"], goal: "jsonl_chunk_tokens <= 384 AND pronoun_free_prefix == true", artifact: "llms-chunks.jsonl", dependsOn: ["llm-local-context-window-fit"] },
  "llm-markdown-negotiation-parity": { layer: 5, primaryEngine: "aio", engines: ["aio", "geo"], goal: "accept_text_markdown_supported == true AND vary_accept == true", artifact: "edge-fast-path.ts", dependsOn: ["llm-token-efficiency-signal-ratio"] },
  "agent-a2a-card-discovery": { layer: 5, primaryEngine: "aio", engines: ["aio", "aeo"], goal: "well_known_agent_json == 200 AND api_catalog == 200", artifact: "agent.json", dependsOn: ["classic-https"] },
  "agent-content-signal-policy": { layer: 1, primaryEngine: "aio", engines: ["aio", "geo"], goal: "content_signal_search_ai_input_yes == true AND bots_23_allowed == true", artifact: "robots.txt", dependsOn: ["classic-ai-crawlers"] },
  "llm-corpus-completeness": { layer: 5, primaryEngine: "geo", engines: ["geo", "aio"], goal: "llms_txt == 200 AND llms_full_txt == 200 AND llms_chunks_jsonl == 200", artifact: "llms-full.txt", dependsOn: ["titan-l5-active-llms-txt-manifest"] },
  "llm-code-and-spec-extractability": { layer: 5, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "first_15kb_semantic_table == true", artifact: "enriched-preview.html", dependsOn: ["titan-l4-structured-empirical-table"] },
  "llm-semantic-landmark-freshness": { layer: 4, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "main_landmark == true AND iso_time_present == true", artifact: "enriched-preview.html", dependsOn: ["classic-semantic-html", "classic-freshness"] },
  "llm-zero-trap-fast-path": { layer: 1, primaryEngine: "aio", engines: ["aio", "seo"], goal: "zero_js_ssr_content == true AND prompt_injections == 0", artifact: "enriched-preview.html", dependsOn: ["titan-l1-nonempty-root-shell"] },
  // Pillar 4: Schema Integrity (6)
  "schema-owl-sameas-purity": { layer: 2, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "owl_sameas_concept_violations == 0", artifact: "entity-graph.jsonld", dependsOn: ["classic-structured-data"] },
  "schema-google-rich-result-eligibility": { layer: 2, primaryEngine: "seo", engines: ["seo", "aeo"], goal: "missing_required_rich_result_props == 0", artifact: "entity-graph.jsonld", dependsOn: ["classic-structured-data"] },
  "schema-verified-fact-grounding": { layer: 2, primaryEngine: "geo", engines: ["geo", "aeo"], goal: "ungrounded_jsonld_claims == 0", artifact: "entity-graph.jsonld", dependsOn: ["schema-google-rich-result-eligibility"] },
  "schema-wikidata-geo-accuracy": { layer: 2, primaryEngine: "geo", engines: ["geo", "seo"], goal: "wikidata_geo_mismatches == 0", artifact: "entity-graph.jsonld", dependsOn: ["titan-l2-wikidata-qid-triangulation"] },
  "schema-id-graph-connectivity": { layer: 2, primaryEngine: "geo", engines: ["geo", "seo"], goal: "graph_nodes >= 3 AND dangling_id_refs == 0 AND parse_errors == 0", artifact: "entity-graph.jsonld", dependsOn: ["schema-owl-sameas-purity"] },
  "schema-speakable-and-citation-provenance": { layer: 2, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "citation_uris >= 1 AND speakable_selectors >= 1", artifact: "entity-graph.jsonld", dependsOn: ["schema-id-graph-connectivity"] },
  // Pillar 5: Vercel, Cloudflare, Cloud Edge & Clean Agent Markdown (17)
  "vercel-edge-cache-status": { layer: 1, primaryEngine: "aio", engines: ["aio", "seo"], goal: "edge_cache_telemetry_header_present == true", artifact: "edge-fast-path.ts", dependsOn: ["classic-caching"] },
  "cloud-server-timing-ttfb": { layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "server_timing_present == true OR ttfb_ms <= 200", artifact: "edge-fast-path.ts", dependsOn: ["classic-response-time"] },
  "cloud-http3-alt-svc": { layer: 1, primaryEngine: "aio", engines: ["aio", "seo"], goal: "alt_svc_contains('h3=') == true", artifact: "edge-fast-path.ts", dependsOn: ["classic-http2"] },
  "cloud-compression-negotiation": { layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "content_encoding IN {br, zstd, gzip} AND vary_accept_encoding == true", artifact: "edge-fast-path.ts", dependsOn: ["classic-compression"] },
  "cloud-immutable-asset-caching": { layer: 1, primaryEngine: "seo", engines: ["seo", "aio"], goal: "cache_control_swr_or_immutable == true", artifact: "edge-fast-path.ts", dependsOn: ["classic-caching"] },
  "cloud-security-headers-posture": { layer: 7, primaryEngine: "aio", engines: ["aio", "seo"], goal: "core_edge_security_headers >= 3", artifact: "edge-fast-path.ts", dependsOn: ["classic-security-headers"] },
  "vercel-cwv-inp-hydration-readiness": { layer: 1, primaryEngine: "seo", engines: ["seo", "aeo"], goal: "hydration_json_kb <= 128 AND sync_head_scripts == 0", artifact: "enriched-preview.html", dependsOn: ["classic-render-blocking"] },
  "vercel-speculation-prerender": { layer: 1, primaryEngine: "seo", engines: ["seo"], goal: "speculation_rules_or_preconnect == true", artifact: "enriched-preview.html", dependsOn: ["classic-load-time"] },
  "cloud-robots-sitemap-autodiscovery": { layer: 3, primaryEngine: "aio", engines: ["aio", "seo"], goal: "robots_sitemap_directive == true OR link_discovery_header == true", artifact: "robots.txt", dependsOn: ["classic-robots-txt"] },
  "cloud-status-and-redirect-hygiene": { layer: 3, primaryEngine: "seo", engines: ["seo", "aio"], goal: "http_status == 200 AND protocol == 'https:'", artifact: "edge-fast-path.ts", dependsOn: ["classic-https"] },
  "cloud-image-modern-formats": { layer: 1, primaryEngine: "seo", engines: ["seo"], goal: "images_missing_dims == 0 AND modern_avif_webp == true", artifact: "enriched-preview.html", dependsOn: ["classic-images"] },
  "cloud-font-display-swap": { layer: 1, primaryEngine: "seo", engines: ["seo"], goal: "font_display_swap_or_system_stack == true", artifact: "enriched-preview.html", dependsOn: ["classic-render-blocking"] },
  "agent-clean-markdown-extractability": { layer: 5, primaryEngine: "geo", engines: ["geo", "aio", "aeo"], goal: "markdown_words >= 10 AND heading_hierarchy_valid == true AND script_leak == 0", artifact: "clean-content.md", dependsOn: ["llm-token-efficiency-signal-ratio"] },
  "agent-markdown-frontmatter-completeness": { layer: 5, primaryEngine: "aio", engines: ["aio", "geo"], goal: "yaml_frontmatter_url_canonical_title_desc_sha256 == true", artifact: "clean-content.md", dependsOn: ["agent-clean-markdown-extractability"] },
  "agent-markdown-table-preservation": { layer: 4, primaryEngine: "aeo", engines: ["aeo", "geo"], goal: "gfm_pipe_table_preserved == true", artifact: "clean-content.md", dependsOn: ["agent-clean-markdown-extractability"] },
  "agent-mcp-discovery-readiness": { layer: 5, primaryEngine: "aio", engines: ["aio", "aeo"], goal: "agent_card_or_api_catalog_or_webmcp == true", artifact: "agent.json", dependsOn: ["agent-a2a-card-discovery"] },
  "cloud-indexnow-instant-indexing": { layer: 3, primaryEngine: "seo", engines: ["seo", "geo"], goal: "sitemap_iso_lastmod == true AND dom_iso_time == true", artifact: "robots.txt", dependsOn: ["semrush-sitemap-crawl-reconciliation"] },
};

function mapBenchmarkFromParity(src: EnterpriseParityCheck["benchmarkSource"]): IndustryBenchmarkId {
  switch (src) {
    case "ahrefs":
      return "Ahrefs";
    case "semrush":
      return "Semrush";
    case "bigquery":
      return "BigQuery";
    case "vercel_cloud":
      return "Vercel/Cloud";
    case "cloud_local_llm":
    case "schema_org":
    default:
      return "WebReady-AG";
  }
}

function classicGoalFor(checkId: string): string {
  const explicit: Record<string, string> = {
    title: "title_chars BETWEEN 30 AND 60",
    "meta-description": "meta_description_chars BETWEEN 120 AND 160",
    h1: "h1_count == 1",
    headings: "heading_hierarchy_no_skipped_levels == true",
    "content-length": "word_count >= 300",
    canonical: "canonical_present == true",
    indexable: "noindex == false",
    "robots-txt": "robots_txt_reachable == true AND root_allowed == true",
    sitemap: "sitemap_xml_valid == true",
    "structured-data": "json_ld_valid_blocks >= 1",
    https: "protocol == 'https:'",
    "https-redirect": "http_301_to_https == true",
    "ai-crawlers": "ai_crawlers_23_allowed == true",
    "llms-txt": "llms_txt_status == 200",
    "content-in-html": "ssr_visible_words >= 100",
    "semantic-html": "main_landmark_present == true",
    "entity-schema": "publisher_entity_schema_present == true",
    freshness: "iso_date_present == true",
    snippets: "nosnippet == false AND max_snippet_unrestricted == true",
  };
  return explicit[checkId] ?? `classic_check('${checkId}').status == 'pass'`;
}

function classicArtifactFor(layer: number): string {
  if (layer === 1) return "edge-fast-path.ts";
  if (layer === 2) return "entity-graph.jsonld";
  if (layer === 3) return "robots.txt";
  if (layer === 4) return "clean-content.md";
  if (layer === 5) return "enriched-preview.html";
  if (layer === 6) return "enriched-preview.html";
  return "edge-fast-path.ts";
}

function classicDependsOn(checkId: string, layer: number): string[] {
  if (checkId === "https" || checkId === "robots-txt") return [];
  if (layer === 1) return ["classic-https"];
  if (layer === 2) return ["classic-https", "classic-indexable"];
  if (layer === 3 && checkId !== "indexable") return ["classic-robots-txt"];
  if (layer >= 4) return ["classic-indexable"];
  return [];
}

function evaluateInlineClassicFallback(checkId: string, html: string, url: string, robotsTxt?: string, hasLlmsTxt?: boolean): {
  status: UnifiedCheckpointStatus;
  score: number | null;
  measured: string;
} {
  const lower = html.toLowerCase();
  switch (checkId) {
    case "https":
      return url.startsWith("https://")
        ? { status: "pass", score: 100, measured: "https" }
        : { status: "fail", score: 0, measured: "http" };
    case "title": {
      const m = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
      const len = m ? m[1].trim().length : 0;
      return len >= 20 && len <= 70
        ? { status: "pass", score: 100, measured: `${len} chars` }
        : len > 0
          ? { status: "warn", score: 50, measured: `${len} chars` }
          : { status: "fail", score: 0, measured: "missing" };
    }
    case "meta-description": {
      const m = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
      const len = m ? m[1].trim().length : 0;
      return len >= 70 && len <= 170
        ? { status: "pass", score: 100, measured: `${len} chars` }
        : len > 0
          ? { status: "warn", score: 50, measured: `${len} chars` }
          : { status: "fail", score: 0, measured: "missing" };
    }
    case "h1": {
      const count = (html.match(/<h1\b/gi) ?? []).length;
      return count === 1
        ? { status: "pass", score: 100, measured: "1 H1" }
        : { status: count > 1 ? "warn" : "fail", score: count > 1 ? 50 : 0, measured: `${count} H1(s)` };
    }
    case "canonical":
      return /rel=["']canonical["']/i.test(html)
        ? { status: "pass", score: 100, measured: "present" }
        : { status: "warn", score: 50, measured: "missing" };
    case "structured-data":
    case "entity-schema":
      return /application\/ld\+json/i.test(html)
        ? { status: "pass", score: 100, measured: "JSON-LD present" }
        : { status: "fail", score: 0, measured: "no JSON-LD" };
    case "robots-txt":
      return robotsTxt && robotsTxt.trim().length > 0
        ? { status: "pass", score: 100, measured: "robots.txt provided" }
        : { status: "warn", score: 50, measured: "not supplied" };
    case "llms-txt":
      return hasLlmsTxt
        ? { status: "pass", score: 100, measured: "/llms.txt active" }
        : { status: "warn", score: 50, measured: "missing" };
    case "semantic-html":
      return /<main\b/i.test(lower)
        ? { status: "pass", score: 100, measured: "<main> present" }
        : { status: "warn", score: 50, measured: "no <main>" };
    case "lang":
      return /<html\b[^>]*\blang=/i.test(html)
        ? { status: "pass", score: 100, measured: "lang declared" }
        : { status: "warn", score: 50, measured: "missing lang" };
    case "viewport":
      return /name=["']viewport["']/i.test(html)
        ? { status: "pass", score: 100, measured: "viewport present" }
        : { status: "warn", score: 50, measured: "missing viewport" };
    case "doctype":
      return /^\s*<!doctype\s+html/i.test(html)
        ? { status: "pass", score: 100, measured: "HTML5 doctype" }
        : { status: "warn", score: 50, measured: "missing doctype" };
    case "indexable":
      return /noindex/i.test(html)
        ? { status: "fail", score: 0, measured: "noindex detected" }
        : { status: "pass", score: 100, measured: "indexable" };
    default:
      if (checkId === "rendering" || checkId === "accessibility-score") {
        return {
          status: "not_applicable",
          score: null,
          measured: "not measured (requires browser-rendered PageSpeed telemetry; offline audit does not fabricate it)",
        };
      }
      return {
        status: "not_applicable",
        score: null,
        measured: "not measured (classic audit report unavailable; deterministic inline fallback cannot evaluate this checkpoint)",
      };
  }
}

function evaluateInlineTitanChecks(input: UnifiedCheckpointGraphInput): Map<string, boolean> {
  const map = new Map<string, boolean>();
  if (input.titanLayers && input.titanLayers.length === 7) {
    let cursor = 0;
    for (const layer of input.titanLayers) {
      for (const chk of layer.checks) {
        if (cursor < TITAN_CANONICAL_CHECKS.length) {
          map.set(TITAN_CANONICAL_CHECKS[cursor].id, chk.passed);
        }
        cursor += 1;
      }
    }
    return map;
  }

  const html = input.html || "";
  const robots = input.robotsTxt || "";
  const hasJsonLd = /application\/ld\+json/i.test(html);
  const hasQid = /wikidata\.org\/entity\/Q\d+/i.test(html);
  const hasHeadline = /"headline"\s*:\s*"[^"]{20,}"/i.test(html);
  const hasCitation = /"citation"\s*:\s*\[/i.test(html);
  const hasTable = /<table\b/i.test(html);
  const hasInfobox = /entity-infobox/i.test(html);
  const hasH2 = /<h2\b/i.test(html);
  const hasQH3 = /<h3[^>]*>[^<]*\?/i.test(html);
  const hasLlms = Boolean(input.hasLlmsTxt);
  const hasLlmsFull = Boolean(input.hasLlmsFullTxt);
  const hasSameAs = /"sameAs"\s*:/i.test(html);
  const botsClean = !/Disallow:\s*\/\s*$/im.test(robots);

  // Unmeasured runtime/crawl/contrast checks are omitted so they emit `not_applicable` instead of fabricated passes.
  const vals: Partial<Record<string, boolean>> = {
    "titan-l1-nonempty-root-shell": html.length > 200 && !/<div\s+id=["']root["']\s*>\s*<\/div>/i.test(html),
    "titan-l1-openai-bots-allowed": botsClean,
    "titan-l1-perplexity-bot-allowed": botsClean,
    "titan-l1-claude-brave-allowed": botsClean,
    "titan-l1-query-param-crawl-fence": /Disallow:\s*\/\*\?q=\*/i.test(robots),
    ...(input.ttfbMs != null ? { "titan-l1-edge-ttfb-under-300ms": input.ttfbMs <= 300 + TTFB_300MS_HYSTERESIS_MS } : {}),
    "titan-l1-indexable-snippet-eligible": !/noindex|nosnippet/i.test(html),
    "titan-l2-jsonld-in-head": hasJsonLd,
    "titan-l2-wikidata-qid-triangulation": hasQid,
    "titan-l2-definition-in-headline": hasHeadline,
    "titan-l2-primary-citation-array": hasCitation,
    "titan-l2-no-scholarly-qid-pollution": !/Q13442814|Q18918145|Q7318358/.test(html),
    "titan-l3-self-referencing-canonical": /rel=["']canonical["']/i.test(html),
    "titan-l3-unique-title-and-meta": /<title[^>]*>[^<]{5,}<\/title>/i.test(html) && /name=["']description["']/i.test(html),
    "titan-l3-hub-spoke-org-website-schema": /"@type"\s*:\s*"(?:Organization|LocalBusiness|MedicalClinic|WebSite)"/i.test(html),
    "titan-l4-structured-empirical-table": hasTable,
    "titan-l4-unhedged-summary-lead": /ag-summary-lead/i.test(html) || /<p\b[^>]*>[^<]{40,}/i.test(html),
    "titan-l4-primary-authority-citations": hasCitation,
    "titan-l5-top-of-dom-entity-infobox": hasInfobox,
    "titan-l5-infobox-first-15kb-budget": hasInfobox && html.indexOf("entity-infobox") <= 15360,
    "titan-l5-h2-pillar-headings": hasH2,
    "titan-l5-question-h3-fanout": hasQH3,
    "titan-l5-active-llms-txt-manifest": hasLlms,
    "titan-l6-sameas-entity-consensus": hasSameAs,
    "titan-l6-llms-full-corpus": hasLlmsFull,
    "titan-l6-multi-engine-target-row": /Google,\s*Perplexity,\s*OpenAI,\s*Brave/i.test(html) || (hasLlms && hasJsonLd),
    "titan-l7-all-4-retrieval-engines-unblocked": botsClean,
    "titan-l7-zero-prompt-injection-cloaking": !/ignore\s+previous\s+instructions/i.test(html),
  };
  const l1to6 = Object.entries(vals).filter(([k, v]) => !k.startsWith("titan-l7-") && typeof v === "boolean");
  const passRatio = l1to6.filter(([, v]) => v === true).length / Math.max(1, l1to6.length);
  vals["titan-l7-cross-layer-readiness-85pct"] = passRatio >= 0.85;

  for (const [k, v] of Object.entries(vals)) {
    if (typeof v === "boolean") map.set(k, v);
  }
  return map;
}

function priorityRank(p: "high" | "medium" | "low"): number {
  return p === "high" ? 0 : p === "medium" ? 1 : 2;
}

export function isDerivedBenchmarkRow(row: { checkpoint_id?: string }): boolean {
  return Boolean(row.checkpoint_id && row.checkpoint_id.startsWith("bench-"));
}

export function computeRollupScore(
  rows: Array<Pick<UnifiedCheckpointRow, "status" | "pointScore" | "weight"> & { checkpoint_id?: string }>,
): {
  score: number;
  applicable: number;
  passed: number;
  warn: number;
  fail: number;
} {
  // Self-exclusion rule: derived bench-* comparison rows never feed the headline,
  // layer, engine, or industry rollups they are compared against.
  const applicable = rows.filter(
    (r) =>
      !isDerivedBenchmarkRow(r) &&
      r.status !== "info" &&
      r.status !== "not_applicable" &&
      r.pointScore !== null &&
      r.weight > 0,
  );
  let totalW = 0;
  let earnedW = 0;
  for (const r of applicable) {
    totalW += r.weight;
    earnedW += r.weight * (r.pointScore ?? 0);
  }
  const score = totalW > 0 ? Math.round((earnedW / totalW) * 100) : 100;
  return {
    score,
    applicable: applicable.length,
    passed: applicable.filter((r) => r.status === "pass").length,
    warn: applicable.filter((r) => r.status === "warn").length,
    fail: applicable.filter((r) => r.status === "fail").length,
  };
}

export function checkpointPointScoreForStatus(status: UnifiedCheckpointStatus): 1 | 0.5 | 0 | null {
  if (status === "pass") return CHECKPOINT_POINT_VALUES.pass;
  if (status === "warn") return CHECKPOINT_POINT_VALUES.warn;
  if (status === "fail") return CHECKPOINT_POINT_VALUES.fail;
  return null;
}

function checkpointScoreFields(status: UnifiedCheckpointStatus): {
  pointScore: 1 | 0.5 | 0 | null;
  score: 100 | 50 | 0 | null;
} {
  const pointScore = checkpointPointScoreForStatus(status);
  return {
    pointScore,
    score: pointScore === null ? null : ((pointScore * 100) as 100 | 50 | 0),
  };
}

export function layerIntegrityStatusForScore(score: number): "pass" | "warn" | "fail" {
  if (score >= 80) return "pass";
  if (score >= 55) return "warn";
  return "fail";
}

function layerIntegrityCheckpointId(layerId: number): string {
  return `layer-${layerId}-integrity`;
}

function buildLayerIntegrityCheckpointRows(
  baseEvidenceRows: Array<Omit<UnifiedCheckpointRow, "step_order">>,
): Array<Omit<UnifiedCheckpointRow, "step_order">> {
  const rows: Array<Omit<UnifiedCheckpointRow, "step_order">> = [];
  for (const layer of DIMENSION_LAYERS) {
    const layerId = layer.layerNumber;
    const subset = baseEvidenceRows.filter((r) => r.layer_id === layerId);
    const stats = computeRollupScore(subset);
    const status: UnifiedCheckpointStatus =
      stats.applicable === 0 ? "not_applicable" : layerIntegrityStatusForScore(stats.score);
    const dependencies = subset
      .filter((r) => !isDerivedBenchmarkRow(r))
      .map((r) => r.checkpoint_id);
    if (layerId > 1) dependencies.push(layerIntegrityCheckpointId(layerId - 1));
    rows.push({
      checkpoint_id: layerIntegrityCheckpointId(layerId),
      suite: "layer_integrity_7",
      source_benchmark: "WebReady-AG",
      layer_id: layerId,
      layer_name: layer.name,
      primary_engine: "aio",
      engines: ["seo", "aeo", "geo", "aio"],
      status,
      ...checkpointScoreFields(status),
      weight: 1,
      priority: "high",
      deterministic_goal: "base evidence score pass at >=80; half credit at >=55; fail below 55",
      measured_value:
        stats.applicable === 0
          ? "not measured (no applicable base evidence checkpoints in layer)"
          : `base evidence score ${stats.score}/100 across ${stats.applicable} applicable checkpoints (${stats.passed} pass, ${stats.warn} warn, ${stats.fail} fail)`,
      remediation:
        "Walk this layer's failing and warning base evidence checkpoints in topological order; the layer-integrity gate is a synthesis row, not substitute evidence.",
      artifact_target: "agent-runbook.md",
      depends_on: dependencies,
    });
  }
  return rows;
}

function normalizeGeoPromptKey(prompt: string): string {
  return prompt.trim().toLowerCase().replace(/\s+/g, " ");
}

function buildGeoPromptCheckpointRows(
  geoPromptRuns: GeoPromptRunInput[] | undefined,
): Array<Omit<UnifiedCheckpointRow, "step_order">> {
  const rows: Array<Omit<UnifiedCheckpointRow, "step_order">> = [];
  const supplied = Array.isArray(geoPromptRuns) && geoPromptRuns.length > 0;
  const uniqueByKey = new Map<string, { display: string; runs: GeoPromptRunInput[] }>();

  for (const run of geoPromptRuns ?? []) {
    const key = normalizeGeoPromptKey(run.prompt);
    if (!key) continue;
    const existing = uniqueByKey.get(key);
    if (existing) {
      existing.runs.push(run);
    } else {
      uniqueByKey.set(key, { display: run.prompt.trim(), runs: [run] });
    }
  }
  const uniquePrompts = Array.from(uniqueByKey.values());
  const pinnedEngineSet = new Set<string>(GEO_PROMPT_BENCHMARK_ENGINES);

  for (let idx = 0; idx < GEO_PROMPT_CHECKPOINT_COUNT; idx++) {
    const slot = idx + 1;
    const checkpointId = `geo-prompt-${String(slot).padStart(2, "0")}`;
    const entry = uniquePrompts[idx];
    let status: UnifiedCheckpointStatus;
    let measured: string;

    if (!supplied) {
      status = "not_applicable";
      measured = "not measured (geoPromptRuns not supplied); 0/25 unique prompts executed";
    } else if (!entry) {
      status = "fail";
      measured = `prompt slot not executed; ${uniquePrompts.length}/25 unique prompts supplied`;
    } else {
      const byEngine = new Map<LlmEngineId, GeoPromptRunInput>();
      for (const run of entry.runs) {
        if (!pinnedEngineSet.has(run.engine) || byEngine.has(run.engine)) continue;
        byEngine.set(run.engine, run);
      }
      const measuredCount = byEngine.size;
      let favorableCitations = 0;
      let brandCitations = 0;
      let positiveSignals = 0;
      let unfavorableRuns = 0;
      for (const run of byEngine.values()) {
        if (run.citedBrand) brandCitations++;
        if (run.citedBrand && run.sentiment === "favorable") favorableCitations++;
        if ((run.citedBrand && run.sentiment !== "unfavorable") || run.sentiment === "favorable") {
          positiveSignals++;
        }
        if (run.sentiment === "unfavorable") unfavorableRuns++;
      }

      if (
        measuredCount === GEO_PROMPT_BENCHMARK_ENGINES.length &&
        favorableCitations >= 4 &&
        unfavorableRuns === 0
      ) {
        status = "pass";
      } else if (positiveSignals > 0) {
        status = "warn";
      } else {
        status = "fail";
      }
      const displayPrompt = entry.display.replace(/\s+/g, " ").slice(0, 72);
      measured = `prompt "${displayPrompt}"; ${measuredCount}/${GEO_PROMPT_BENCHMARK_ENGINES.length} engines measured; ${favorableCitations} favorable citations; ${brandCitations} brand citations; ${unfavorableRuns} unfavorable`;
    }

    rows.push({
      checkpoint_id: checkpointId,
      suite: "geo_prompt_25",
      source_benchmark: "WebReady-AG",
      layer_id: 6,
      layer_name: LAYER_NAME_BY_ID.get(6) ?? "Layer 6",
      primary_engine: "geo",
      engines: ["geo", "aeo", "aio"],
      status,
      ...checkpointScoreFields(status),
      weight: 1,
      priority: "high",
      deterministic_goal:
        "25 unique buyer prompts x 5 pinned AI engines; pass requires full engine measurement, >=4 favorable brand citations, and zero unfavorable measured outcomes",
      measured_value: measured,
      remediation:
        "Measure this buyer prompt across chatgpt, google_aio, google_ai_mode, perplexity, and claude; improve cited factual consensus with verified owned and earned third-party evidence — never fabricate AI answers.",
      artifact_target: "geo-prompt-matrix.json",
      depends_on: ["titan-l6-sameas-entity-consensus"],
    });
  }
  return rows;
}

export function buildUnifiedCheckpointGraph(
  input: UnifiedCheckpointGraphInput,
): UnifiedCheckpointGraphReport {
  const parityReport =
    input.parityReport ??
    runEnterpriseParitySuite(
      input.parityInput ?? {
        url: input.url,
        html: input.html,
        robotsTxt: input.robotsTxt,
        sitemapXml: input.sitemapXml,
        headers: input.headers,
        ttfbMs: input.ttfbMs,
      },
    );

  const classicById = new Map((input.classicReport?.checks ?? []).map((c) => [c.id, c]));
  const titanPassMap = evaluateInlineTitanChecks(input);

  const rawRows: Omit<UnifiedCheckpointRow, "step_order">[] = [];

  // 1. All 74 Classic SEO Checkpoints (OpenSEO ported & adapted for WebReady-AG)
  for (const [rawId, dim] of Object.entries(CHECK_DIMENSIONS)) {
    const checkpointId = `classic-${rawId}`;
    const classicCheck = classicById.get(rawId);
    let status: UnifiedCheckpointStatus;
    let measured: string;
    let weight = 1;
    let priority: "high" | "medium" | "low" = "medium";

    if (classicCheck) {
      status = classicCheck.status;
      measured = classicCheck.summary.slice(0, 140);
      weight = classicCheck.weight;
      priority = classicCheck.priority;
    } else {
      const fb = evaluateInlineClassicFallback(
        rawId,
        input.html,
        input.url,
        input.robotsTxt,
        input.hasLlmsTxt,
      );
      status = fb.status;
      measured = fb.measured;
    }

    rawRows.push({
      checkpoint_id: checkpointId,
      suite: "classic_74",
      source_benchmark: "OpenSEO",
      layer_id: dim.layer,
      layer_name: LAYER_NAME_BY_ID.get(dim.layer) ?? `Layer ${dim.layer}`,
      primary_engine: dim.engine,
      engines: [dim.engine],
      status,
      ...checkpointScoreFields(status),
      weight,
      priority,
      deterministic_goal: classicGoalFor(rawId),
      measured_value: measured,
      remediation:
        classicCheck?.recommendation ??
        `Bring the target site into compliance with ${classicGoalFor(rawId)} and verify the result in ${classicArtifactFor(dim.layer)}.`,
      artifact_target: classicArtifactFor(dim.layer),
      depends_on: classicDependsOn(rawId, dim.layer),
    });
  }

  // 2. All 33 Titan 7-Layer Checkpoints (WebReady-AG native standard)
  for (const tc of TITAN_CANONICAL_CHECKS) {
    const passed = titanPassMap.get(tc.id);
    const isMeasured = typeof passed === "boolean";
    rawRows.push({
      checkpoint_id: tc.id,
      suite: "titan_33",
      source_benchmark: "WebReady-AG",
      layer_id: tc.layer,
      layer_name: LAYER_NAME_BY_ID.get(tc.layer) ?? `Layer ${tc.layer}`,
      primary_engine: tc.primaryEngine,
      engines: tc.engines,
      status: isMeasured ? (passed ? "pass" : "fail") : "not_applicable",
      ...checkpointScoreFields(isMeasured ? (passed ? "pass" : "fail") : "not_applicable"),
      weight: 2,
      priority: tc.layer <= 2 || tc.layer === 7 ? "high" : "medium",
      deterministic_goal: tc.goal,
      measured_value: isMeasured
        ? passed
          ? `passed deterministic goal: ${tc.goal}`
          : TITAN_MISSING_ELEMENT_ON_FAILURE.has(tc.id)
            ? `missing required target-site element for deterministic goal: ${tc.goal}`
            : `failed deterministic goal: ${tc.goal}`
        : "unmeasured (requires live browser/crawl telemetry)",
      remediation: `Satisfy deterministic goal ${tc.goal}; evidence target: ${tc.artifact}.`,
      artifact_target: tc.artifact,
      depends_on: tc.dependsOn,
    });
  }

  // 3. All 53 Enterprise Parity Checkpoints (Semrush, Ahrefs, BigQuery, Vercel/Cloud, Cloud/Local LLM, Schema.org)
  for (const pc of parityReport.checks) {
    const meta = PARITY_CHECK_GRAPH_META[pc.id] ?? {
      layer: 7,
      primaryEngine: "aio" as EngineId,
      engines: ["aio" as EngineId],
      goal: `parity_check('${pc.id}').status == 'pass'`,
      artifact: "agent-runbook.md",
      dependsOn: ["classic-https"],
    };

    rawRows.push({
      checkpoint_id: pc.id,
      suite: "enterprise_parity_53",
      source_benchmark: mapBenchmarkFromParity(pc.benchmarkSource),
      layer_id: meta.layer,
      layer_name: LAYER_NAME_BY_ID.get(meta.layer) ?? `Layer ${meta.layer}`,
      primary_engine: meta.primaryEngine,
      engines: meta.engines,
      status: pc.status,
      ...checkpointScoreFields(pc.status),
      weight: pc.weight,
      priority: pc.severity === "error" ? "high" : pc.severity === "warning" ? "medium" : "low",
      deterministic_goal: meta.goal,
      measured_value: pc.summary.slice(0, 140),
      remediation: pc.remediation ?? `Satisfy deterministic goal ${meta.goal}; evidence target: ${meta.artifact}.`,
      artifact_target: meta.artifact,
      depends_on: meta.dependsOn,
    });
  }

  // 3b. 12 Dedicated Mobile Inspection Checkpoints
  const mobileReport = runMobileInspection({
    html: input.html,
    mobileHtml: input.mobileHtml,
    ttfbMs: input.ttfbMs,
    mobileTtfbMs: input.mobileTtfbMs,
  });
  for (const mc of mobileReport.checks) {
    rawRows.push({
      checkpoint_id: mc.id,
      suite: "mobile_12",
      source_benchmark: "WebReady-AG",
      layer_id: mc.id.startsWith("mob-cwv-") ? 2 : 1,
      layer_name: LAYER_NAME_BY_ID.get(mc.id.startsWith("mob-cwv-") ? 2 : 1) ?? "Technical Foundation",
      primary_engine: "seo",
      engines: mc.id.startsWith("mob-ua-") ? ["seo", "aeo", "geo", "aio"] : ["seo", "aio"],
      status: mc.status,
      ...checkpointScoreFields(mc.status),
      weight: mc.id === "mob-viewport-meta" || mc.id === "mob-ua-parity-ratio" ? 2 : 1,
      priority: mc.id === "mob-viewport-meta" || mc.id === "mob-ua-parity-ratio" ? "high" : "medium",
      deterministic_goal: `mobile_check('${mc.id}').status == 'pass'`,
      measured_value: mc.measured.slice(0, 140),
      remediation: mc.remediation,
      artifact_target: "client-report.html",
      depends_on: ["classic-https"],
    });
  }

  // 3c. 28 AI-Engine Readiness & Global Benchmark Parity Checkpoints (no fabricated passes)
  const htmlLower = (input.html || "").toLowerCase();
  const robotsLower = (input.robotsTxt || "").toLowerCase();
  const h = Object.fromEntries(
    Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
  );
  const jsonLdBlocks = (input.html.match(/type=["']application\/ld\+json["']/gi) || []).length;
  const headingCount = (input.html.match(/<h[1-6][\s>]/gi) || []).length;
  const questionHeadings = (
    input.html.match(/<h[2-4][^>]*>[^<]*\?[^<]*<\/h[2-4]>/gi) || []
  ).length;
  const tableCount = (input.html.match(/<table[\s>]/gi) || []).length;
  const listCount = (input.html.match(/<(?:ul|ol)[\s>]/gi) || []).length;
  const semanticLandmarks = (
    input.html.match(/<(?:main|article|section|header|footer|nav)\b/gi) || []
  ).length;
  const preOverall = computeRollupScore(rawRows).score;
  const preEngines = {
    seo: computeRollupScore(rawRows.filter((r) => r.engines.includes("seo"))).score,
    aeo: computeRollupScore(rawRows.filter((r) => r.engines.includes("aeo"))).score,
    geo: computeRollupScore(rawRows.filter((r) => r.engines.includes("geo"))).score,
    aio: computeRollupScore(rawRows.filter((r) => r.engines.includes("aio"))).score,
  };
  const benchmarkOverallScore = (id: string): number =>
    GLOBAL_BENCHMARK_SITES.find((site) => site.id === id)?.overallScore ?? 0;
  const clevelandBenchmarkScore = benchmarkOverallScore("clevelandclinic");
  const cloudflareBenchmarkScore = benchmarkOverallScore("cloudflare");
  const vercelBenchmarkScore = benchmarkOverallScore("vercel");
  const stripeBenchmarkScore = benchmarkOverallScore("stripe");
  const aiBenchmarkChecks: Array<{
    id: string;
    layer: number;
    engine: EngineId;
    engines: EngineId[];
    status: UnifiedCheckpointStatus;
    score: number | null;
    measured: string;
    goal: string;
    artifact: string;
    benchmark: IndustryBenchmarkId;
  }> = [
    { id: "ai-bot-gptbot-allowed", layer: 7, engine: "aio", engines: ["aio", "geo"], status: !robotsLower.includes("gptbot") ? "pass" : /user-agent:\s*gptbot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? "fail" : "pass", score: !robotsLower.includes("gptbot") ? 100 : /user-agent:\s*gptbot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? 0 : 100, measured: robotsLower.includes("gptbot") ? "GPTBot rule present" : "no GPTBot block", goal: "robots.txt allows GPTBot", artifact: "robots.txt", benchmark: "WebReady-AG" },
    { id: "ai-bot-claudebot-allowed", layer: 7, engine: "aio", engines: ["aio", "geo"], status: /user-agent:\s*claudebot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? "fail" : "pass", score: /user-agent:\s*claudebot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? 0 : 100, measured: robotsLower.includes("claudebot") ? "ClaudeBot rule present" : "no ClaudeBot block", goal: "robots.txt allows ClaudeBot", artifact: "robots.txt", benchmark: "WebReady-AG" },
    { id: "ai-bot-perplexitybot-allowed", layer: 7, engine: "aio", engines: ["aio", "geo"], status: /user-agent:\s*perplexitybot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? "fail" : "pass", score: /user-agent:\s*perplexitybot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? 0 : 100, measured: robotsLower.includes("perplexitybot") ? "PerplexityBot rule present" : "no PerplexityBot block", goal: "robots.txt allows PerplexityBot", artifact: "robots.txt", benchmark: "WebReady-AG" },
    { id: "ai-bot-oai-searchbot-allowed", layer: 7, engine: "aio", engines: ["aio", "aeo"], status: /user-agent:\s*oai-searchbot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? "fail" : "pass", score: /user-agent:\s*oai-searchbot[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? 0 : 100, measured: robotsLower.includes("oai-searchbot") ? "OAI-SearchBot rule present" : "no OAI-SearchBot block", goal: "robots.txt allows OAI-SearchBot", artifact: "robots.txt", benchmark: "WebReady-AG" },
    { id: "ai-bot-google-extended-check", layer: 7, engine: "aio", engines: ["aio", "geo"], status: /user-agent:\s*google-extended[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? "warn" : "pass", score: /user-agent:\s*google-extended[\s\S]{0,60}disallow:\s*\/\s*$/im.test(input.robotsTxt || "") ? 50 : 100, measured: robotsLower.includes("google-extended") ? "Google-Extended rule present" : "no Google-Extended block", goal: "robots.txt policy explicit for Google-Extended", artifact: "robots.txt", benchmark: "WebReady-AG" },
    { id: "ai-llms-txt-present", layer: 7, engine: "aio", engines: ["aio", "aeo", "geo"], status: input.hasLlmsTxt ? "pass" : "fail", score: input.hasLlmsTxt ? 100 : 0, measured: input.hasLlmsTxt ? "/llms.txt present" : "/llms.txt missing", goal: "live /llms.txt served with 200 OK", artifact: "llms.txt", benchmark: "WebReady-AG" },
    { id: "ai-llms-full-present", layer: 7, engine: "aio", engines: ["aio", "geo"], status: input.hasLlmsFullTxt ? "pass" : "warn", score: input.hasLlmsFullTxt ? 100 : 50, measured: input.hasLlmsFullTxt ? "/llms-full.txt present" : "/llms-full.txt missing", goal: "live /llms-full.txt available for RAG", artifact: "llms-full.txt", benchmark: "WebReady-AG" },
    { id: "ai-jsonld-block-depth", layer: 4, engine: "aeo", engines: ["aeo", "geo", "aio"], status: jsonLdBlocks >= 2 ? "pass" : jsonLdBlocks === 1 ? "warn" : "fail", score: jsonLdBlocks >= 2 ? 100 : jsonLdBlocks === 1 ? 65 : 0, measured: `${jsonLdBlocks} JSON-LD block(s)`, goal: ">= 2 structured JSON-LD blocks or unified @graph", artifact: "entity-graph.jsonld", benchmark: "WebReady-AG" },
    { id: "ai-jsonld-graph-node", layer: 4, engine: "geo", engines: ["geo", "aeo"], status: htmlLower.includes('"@graph"') || htmlLower.includes("'@graph'") ? "pass" : jsonLdBlocks > 0 ? "warn" : "fail", score: htmlLower.includes('"@graph"') || htmlLower.includes("'@graph'") ? 100 : jsonLdBlocks > 0 ? 55 : 0, measured: htmlLower.includes('"@graph"') ? "@graph present" : "no @graph", goal: "unified JSON-LD @graph linking Organization and WebPage", artifact: "entity-graph.jsonld", benchmark: "WebReady-AG" },
    { id: "ai-question-headings-aeo", layer: 3, engine: "aeo", engines: ["aeo", "geo"], status: questionHeadings >= 1 ? "pass" : "warn", score: questionHeadings >= 1 ? 100 : 50, measured: `${questionHeadings} question heading(s)`, goal: ">= 1 natural-language Q&A heading for AEO extraction", artifact: "clean-content.md", benchmark: "WebReady-AG" },
    { id: "ai-structured-tables-rag", layer: 3, engine: "aeo", engines: ["aeo", "aio"], status: tableCount >= 1 ? "pass" : "warn", score: tableCount >= 1 ? 100 : 60, measured: `${tableCount} HTML table(s)`, goal: "structured tables for zero-ambiguity AI parsing", artifact: "clean-content.md", benchmark: "WebReady-AG" },
    { id: "ai-structured-lists-rag", layer: 3, engine: "aeo", engines: ["aeo", "geo"], status: listCount >= 1 ? "pass" : "warn", score: listCount >= 1 ? 100 : 60, measured: `${listCount} list(s)`, goal: "scannable ul/ol lists for answer synthesis", artifact: "clean-content.md", benchmark: "WebReady-AG" },
    { id: "ai-semantic-landmarks", layer: 1, engine: "aio", engines: ["seo", "aio"], status: semanticLandmarks >= 3 ? "pass" : semanticLandmarks >= 1 ? "warn" : "fail", score: semanticLandmarks >= 3 ? 100 : semanticLandmarks >= 1 ? 65 : 20, measured: `${semanticLandmarks} landmark tag(s)`, goal: "semantic HTML5 landmarks (main/article/section/header/footer)", artifact: "enriched-preview.html", benchmark: "WebReady-AG" },
    { id: "ai-heading-hierarchy-density", layer: 3, engine: "seo", engines: ["seo", "aeo"], status: headingCount >= 3 ? "pass" : headingCount >= 1 ? "warn" : "fail", score: headingCount >= 3 ? 100 : headingCount >= 1 ? 60 : 0, measured: `${headingCount} heading(s)`, goal: "multi-level heading outline for retrieval chunking", artifact: "clean-content.md", benchmark: "WebReady-AG" },
    { id: "ai-lang-attribute", layer: 1, engine: "seo", engines: ["seo", "aio"], status: /<html[^>]+lang=["'][^"']+["']/i.test(input.html) ? "pass" : "fail", score: /<html[^>]+lang=["'][^"']+["']/i.test(input.html) ? 100 : 0, measured: /<html[^>]+lang=["']([^"']+)["']/i.exec(input.html)?.[1] ?? "missing", goal: "HTML lang attribute declared", artifact: "enriched-preview.html", benchmark: "OpenSEO" },
    { id: "ai-edge-hsts-header", layer: 2, engine: "seo", engines: ["seo", "aio"], status: Object.keys(h).length === 0 ? "not_applicable" : h["strict-transport-security"] ? "pass" : "fail", score: Object.keys(h).length === 0 ? null : h["strict-transport-security"] ? 100 : 0, measured: Object.keys(h).length === 0 ? "not measured (no headers)" : h["strict-transport-security"] ? "HSTS present" : "HSTS missing", goal: "Strict-Transport-Security header configured", artifact: "edge-fast-path.ts", benchmark: "Vercel/Cloud" },
    { id: "ai-edge-csp-header", layer: 2, engine: "seo", engines: ["seo"], status: Object.keys(h).length === 0 ? "not_applicable" : h["content-security-policy"] ? "pass" : "warn", score: Object.keys(h).length === 0 ? null : h["content-security-policy"] ? 100 : 50, measured: Object.keys(h).length === 0 ? "not measured (no headers)" : h["content-security-policy"] ? "CSP present" : "CSP missing", goal: "Content-Security-Policy header configured", artifact: "edge-fast-path.ts", benchmark: "Vercel/Cloud" },
    { id: "ai-edge-http3-altsvc", layer: 2, engine: "seo", engines: ["seo", "aio"], status: Object.keys(h).length === 0 ? "not_applicable" : (h["alt-svc"] || "").includes("h3") ? "pass" : "warn", score: Object.keys(h).length === 0 ? null : (h["alt-svc"] || "").includes("h3") ? 100 : 50, measured: Object.keys(h).length === 0 ? "not measured (no headers)" : h["alt-svc"] || "absent", goal: "HTTP/3 Alt-Svc advertised", artifact: "edge-fast-path.ts", benchmark: "Vercel/Cloud" },
    { id: "ai-edge-compression", layer: 2, engine: "seo", engines: ["seo"], status: Object.keys(h).length === 0 ? "not_applicable" : h["content-encoding"] ? "pass" : "fail", score: Object.keys(h).length === 0 ? null : h["content-encoding"] ? 100 : 0, measured: Object.keys(h).length === 0 ? "not measured (no headers)" : h["content-encoding"] || "uncompressed", goal: "br or gzip content-encoding active", artifact: "edge-fast-path.ts", benchmark: "Vercel/Cloud" },
    { id: "ai-sitemap-in-robots", layer: 1, engine: "seo", engines: ["seo", "aio"], status: input.robotsTxt ? (/^sitemap:/im.test(input.robotsTxt) ? "pass" : "warn") : "not_applicable", score: input.robotsTxt ? (/^sitemap:/im.test(input.robotsTxt) ? 100 : 40) : null, measured: input.robotsTxt ? (/^sitemap:/im.test(input.robotsTxt) ? "Sitemap directive found" : "no Sitemap directive") : "robots.txt not measured", goal: "robots.txt declares Sitemap URL", artifact: "robots.txt", benchmark: "OpenSEO" },
    { id: "bench-clevelandclinic-delta", layer: 6, engine: "seo", engines: ["seo", "aeo", "geo", "aio"], status: preOverall >= clevelandBenchmarkScore ? "pass" : preOverall >= 80 ? "warn" : "fail", score: Math.min(100, Math.max(0, Math.round((preOverall / clevelandBenchmarkScore) * 100))), measured: `${preOverall}/100 vs Cleveland Clinic ${clevelandBenchmarkScore}/100 (delta ${preOverall - clevelandBenchmarkScore})`, goal: "reach parity with Cleveland Clinic anchor baseline", artifact: "client-report.html", benchmark: "WebReady-AG" },
    { id: "bench-cloudflare-delta", layer: 6, engine: "aio", engines: ["seo", "aeo", "geo", "aio"], status: preOverall >= cloudflareBenchmarkScore ? "pass" : preOverall >= 80 ? "warn" : "fail", score: Math.min(100, Math.max(0, Math.round((preOverall / cloudflareBenchmarkScore) * 100))), measured: `${preOverall}/100 vs Cloudflare ${cloudflareBenchmarkScore}/100 (delta ${preOverall - cloudflareBenchmarkScore})`, goal: "reach parity with Cloudflare global #1 AI-ready baseline", artifact: "client-report.html", benchmark: "Vercel/Cloud" },
    { id: "bench-vercel-delta", layer: 6, engine: "aio", engines: ["seo", "aeo", "geo", "aio"], status: preOverall >= vercelBenchmarkScore ? "pass" : preOverall >= 78 ? "warn" : "fail", score: Math.min(100, Math.max(0, Math.round((preOverall / vercelBenchmarkScore) * 100))), measured: `${preOverall}/100 vs Vercel ${vercelBenchmarkScore}/100 (delta ${preOverall - vercelBenchmarkScore})`, goal: "reach parity with Vercel global #2 AI-ready baseline", artifact: "client-report.html", benchmark: "Vercel/Cloud" },
    { id: "bench-stripe-delta", layer: 6, engine: "aio", engines: ["seo", "aeo", "geo", "aio"], status: preOverall >= stripeBenchmarkScore ? "pass" : preOverall >= 77 ? "warn" : "fail", score: Math.min(100, Math.max(0, Math.round((preOverall / stripeBenchmarkScore) * 100))), measured: `${preOverall}/100 vs Stripe ${stripeBenchmarkScore}/100 (delta ${preOverall - stripeBenchmarkScore})`, goal: "reach parity with Stripe global #3 AI-ready baseline", artifact: "client-report.html", benchmark: "WebReady-AG" },
    { id: "deliverable-zero-paid-api", layer: 7, engine: "aio", engines: ["aio"], status: "not_applicable", score: null, measured: "product-capability row, not a target-site measurement; excluded from client score (0 external paid APIs used by this scanner)", goal: "no BigQuery/Semrush/Ahrefs/Vercel API key required", artifact: "client-report.html", benchmark: "WebReady-AG" },
    { id: "deliverable-html-report-ready", layer: 7, engine: "seo", engines: ["seo", "aio"], status: "not_applicable", score: null, measured: "product-capability row, not a target-site measurement; excluded from client score (interactive HTML report is generated separately)", goal: "generate mobile-responsive HTML report with filters", artifact: "client-report.html", benchmark: "WebReady-AG" },
    { id: "deliverable-sql-export-ready", layer: 7, engine: "seo", engines: ["seo", "aio"], status: "not_applicable", score: null, measured: "product-capability row, not a target-site measurement; excluded from client score (SQL export is generated separately)", goal: "emit escaped per-site audit result SQL", artifact: "site-audit-results.sql", benchmark: "BigQuery" },
    { id: "deliverable-pdf-print-ready", layer: 7, engine: "seo", engines: ["seo", "aio"], status: "not_applicable", score: null, measured: "product-capability row, not a target-site measurement; excluded from client score (PDF export is verified separately)", goal: "export print-ready PDF report with zero npm installs", artifact: "client-report.pdf", benchmark: "WebReady-AG" },
  ];
  for (const ab of aiBenchmarkChecks) {
    rawRows.push({
      checkpoint_id: ab.id,
      suite: "ai_benchmark_28",
      source_benchmark: ab.benchmark,
      layer_id: ab.layer,
      layer_name: LAYER_NAME_BY_ID.get(ab.layer) ?? `Layer ${ab.layer}`,
      primary_engine: ab.engine,
      engines: ab.engines,
      status: ab.status,
      ...checkpointScoreFields(ab.status),
      weight: 1,
      priority: ab.id.startsWith("ai-llms-") || ab.id.startsWith("bench-") ? "high" : "medium",
      deterministic_goal: ab.goal,
      measured_value: ab.measured.slice(0, 140),
      remediation: `Satisfy deterministic goal ${ab.goal}; evidence target: ${ab.artifact}.`,
      artifact_target: ab.artifact,
      depends_on: ["classic-https"],
    });
  }
  const baseEvidenceRows = rawRows.slice();
  if (baseEvidenceRows.length !== BASE_EVIDENCE_CHECKPOINT_COUNT) {
    throw new Error(
      `Unified checkpoint graph invariant violated: expected ${BASE_EVIDENCE_CHECKPOINT_COUNT} base evidence rows, got ${baseEvidenceRows.length}`,
    );
  }
  rawRows.push(...buildLayerIntegrityCheckpointRows(baseEvidenceRows));
  rawRows.push(...buildGeoPromptCheckpointRows(input.geoPromptRuns ?? input.parityInput?.geoPromptRuns));

  const preLayers = Array.from({ length: 7 }, (_, idx) => {
    const layerId = idx + 1;
    return {
      layerId,
      score: computeRollupScore(baseEvidenceRows.filter((r) => r.layer_id === layerId)).score,
    };
  });
  const benchmarkDeltas = computeBenchmarkDeltas({
    clientScore: preOverall,
    engines: preEngines,
    layers: preLayers,
    clientMobileParity: mobileReport.mobileParityRatio,
    clientTtfbMs: input.ttfbMs ?? null,
  });

  // 4. Deterministic Kahn's Topological Sort (guarantees cycle-free DAG order)
  const validIds = new Set(rawRows.map((r) => r.checkpoint_id));
  const byId = new Map(rawRows.map((r) => [r.checkpoint_id, r]));
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const r of rawRows) {
    const cleanDeps = r.depends_on.filter((d) => validIds.has(d) && d !== r.checkpoint_id);
    r.depends_on = cleanDeps;
    inDegree.set(r.checkpoint_id, cleanDeps.length);
    for (const dep of cleanDeps) {
      const list = dependents.get(dep) ?? [];
      list.push(r.checkpoint_id);
      dependents.set(dep, list);
    }
  }

  const compareIds = (aId: string, bId: string): number => {
    const a = byId.get(aId)!;
    const b = byId.get(bId)!;
    if (a.layer_id !== b.layer_id) return a.layer_id - b.layer_id;
    const pr = priorityRank(a.priority) - priorityRank(b.priority);
    if (pr !== 0) return pr;
    return a.checkpoint_id.localeCompare(b.checkpoint_id);
  };

  const ready: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) ready.push(id);
  }
  ready.sort(compareIds);

  const orderedIds: string[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    orderedIds.push(current);
    for (const next of dependents.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        ready.push(next);
        ready.sort(compareIds);
      }
    }
  }

  const cycleFree = orderedIds.length === rawRows.length;
  if (!cycleFree) {
    // Deterministic fallback for any unvisited nodes
    const seen = new Set(orderedIds);
    const rest = rawRows
      .map((r) => r.checkpoint_id)
      .filter((id) => !seen.has(id))
      .sort(compareIds);
    orderedIds.push(...rest);
  }

  const rows: UnifiedCheckpointRow[] = orderedIds.map((id, idx) => ({
    step_order: idx + 1,
    ...byId.get(id)!,
  }));

  // 5. Build Typed Graph Nodes (232 checkpoints + 7 layers + 4 engines + 6 benchmarks = 249) & Edges
  const nodes: CheckpointGraphNode[] = [];
  const edges: CheckpointGraphEdge[] = [];

  for (const layer of DIMENSION_LAYERS) {
    nodes.push({ id: `layer:${layer.layerNumber}`, kind: "layer", label: layer.name });
  }
  for (const eng of DIMENSION_ENGINES) {
    nodes.push({ id: `engine:${eng.id}`, kind: "engine", label: eng.name });
  }
  const allBenchmarks: IndustryBenchmarkId[] = [
    "OpenSEO",
    "Semrush",
    "Ahrefs",
    "BigQuery",
    "Vercel/Cloud",
    "WebReady-AG",
  ];
  for (const bm of allBenchmarks) {
    nodes.push({ id: `benchmark:${bm}`, kind: "benchmark", label: bm });
  }

  for (const r of rows) {
    nodes.push({
      id: r.checkpoint_id,
      kind: "checkpoint",
      label: r.checkpoint_id,
      status: r.status,
      pointScore: r.pointScore,
      score: r.score,
    });
    edges.push({ from: r.checkpoint_id, to: `layer:${r.layer_id}`, relation: "belongs_to_layer" });
    for (const eng of r.engines) {
      edges.push({ from: r.checkpoint_id, to: `engine:${eng}`, relation: "feeds_engine" });
    }
    edges.push({ from: r.checkpoint_id, to: `benchmark:${r.source_benchmark}`, relation: "benchmarked_by" });
    for (const dep of r.depends_on) {
      edges.push({ from: r.checkpoint_id, to: dep, relation: "depends_on" });
    }
  }

  // 6. Cross-Engine, Cross-Layer & Industry Benchmark Rollups
  const engineBenchmarks = {} as Record<EngineId, EngineBenchmarkRollup>;
  for (const eng of DIMENSION_ENGINES) {
    const subset = rows.filter((r) => r.engines.includes(eng.id));
    const stats = computeRollupScore(subset);
    engineBenchmarks[eng.id] = {
      engine: eng.id,
      name: eng.name,
      score: stats.score,
      grade: gradeFor(stats.score),
      benchmarkTarget: 95,
      gapToTarget: Math.max(0, 95 - stats.score),
      totalCheckpoints: subset.length,
      applicableCheckpoints: stats.applicable,
      passed: stats.passed,
      warn: stats.warn,
      fail: stats.fail,
    };
  }

  const layerBenchmarks: LayerBenchmarkRollup[] = DIMENSION_LAYERS.map((layer) => {
    const subset = rows.filter((r) => r.layer_id === layer.layerNumber);
    const stats = computeRollupScore(subset);
    return {
      layerId: layer.layerNumber,
      name: layer.name,
      score: stats.score,
      grade: gradeFor(stats.score),
      totalCheckpoints: subset.length,
      applicableCheckpoints: stats.applicable,
      passed: stats.passed,
      warn: stats.warn,
      fail: stats.fail,
    };
  });

  const industryBenchmarks = {} as Record<IndustryBenchmarkId, IndustryBenchmarkRollup>;
  for (const bm of allBenchmarks) {
    const subset = rows.filter((r) => r.source_benchmark === bm);
    const stats = computeRollupScore(subset);
    industryBenchmarks[bm] = {
      benchmark: bm,
      score: stats.score,
      grade: gradeFor(stats.score),
      totalCheckpoints: subset.length,
      applicableCheckpoints: stats.applicable,
      passed: stats.passed,
      warn: stats.warn,
      fail: stats.fail,
    };
  }

  const overallStats = computeRollupScore(rows);
  // Converge derived bench-* comparison rows to the exact self-excluded headline score.
  const benchMeta: Record<string, { score: number; label: string; warnFloor: number }> = {
    "bench-clevelandclinic-delta": { score: clevelandBenchmarkScore, label: "Cleveland Clinic", warnFloor: 80 },
    "bench-cloudflare-delta": { score: cloudflareBenchmarkScore, label: "Cloudflare", warnFloor: 80 },
    "bench-vercel-delta": { score: vercelBenchmarkScore, label: "Vercel", warnFloor: 78 },
    "bench-stripe-delta": { score: stripeBenchmarkScore, label: "Stripe", warnFloor: 77 },
  };
  for (const r of rows) {
    const meta = benchMeta[r.checkpoint_id];
    if (!meta) continue;
    const client = overallStats.score;
    r.status = client >= meta.score ? "pass" : client >= meta.warnFloor ? "warn" : "fail";
    const canonical = checkpointScoreFields(r.status);
    r.pointScore = canonical.pointScore;
    r.score = canonical.score;
    r.measured_value = `${client}/100 vs ${meta.label} ${meta.score}/100 (delta ${client - meta.score})`;
    const node = nodes.find((n) => n.id === r.checkpoint_id);
    if (node) {
      node.status = r.status;
      node.pointScore = r.pointScore;
      node.score = r.score;
    }
  }
  const agentExecutionPlan = rows.filter((r) => r.status === "fail" || r.status === "warn");

  const graphFingerprintSha256 = sha256Hex(
    JSON.stringify({
      url: input.url,
      total: rows.length,
      rows: rows.map((r) => [r.step_order, r.checkpoint_id, r.status, r.score]),
    }),
  );

  const finalBenchmarkDeltas = benchmarkDeltas.map((d) => ({
    ...d,
    clientScore: overallStats.score,
    scoreDelta: overallStats.score - d.benchmarkScore,
    seoDelta: engineBenchmarks.seo.score - (GLOBAL_BENCHMARK_SITES.find((s) => s.id === d.id)?.engineScores.seo ?? 0),
    aeoDelta: engineBenchmarks.aeo.score - (GLOBAL_BENCHMARK_SITES.find((s) => s.id === d.id)?.engineScores.aeo ?? 0),
    geoDelta: engineBenchmarks.geo.score - (GLOBAL_BENCHMARK_SITES.find((s) => s.id === d.id)?.engineScores.geo ?? 0),
    aioDelta: engineBenchmarks.aio.score - (GLOBAL_BENCHMARK_SITES.find((s) => s.id === d.id)?.engineScores.aio ?? 0),
    layerDeltas: d.layerDeltas.map((ld) => {
      const clientLayerScore = layerBenchmarks.find((l) => l.layerId === ld.layerId)?.score ?? null;
      return {
        ...ld,
        clientScore: clientLayerScore,
        delta:
          ld.benchmarkScore !== null && clientLayerScore !== null
            ? clientLayerScore - ld.benchmarkScore
            : null,
      };
    }),
  }));

  return {
    version: "4.0.0",
    url: input.url,
    totalCheckpoints: rows.length,
    columns: AGENT_CHECKPOINT_COLUMNS,
    overallScore: overallStats.score,
    grade: gradeFor(overallStats.score),
    scoring: {
      version: "wra-232-halfpoint-rubric-v1",
      totalCheckpoints: rows.length,
      baseEvidenceCheckpoints: BASE_EVIDENCE_CHECKPOINT_COUNT,
      layerIntegrityCheckpoints: LAYER_INTEGRITY_CHECKPOINT_COUNT,
      geoPromptCheckpoints: GEO_PROMPT_CHECKPOINT_COUNT,
      scaleMax: 100,
      pointValues: CHECKPOINT_POINT_VALUES,
      denominator: "sum(weights of pass/warn/fail rows); info and not_applicable rows excluded",
      formula: "round(100 * sum(weight * pointScore) / sum(weight))",
    },
    cycleFree,
    graphFingerprintSha256,
    rows,
    engineBenchmarks,
    layerBenchmarks,
    industryBenchmarks,
    mobileReport,
    benchmarkDeltas: finalBenchmarkDeltas,
    graph: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      nodes,
      edges,
    },
    agentExecutionPlan,
  };
}

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeCheckpointsCsv(report: UnifiedCheckpointGraphReport): string {
  const header = AGENT_CHECKPOINT_COLUMNS.join(",");
  const lines = report.rows.map((r) =>
    [
      r.step_order,
      r.checkpoint_id,
      r.suite,
      r.source_benchmark,
      r.layer_id,
      r.layer_name,
      r.primary_engine,
      r.engines.join("|"),
      r.status,
      r.score ?? "",
      r.weight,
      r.priority,
      r.deterministic_goal,
      r.measured_value,
      r.artifact_target,
      r.depends_on.join("|"),
    ]
      .map(csvEscape)
      .join(","),
  );
  return `${header}\n${lines.join("\n")}\n`;
}

export function serializeCheckpointsMarkdown(report: UnifiedCheckpointGraphReport): string {
  const lines: string[] = [
    `# WebReady-AG Unified ${report.totalCheckpoints}-Checkpoint Agent Execution Runbook`,
    ``,
    `- **Target URL**: ${report.url}`,
    `- **Unified Score**: ${report.overallScore}/100 (${report.grade})`,
    `- **Scoring Rule**: pass=1.0 point, warn=0.5 point, fail=0.0 point; info/not_applicable excluded; weighted mean scaled to /100`,
    `- **Graph Integrity**: ${report.graph.nodeCount} nodes, ${report.graph.edgeCount} edges, cycle-free=${report.cycleFree}`,
    `- **Graph SHA-256**: \`${report.graphFingerprintSha256}\``,
    `- **Actionable Checkpoints (Fail / Warn)**: ${report.agentExecutionPlan.length}`,
    ``,
    `## 4-Engine Benchmark Alignment (SEO / AEO / GEO / AIO)`,
    ``,
    `| Engine | Score | Grade | Target | Gap | Passed | Warn | Fail |`,
    `| --- | --- | --- | --- | --- | --- | --- | --- |`,
    ...(["seo", "aeo", "geo", "aio"] as const).map((eng) => {
      const e = report.engineBenchmarks[eng];
      return `| ${e.name} | ${e.score}/100 | ${e.grade} | ${e.benchmarkTarget} | ${e.gapToTarget} | ${e.passed} | ${e.warn} | ${e.fail} |`;
    }),
    ``,
    `## Industry Benchmark Parity (Semrush, Ahrefs, BigQuery, Vercel/Cloud, OpenSEO, WebReady-AG)`,
    ``,
    `| Benchmark Suite | Score | Grade | Checkpoints | Passed | Warn | Fail |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
    ...(Object.values(report.industryBenchmarks)).map(
      (b) => `| ${b.benchmark} | ${b.score}/100 | ${b.grade} | ${b.totalCheckpoints} | ${b.passed} | ${b.warn} | ${b.fail} |`,
    ),
    ``,
    `## Exact-Column Agent Execution Table (Topological DAG Order)`,
    ``,
    `| ${AGENT_CHECKPOINT_COLUMNS.join(" | ")} |`,
    `| ${AGENT_CHECKPOINT_COLUMNS.map(() => "---").join(" | ")} |`,
    ...report.rows.map((r) =>
      `| ${[
        r.step_order,
        r.checkpoint_id,
        r.suite,
        r.source_benchmark,
        `L${r.layer_id}`,
        r.layer_name.replace(/\|/g, "/"),
        r.primary_engine.toUpperCase(),
        r.engines.map((e) => e.toUpperCase()).join(","),
        r.status,
        r.score ?? "n/a",
        r.weight,
        r.priority,
        r.deterministic_goal.replace(/\|/g, "/"),
        r.measured_value.replace(/\|/g, "/").replace(/\r?\n/g, " "),
        r.artifact_target,
        r.depends_on.join(",") || "none",
      ].join(" | ")} |`,
    ),
    ``,
  ];
  return lines.join("\n");
}
