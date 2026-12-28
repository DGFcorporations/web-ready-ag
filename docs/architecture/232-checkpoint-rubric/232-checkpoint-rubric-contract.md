# Subsystem Contract: WebReady-AG 232-Checkpoint Half-Point Rubric

- **Status:** `APPROVED` by the owner-signed order `2026-12-27-devin-webready-232pt-halfpoint-rubric` (`OWNER-SIGNOFF: SAGE`)
- **Target Repo:** `/home/chandler/Dev/repos/web-ready-ag`
- **Owner Scope:** Expand the unified WebReady-AG audit rubric from 200 evidence checkpoints to exactly `200 + 7 + 25 = 232` deterministic checkpoints, with canonical half-point checkpoint credit (`pass=1.0`, `warn=0.5`, `fail=0.0`) normalized to a clean `0-100` overall score and the existing letter-grade table.

---

## 0. Phase 1 Exploration Findings (7-Vector Diagnostic)

- **Architecture & Role:** Reuse the existing checkpoint DAG, the classic audit `STATUS_VALUE` half-point law (`pass=1`, `warn=0.5`, `fail=0`), the existing 7-layer rollup model, and the already-established GEO benchmark requirement of 25 unique buyer prompts. Ponytail decision: Rung 3/5 — reuse existing functions and make focused module edits; no new dependency or parallel scoring subsystem.
- **Edge Cases:** Missing GEO prompt telemetry must be `not_applicable` rather than fabricated; a partially supplied prompt matrix makes unexecuted prompt slots deterministic failures because the 25-prompt coverage contract was measured and not met; `info` and `not_applicable` rows stay excluded from denominators; zero applicable rows degrade to the existing neutral `100` rollup behavior.
- **Invariants:** Exactly 232 unique checkpoint rows; exactly one canonical point value per status; row-level scaled scores are only `100`, `50`, `0`, or `null`; overall, layer, engine, and industry scores remain weighted means scaled to `0-100`; the DAG stays cycle-free and byte-for-byte deterministic for identical input.
- **Future Scalability:** `geoPromptRuns` is optional input, so offline scans remain zero-cost while CSV/JSON prompt imports and the CLI/API accept measured prompt outcomes without changing the rubric shape.
- **Failure Modes:** Continuous heuristic scores from mobile or benchmark inputs are normalized by status before rollup, preventing hidden fractional precision from bypassing the half-point contract; malformed or duplicate prompt rows collapse deterministically by normalized prompt text and first-seen order.
- **Neighbor Interactions (2nd Invocation Paths):** The graph is consumed by `agent-enrichment.ts`, the enterprise tRPC router, required-findings JSON/Markdown, client HTML/SQL exports, benchmark measurement scripts, and persisted client-portal snapshots. The exported JSON gains `pointScore` and scoring metadata without changing the established 16-column agent CSV contract or the scaled `score` display semantics.
- **Six-Month Sanity:** The +25 slots are not invented technical checks and do not fabricate AI-engine outcomes: they are the canonical 25 unique-prompt GEO measurement slots already required by the enterprise GEO benchmark. The +7 rows are explicit layer-integrity gates over the existing 200 evidence checkpoints.

---

## 1. Exact Rubric Composition

### Base evidence checkpoints — 200

Unchanged existing evidence suites:

| Suite | Count |
|---|---:|
| Classic OpenSEO | 74 |
| Titan 7-layer | 33 |
| Enterprise parity | 53 |
| Mobile inspection | 12 |
| AI/benchmark | 28 |
| **Base subtotal** | **200** |

### +7 layer-integrity checkpoints — 7

One deterministic synthesis checkpoint per WebReady layer:

1. `layer-1-integrity` — Edge speed, bot allowlist and crawl fence.
2. `layer-2-integrity` — Entity graph.
3. `layer-3-integrity` — Programmatic matrix and link mesh.
4. `layer-4-integrity` — Data floor and citations.
5. `layer-5-integrity` — Top-of-DOM answer content and llms.txt.
6. `layer-6-integrity` — Omnichannel consensus.
7. `layer-7-integrity` — Sentinel, security and analytics.

Each layer gate is computed only from the 200 base evidence rows in that layer. It passes when the weighted base-layer score is at least `80`, receives half credit from `55` through `79`, and fails below `55`; it is `not_applicable` when the layer has no applicable measured evidence. Layer gates are deterministic synthesis rows, not newly fabricated evidence.

