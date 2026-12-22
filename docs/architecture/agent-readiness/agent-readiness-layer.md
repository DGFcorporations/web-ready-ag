# Subsystem Contract: Agent-Readiness Layer (WebMCP + API Catalog + agents.json)

- **Status:** IMPLEMENTED (owner 1A, 2A, 3A on 2026-12-20; pending independent lead review & qoder-cli final gate)
- **Owner decision of record:** `1A` (2026-12-18) — build the agent-readiness layer in the audit engine, contract first.
- **Upstream:** `docs/plans/2026-10-23-web-ag-dominance-platform-contract.md` (7-Layer Titan + Enterprise 4-Layer engine)
- **Downstream consumers:** Titan audit UI (`src/sections/titan/*`), `/api/titan-audit` route, tRPC `titan` router, Ace `ace-web-ag` sub-agent (via the Python parity port, slice 5 only)
- **Constraint of record:** 100% self-owned. No paid services, no new third-party runtime dependencies.

> [!IMPORTANT]
> **User Review Required.**
> 1. Agent-readiness is reported as a **separate, unweighted section**. It does NOT change `overallScore`, `engineScores`, or the Enterprise 4-Layer `passed` verdict for any existing input (invariant I-1).
> 2. `agents.json` has **no settled standard** (competing proposals). It is detected and reported, but carries **zero score weight**.
> 3. WebMCP is an **incubating** W3C Community Group proposal in a Chrome origin trial; its entry point moved from `navigator.modelContext` to `document.modelContext`. We detect both and label the legacy one.
> 4. The owner disposition of 2026-12-13 names a separate "security worktree" (sandbox, older base) as the WebReady release candidate. This branch is ahead of it by the self-owned auth rewrite. See Open Decision D-1.

## 0. Phase 1 Exploration Findings (7-Vector Diagnostic)