### +25 GEO buyer-prompt checkpoints — 25

`geo-prompt-01` through `geo-prompt-25` are the first-class rubric representation of the existing enterprise requirement for a minimum of 25 unique buyer prompts across at least 5 AI engines. The pinned canonical engine set is `chatgpt`, `google_aio`, `google_ai_mode`, `perplexity`, and `claude`.

- Prompts are grouped case-insensitively after whitespace normalization.
- First-seen unique prompt order assigns slots 1 through 25 deterministically for a supplied matrix.
- Duplicate measurements for the same normalized prompt + pinned engine use the first supplied row; non-pinned engines never count toward the 5-engine consensus denominator.
- A prompt slot passes when all 5 pinned engines are measured, at least 4 engines produce favorable brand citations, and no measured engine produces an unfavorable outcome.
- A prompt slot receives half credit when measured evidence exists and at least one engine produces a non-negative citation or favorable signal but the pass consensus is not met; unfavorable citations are negative evidence and never count as positive visibility.
- A prompt slot fails when it was measured with no positive citation or favorable-sentiment evidence, when a supplied prompt has no pinned-engine coverage, or when a partially supplied matrix leaves that slot unexecuted.
- When no `geoPromptRuns` are supplied, all 25 rows are honestly `not_applicable`; the scanner never fabricates live AI-engine answers.

---

## 2. Half-Point Scoring Contract

Canonical checkpoint points:

| Status | Point score | Scaled row score | Counted in score? |
|---|---:|---:|---|
| `pass` | `1.0` | `100` | yes |
| `warn` | `0.5` | `50` | yes |
| `fail` | `0.0` | `0` | yes |
| `info` | `null` | `null` | no |
| `not_applicable` | `null` | `null` | no |

For applicable rows, the rollup is exactly:

`overallScore = round(100 * sum(weight * pointScore) / sum(weight))`

The legacy exported `score` field remains the scaled `0/50/100` display value so existing HTML, SQL, CSV, and portal consumers do not misrender units. The additive `pointScore` field exposes the canonical `0/0.5/1` value in graph JSON. The 16-column agent CSV contract remains unchanged.

---

## 3. Strict Prohibitions ("NEVER" Rules)

- Must NEVER fabricate AI-engine prompt answers or mark unmeasured GEO prompt slots as passing.
- Must NEVER emit continuous checkpoint scores such as `65`, `70`, or `75` on unified checkpoint rows; unified row scores must canonicalize to exactly `100`, `50`, `0`, or `null`.
- Must NEVER change the canonical grade table or invent a second grade scale.
- Must NEVER add paid API calls, npm dependencies, secrets, or network requirements to the offline graph builder.
- Must NEVER create a second conflicting scoring subsystem; the classic half-point status law is the single source of truth.

---

## 4. Boundary Schemas & Data Contracts

### Inputs

- Existing `UnifiedCheckpointGraphInput` fields remain unchanged.
- Optional `geoPromptRuns?: GeoPromptRunInput[]` supplies measured real-world prompt outcomes, either directly on the unified input or through `parityInput.geoPromptRuns`. Absence means `not_applicable`, never failure or pass by assumption.

### Buyer-prompt import (implemented 2026-12-28)

- `parseGeoPromptImportText(text, format)` accepts CSV or JSON (`format` = `auto`, `csv`, or `json`) and returns `{ format, runs, uniquePromptCount, enginesCovered }`.
- Each run requires `prompt`, `stage` (`awareness` | `consideration` | `decision`), `engine` (`chatgpt` | `google_aio` | `google_ai_mode` | `perplexity` | `claude` | `copilot`), `citedBrand` (boolean, or CSV true/false, yes/no, 1/0), `provenance` (`owned` | `earned_third_party` | `competitor`), and `sentiment` (`favorable` | `neutral` | `unfavorable`).
- Optional fields: `competitorCitations` (whole number 0-100, default 0) and `responseExcerpt` (text up to 2000 characters, stored as evidence only).
- CSV headers and JSON keys are normalized case-insensitively with underscores, spaces, and hyphens ignored. JSON top level is an array or `{ "runs": [...] }`.
- Validation fails closed with row-specific issues; it rejects bad headers, invalid enum/boolean/number values, malformed CSV/JSON, more than 500 runs, and imports over 5,000,000 characters. No partial import is scored.
- Entry points: CLI `--prompts-file <csv|json>`, optional `geoPromptRuns` on `enrichSiteForAgents`, `runUnifiedCheckpointGraph`, `enrichLiveUrlForAgents`, and client-portal snapshot/rescan procedures, plus admin `importPromptBatch` for persisted runs.
- The import is deterministic, offline, and free: it performs no network calls, no paid API calls, and never fabricates prompt outcomes or sentiment labels.

### Outputs

- `UnifiedCheckpointGraphReport.version === "4.0.0"` and `UnifiedCheckpointGraphReport.totalCheckpoints === 232`.
- Every `UnifiedCheckpointRow` includes `pointScore: 1 | 0.5 | 0 | null` and scaled `score: 100 | 50 | 0 | null`.
- `UnifiedCheckpointGraphReport.scoring` documents the composition, canonical point values, denominator rule, and scale.
- CSV remains exactly the established 16 columns; Markdown remains the human/agent execution runbook and states the half-point normalization rule explicitly.

---

## 5. File Blast Radius (`[MODIFY]` / `[NEW]` / `[DELETE]`)

### Enterprise checkpoint graph and scoring

#### [MODIFY] `api/lib/enterprise/unified-checkpoint-graph.ts`
- Expand composition to 232 rows, add layer-integrity and GEO-prompt checkpoint generation, canonical half-point scoring helpers, scoring metadata, and optional `geoPromptRuns` input.

#### [MODIFY] `api/lib/enterprise/mobile-inspection.ts`
- Normalize mobile checkpoint score emission to the same status-based half-point scale (`100/50/0/null`).

#### [MODIFY] `api/lib/enterprise/parity-suite.ts`
- Add optional `geoPromptRuns` evidence input to the existing enterprise evidence contract (the parity suite itself remains deterministic and does not fabricate prompt outcomes).

#### [MODIFY] `api/lib/enterprise/agent-enrichment.ts`
- Pass optional `geoPromptRuns` through before/after unified graph construction.

#### [MODIFY] `api/lib/enterprise/global-benchmarks.ts` and `api/lib/enterprise/fixtures/global-benchmarks-golden.json`
- Re-pin the four public benchmark baseline score/layer/engine outputs using the exact current 232-checkpoint half-point pipeline so client-vs-benchmark comparisons remain same-pipeline measurements.

#### [MODIFY] `api/lib/enterprise/unified-checkpoint-graph.test.ts`
- Update the existing count/node/CSV/runbook expectations from 200/217/201 to 232/249/233 and add exact suite composition assertions.

#### [NEW] `api/lib/enterprise/unified-checkpoint-graph-232.test.ts`
- Focused tests for canonical point values, half-point weighted scaling, exact 232 composition, layer gates, prompt slots, partial matrix failures, unmeasured prompt honesty, and deterministic serialization.

#### [MODIFY] `api/lib/enterprise/client-report.ts`
- Expose the existing half-point scoring rule in the generated client HTML artifact; no SQL schema or checkpoint-table contract change.

#### [MODIFY] `api/lib/enterprise/required-findings.ts`
- Keep the deterministic execution flow honest by adding the layer-integrity and GEO-prompt evaluation stages before topological sorting; no schema column or integration-hook expansion.

#### [MODIFY] `api/lib/enterprise/required-findings.test.ts`
- Update required-findings expectations to cover all 232 rows and the expanded deterministic flow.