- **Architecture & Role:** No agent-capability checks exist today. The live probe fetches exactly 5 resources (`/`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`) plus optional bot probes; the AIO layer scores only bot governance (60%) and cross-source corroboration (40%). Ponytail ladder: reuse `safeFetchText` (SSRF guard, byte caps, redirect cap 3), `isLikelyHtmlFallback`, and the existing pure-function evaluator pattern; stdlib `JSON.parse` only; zero new dependencies.
- **Edge Cases:** (a) SPA hosts return `200 text/html` for `/.well-known/api-catalog` (soft-404) — must classify as `absent`, not `present`. (b) A local med spa with no public API makes the API catalog **not applicable**, not a failure. (c) A page with zero forms makes WebMCP **not applicable**. (d) All checks N/A → score `null`, status `not_applicable`, never `0`.
- **Invariants:** For any input that predates this layer, `overallScore`, all 4 `engineScores`, all 7 `layers[].score`, and `enterpriseAudit` must be byte-identical before and after the change.
- **Future Scalability:** Live audit grows from 5 to 7 parallel fetches (+`/.well-known/api-catalog`, +`/.well-known/agents.json`), each bounded by the existing 8,000 ms timeout and the 131,072-byte cap. No recursion: URLs found inside a catalog are never fetched.
- **Failure Modes:** Timeout/network error → `unreachable` (no penalty, finding emitted); invalid JSON → `invalid`; truncated at byte cap → `invalid`; HTML fallback → `absent`.
- **Neighbor Interactions (2nd invocation path):** Ace does NOT call this TypeScript engine. Ace's `ace_web_audit.py` is a separate 2,027-line Python port. Without slice 5, Ace runs will never report agent-readiness. Second neighbor: the strict-CSP check (`script-src`) — generated WebMCP code must be an external file, never inline.
- **Six-Month Sanity:** WebMCP namespace and method names are still moving. All spec identifiers live in one constant map in the new module; generated client code feature-detects `document.modelContext ?? navigator.modelContext` and no-ops when absent, so it never breaks a page in browsers without WebMCP.

## 1. Domain & Responsibilities

- **Primary Responsibility:** Deterministically measure and generate the machine-capability surface that lets AI agents discover and act on a site (WebMCP tools, RFC 9727 API catalog, agents.json presence).
- **Scope Boundary (IN):** Static HTML analysis, two additional SSRF-guarded well-known fetches, a pure scoring function, generated artifacts (API catalog JSON + external WebMCP script + declarative form attributes), one UI card.
- **Out of Scope:** Executing page JavaScript; validating OpenAPI documents referenced by a catalog; fetching URLs inside a catalog; Cloudflare/edge rule generation; multi-site crawling; DB schema changes; WebReady's own site publishing its own catalog.

## 2. Knowledge Boundaries (Encapsulation)

- **Permitted:** Page HTML string, response headers already captured by `safeFetchText`, the two new well-known fetch results, existing `TitanAuditInput` fields.
- **Forbidden:** Database access; environment variables or secrets; network access other than through `safeFetchText`; mutating any existing score field.

## 3. Strict Prohibitions ("NEVER" Rules)

> [!CAUTION]
> - The layer must NEVER change `overallScore`, `engineScores`, `layers[].score`, or `enterpriseAudit` for any input.
> - The layer must NEVER execute, `eval`, or sandbox-run fetched JavaScript.
> - The layer must NEVER fetch any URL except through `safeFetchText` with the existing SSRF guard, and must NEVER fetch URLs discovered inside an API catalog or agents.json.
> - The layer must NEVER assign score weight to `agents.json`.
> - Generated artifacts must NEVER contain inline `<script>` bodies.
> - The subsystem must NEVER add a paid service, external API call, or new runtime npm dependency.
> - The subsystem must NEVER touch the database schema or migrations.

## 4. Boundary Schemas & Data Contracts

### Inputs — `auditAgentReadiness(input)`
- `html`: string (page HTML, may be empty)
- `pageHeaders`: `Record<string, string> | undefined` (for `Link: <…>; rel="api-catalog"`)
- `apiCatalog`: `WellKnownFetch | null` — `{ status: number | null; contentType: string | null; body: string; truncated: boolean; error?: string }`; `null` = not fetched (static/offline mode)
- `agentsJson`: `WellKnownFetch | null`
- `declaresPublicApi`: boolean | undefined — true if the page links an OpenAPI/service-desc, or the caller asserts it

### Outputs — `AgentReadinessResult`
- `status`: `"pass" | "partial" | "fail" | "not_applicable"`
- `score`: `number | null` (0–100; `null` only when every check is N/A)
- `webmcp`: `{ applicable: boolean; formsTotal: number; declarativeTools: number; imperativeRegistrations: number; legacyNavigatorApi: boolean; externalScriptsUninspected: number }`
- `apiCatalog`: `{ applicable: boolean; state: "valid" | "invalid" | "absent" | "unreachable" | "not_fetched"; linksetEntries: number; mediaTypeOk: boolean; profileOk: boolean; linkHeaderAdvertised: boolean }`
- `agentsJson`: `{ state: "present" | "invalid" | "absent" | "unreachable" | "not_fetched"; weighted: false }`
- `findings`: `string[]` (one remediation per failed applicable check)
- **Weights (applicable checks only, renormalized):** WebMCP 50 · API catalog validity 40 · `api-catalog` Link header 10 · agents.json 0.

### Outputs — attached to existing results
- `TitanAuditResult.agentReadiness?: AgentReadinessResult` (optional; absent for callers that do not opt in)
- `LiveProbeMetadata.hasApiCatalog?: boolean`, `hasAgentsJson?: boolean`
- `TitanArtifactBundle.agentReadinessArtifacts?: { apiCatalogJson?: string; webmcpToolsJs?: string; formAttributeSnippet?: string }`

## 5. File Blast Radius (`[MODIFY]` / `[NEW]` / `[DELETE]`)

Any file NOT listed here is OUT OF SCOPE during execution. Each slice is one atomic commit.

### Slice 1 — Pure engine
#### [NEW] api/lib/enterprise/agent-readiness.ts
- **Responsibility:** `auditAgentReadiness(input): AgentReadinessResult`, spec constant map; pure, no I/O.
#### [NEW] api/lib/enterprise/agent-readiness.test.ts
- **Responsibility:** Edge cases (a)–(d), soft-404, invalid JSON, truncation, legacy namespace, agents.json zero weight.
#### [MODIFY] api/lib/enterprise/types.ts
- **Boundary Change:** Add `WellKnownFetch` and `AgentReadinessResult` types.
#### [MODIFY] api/lib/enterprise/index.ts
- **Boundary Change:** Re-export the new function and types.

### Slice 2 — Wiring into audit + live probe
#### [MODIFY] api/lib/titan-engine.ts
- **Boundary Change:** Optional `apiCatalog` / `agentsJson` / `pageHeaders` inputs; optional `agentReadiness` result field; no change to existing scoring.
#### [MODIFY] api/lib/url-guard.ts
- **Boundary Change:** Two additional guarded fetches; populate `hasApiCatalog` / `hasAgentsJson`; pass results into the audit.
#### [MODIFY] api/lib/titan-engine.test.ts
- **Boundary Change:** Invariant I-1 regression test (scores identical with and without the new inputs).
#### [MODIFY] api/lib/url-guard.test.ts
- **Boundary Change:** Mocked-fetch test for the 2 new paths, including SPA soft-404.

### Slice 3 — Artifact generation
#### [MODIFY] api/lib/artifact-generator.ts
- **Boundary Change:** Optional `agentReadinessArtifacts` (RFC 9727 linkset JSON when APIs are supplied; external feature-detected WebMCP script; declarative `toolname`/`tooldescription` form snippet).
#### [MODIFY] api/lib/artifact-generator.test.ts
- **Boundary Change:** Generated catalog passes slice-1 validator; generated script has 0 inline script tags; existing ≥95 re-audit test unchanged.

### Slice 4 — UI card
#### [MODIFY] src/sections/titan/EnterpriseAuditTab.tsx
- **Boundary Change:** Render one "Agent Readiness" card when `agentReadiness` is present.
#### [MODIFY] src/sections/TitanEngineMatrix.tsx
- **Boundary Change:** Pass `auditResult.agentReadiness` to the tab.
#### [MODIFY] src/sections/TitanEngineEnterprise.test.tsx
- **Boundary Change:** Card renders N/A, partial, and pass states.

### Slice 5 — Ace parity (separate approval, separate repo: `repos/ace`)
#### [MODIFY] tools/ace_web_audit.py
- **Boundary Change:** Python port of slice-1 checks plus the 2 well-known fetches, reported under `agent_readiness` with identical field names.
#### [MODIFY] tests/test_ace_web_audit.py
- **Boundary Change:** Shared fixture parity: identical inputs must yield identical `status`, `score`, and `state` values in TS and Python.

### Contract document
#### [NEW] docs/architecture/agent-readiness/agent-readiness-layer.md
- **Responsibility:** This contract.

## 6. System Invariants (Must ALWAYS Be True)

- **I-1 (score isolation):** For any `TitanAuditInput` without the new fields, the full `TitanAuditResult` is deep-equal to the pre-change result.
- **I-2 (N/A honesty):** `score === null` if and only if every check is not applicable; an N/A check never lowers a score.
- **I-3 (fetch containment):** Number of network requests per live audit ≤ previous count + 2.
- **I-4 (no inline script):** Every generated artifact contains 0 matches of `<script>` with a non-empty body.
- **Pre-condition:** All 4 repo gates green before slice 1 (`npm test`, `npm run check`, `npm run lint`, `npm run build`).
- **Post-condition (each slice):** All 4 gates green; new tests fail RED before implementation.

## 7. Failure Modes & Degradation

- **Well-known fetch timeout / DNS failure:** state `unreachable`; check excluded from score; finding says "could not be measured".
- **SPA soft-404 (HTML body on a JSON path):** state `absent`.
- **Malformed JSON or byte-cap truncation:** state `invalid`; finding names the parse failure, never the raw body.
- **External scripts not inspectable statically:** counted in `externalScriptsUninspected`; reported as a degraded signal, never as a pass.

## 8. Verification & Status Metadata

- **Automated:** `npm test`, `npm run check`, `npm run lint`, `npm run build` — all exit 0 per slice. Slice 5: Ace's pytest suite.
- **Manual / Live:** Run a live audit against one owned DGF property; confirm the 2 new fetches appear and existing scores match a pre-change run of the same URL.
- **Independent gate:** non-authoring lead review, then `qoder-cli` final gate; no push without owner decision.
- **Status:** IMPLEMENTED (owner 1A, 2A, 3A on 2026-12-20; pending independent lead review & qoder-cli final gate)

## 9. Open Decisions (Resolved 2026-12-20)

- **D-1 Branch target — RESOLVED (`2A`):** Build on the current enterprise branch (`enterprise-upgrade/web-ready-ag-dashboard`) carrying the self-owned auth rewrite; reconcile with the sandbox security worktree during final release consolidation.
- **D-2 Ace parity — RESOLVED (`1A`):** Include slice 5 (`repos/ace`) in this approved execution.
- **Logout revocation — RESOLVED (`3A`):** Keep server-side logout revocation out of scope for this contract; handle in a dedicated security hardening slice after agent-readiness lands.

## Deterministic ML & Cost
- Baseline: unmeasured — endpoint/schema validity, crawler success rate, and reviewer minutes per site.
- ML seam: None — deterministic OpenAPI/agents.json schema checks, endpoint tests, and static generation are sufficient because agent-readiness output is a fixed manifest contract; reopen only if a recommendation-priority ranker is proposed with human-labelled site outcomes.
- Determinism: Fixed deterministic rules, ordered inputs, explicit tie-break, and versioned rule inputs; no model or learned parameter in this path.
- Data & eval: Not applicable (no model, no labels); any future seam follows the fleet policy with human labels only, frozen split hash, shadow mode, 95% Wilson interval + n.
- Cost target & measurement: No new LLM cost; measure build/test minutes and validation failures per 1,000 site builds; abort on invalid manifest or broken endpoint.
- Fallback: Emit the validated static manifest or fail the check; never invent endpoints or capabilities.
- Status: off (no ML active in this contract).