#### [MODIFY] `api/routers/enterprise-router.test.ts`
- Update only the superseded 200-count contract assertions to the 232-count contract; no production router code is modified. (Outside the order's literal ALLOWED list, but required because the old hard-pinned assertions make the mandated green test gate impossible.)

#### [MODIFY] `src/sections/TitanEngineEnterprise.test.tsx`
- Update only the rendered-count expectation from 200 to 232. (Outside the order's literal ALLOWED list for the same test-gate reason; no production UI code is modified.)

### Architecture documentation

#### [NEW] `docs/architecture/232-checkpoint-rubric/232-checkpoint-rubric-contract.md`
- This contract; records the exact +7 and +25 additions, scoring law, boundary contracts, blast radius, verification, and Deterministic ML & Cost section.

#### [MODIFY] `docs/architecture/web-ready-ag-200pt-mobile-pdf-global-benchmarks-spec.md`
- Add a supersession pointer so the historical 200-point slice cannot be mistaken for the active checkpoint-count contract.

#### [MODIFY] `docs/architecture/client-portal/client-portal-contract.md`
- Replace fixed "200-point" architecture wording with unified-rubric wording; no portal implementation or schema change.

#### [MODIFY] `docs/architecture/enterprise-ml-enrichment/enterprise-ml-enrichment.md`
- Update the umbrella implementation status so it cannot claim the DAG stopped at the earlier 200-checkpoint/217-node shape.

No `[DELETE]` files.

---

## 6. System Invariants (Must ALWAYS Be True)

- `UNIFIED_CHECKPOINT_COUNT === 232`.
- `rows.length === 232` and all `checkpoint_id` values are unique.
- Base evidence composition remains exactly `74 + 33 + 53 + 12 + 28 = 200`.
- Added composition is exactly `7` layer-integrity rows plus `25` GEO prompt rows.
- The graph has `249` nodes: 232 checkpoints + 7 layer nodes + 4 engine nodes + 6 benchmark nodes.
- Every applicable unified checkpoint row has `pointScore` in `{1, 0.5, 0}` and `score = pointScore * 100`.
- `info` and `not_applicable` rows never enter scoring denominators.
- Identical input produces byte-identical graph fingerprints, CSV, required-findings JSON, and Markdown.

---

## 7. Failure Modes & Degradation

- No GEO prompt telemetry: all 25 prompt rows `not_applicable`; overall score remains a weighted mean of measured applicable checkpoints.
- Partial GEO prompt telemetry: supplied slots are scored; unexecuted slots fail because matrix coverage is known incomplete.
- Empty layer evidence: layer gate `not_applicable`; no fabricated zero or pass.
- Cyclic dependency insertion: existing deterministic Kahn sort detects `cycleFree=false` and orders leftovers deterministically rather than crashing.
- Missing browser/mobile/header telemetry: existing honest `not_applicable` behavior remains unchanged.

---

## 8. Verification & Status Metadata

- **Automated Verification Commands:** `npm run check`, `npm run lint`, `npm test`, `npm run build`, and `python3 /home/chandler/Dev/agents/shared/scripts/check_ml_cost_sections.py`.
- **Manual / Live Verification:** inspect git diff, verify no secrets or paid API usage, verify exact row counts and score serialization with focused vitest output, and commit locally without pushing.
- **Status:** `APPROVED`
- **Downstream Consumers:** `agent-enrichment.ts`, enterprise router, required-findings artifacts, client report HTML/SQL, benchmark scripts, persisted client-portal snapshots, independent audit and release-gate lanes.

---

## 9. Deterministic ML & Cost

- **Baseline:** Before this change, the unified graph emitted 200 rows with mixed continuous heuristic scores (for example 60/65/70/75 on some warn rows) despite the classic audit already defining half-credit warnings; measured external API cost was `$0.00`, and quality was enforced by 56 test files / 419 tests.
- **ML seam:** `None — deterministic rules are sufficient` because checkpoint status mapping, layer synthesis, prompt-slot grouping, weighted averaging, topological ordering, and scaling are exact deterministic functions; no LLM or model inference is needed.
- **Determinism:** Rule version `wra-232-halfpoint-rubric-v1`; ordered features are fixed suite construction order, normalized prompt text in first-seen order, pinned engine order `chatgpt/google_aio/google_ai_mode/perplexity/claude`, fixed score map `1/0.5/0`, explicit thresholds `80/55` for layer gates, deterministic Kahn topological ordering, and SHA-256 fingerprinting.
- **Data & eval:** Human-owned fixtures and unit tests only; no training data, no model artifact, no shadow deployment. Frozen verification asserts exact counts, statuses, point values, score scaling, prompt matrix edge cases, byte-repeatability, and all pre-existing tests.
- **Cost target & measurement:** Hold external cost at exactly `$0.00` per offline audit and add zero npm dependencies; measure with `npm test` plus grep/diff review showing no network or paid API client was introduced.
- **Fallback:** If GEO prompt telemetry is absent, deterministic `not_applicable` rows exclude those slots from scoring; if layer evidence is absent, the layer gate is `not_applicable`; no ML fallback exists because no ML is used.
- **Status:** `off` — no machine-learning seam is activated; deterministic rules are live after tests pass.
