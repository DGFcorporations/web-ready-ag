# Subsystem Contract: Enterprise Parity (BigQuery + Semrush + Ahrefs), Deterministic ML & Agent Backend Enrichment

- **Status:** IMPLEMENTED (Slices 1–4 + OpenSEO C0–C4 closure + 5th Vercel/Cloud Edge parity pillar [53 parity checks] + unified checkpoint DAG complete locally on 2026-12-23 and extended on 2026-12-27 to 232 checkpoints / 249 graph nodes by 7 layer-integrity + 25 GEO-prompt checks; routed to independent lead review & `qoder-cli` final gate per owner 1A with push held)
- **Upstream:** `docs/plans/2026-10-23-web-ag-dominance-platform-contract.md`, `docs/architecture/agent-readiness/agent-readiness-layer.md`, `docs/architecture/multi-site-crawler/multi-site-crawler.md`, `agents/shared/doctrine/2026-12-21-DETERMINISTIC-ML-POLICY.md`
- **Downstream consumers:** tRPC `enterprise` & `seoAudit` routers, Hono `aeoRouter`, local Node CLI (`scripts/enrich-site.ts`), React 19 Workbench UI (`src/sections/TitanEngineMatrix.tsx`, `src/sections/titan/*`), and autonomous fleet coding agents.
- **Constraint of record:** 100% self-owned, zero paid external APIs, zero new runtime npm dependencies, zero database schema migrations.

> [!IMPORTANT]
> **Architectural Guarantees.**
> 1. **Score & Check-Count Isolation (Invariant I-1):** The Classic SEO Audit retains its exact `74` check IDs and 3-part formula, and `auditHtmlAgainstTitanStandard` retains identical scores for all existing inputs. The `36` new enterprise parity checks (closing gaps against BigQuery, Semrush 140+, Ahrefs 180+, Cloud LLMs, and Local 4K–32K LLM engines) execute inside a dedicated, pure `api/lib/enterprise/` parity and enrichment subsystem.
> 2. **Deterministic ML Governance (`GLOBAL.md` §15):** Follows the strict 6-stage decision order (`Hard Gates -> Canonical SHA-256 Normalization & Cache -> Deterministic Rules -> Pinned Local Linear/Logistic Model [Shadow Default] -> No LLM Call -> Human Review on Abstain/Conflict`). Shadow mode leaves deterministic rule outputs unchanged `100%` until `>= 150` human-confirmed labels and owner promotion authorize live mode.
> 3. **Existing Security & Correctness Defects Repaired:** Eliminates wildcard ReDoS in `site-crawler.ts` and `seo-audit/robots.ts` via linear `O(N * M)` glob matching; closes open audit conditions C2 (anonymous PageSpeed quota spend), C3 (unbounded `POST /api/titan-audit` and `auditHtml`/`compare` payloads), and C4 (`truncated` flag propagation); removes `#fragment` URLs from `/sitemap-services.xml`; and fixes non-Florida `resolveCityWikidataUri` false `Q812` mapping and `sameAs` concept/city identity pollution.

## 0. Phase 1 Exploration Findings (7-Vector Diagnostic)

- **Architecture & Role:** Benchmarked current WebReady-AG (`74` classic checks + `33` Titan checks + `8` enterprise modules + BFS crawler) against BigQuery (`searchdata_url_impression`, `searchdata_site_impression`, CrUX materialized views, GA4 AI referrals), Semrush (`140+` checks), Ahrefs (`180+` checks), and top-rated AI-first architectures (Wikipedia, Cleveland Clinic, Cloudflare Docs, Stripe Docs, Vercel). Identified `36` missing enterprise checks, `0` implemented ML models, `0` BigQuery SQL/cannibalization analyzers, `0` local-LLM chunked JSONL streams, `3` unwritten DB tables, and `6` live correctness/security defects. Ponytail ladder: pure TypeScript + `node:crypto` SHA-256 only; zero new npm packages.
- **Edge Cases:** (a) Hostile `robots.txt` with `12+` `*` wildcards (`/a*a*a*a*a*a*b$`) causes exponential regex backtracking in both `site-crawler.ts` and `seo-audit/robots.ts` — solved by two-pointer `O(N * M)` glob matching. (b) Non-Florida cities (e.g. `Austin, TX`) silently resolved to `Q812` (Florida) — solved by verified 50-state + 35-metro Wikidata map returning `null` when unverified. (c) Pages with `0` GSC rows or single-page HTML audits mark multi-page/warehouse checks `not_applicable` (`weight = 0`) so unmeasured data never fabricates passes or penalties. (d) Local quantized LLMs (`4,096` / `8,192` token windows) fail when raw HTML exceeds `85%` markup bloat or chunks exceed `512` tokens.
- **Invariants:** I-1 legacy Classic `74` check count and Titan `overallScore` / `engineScores` remain unchanged on existing test fixtures; I-2 byte-for-byte deterministic repeatability (`same canonical input + same MODEL_ARTIFACT_SHA256 = identical JSON output`); I-3 shadow ML leaves deterministic rule output `100%` unchanged; I-4 zero fabricated facts (missing required Google Rich-Result fields emit explicit `REQUIRED_FACT_SLOT` placeholders, never invented ratings, phone numbers, licenses, or prices).
- **Future Scalability:** Internal PageRank runs fixed `25` power iterations (`O(V + E)` per iteration, `< 2 ms` for `1,000` pages); SimHash near-duplicate detection uses deterministic 64-bit FNV-1a 3-word shingles; ML decision cache bounds memory to `512` LRU entries keyed by `sha256(canonical_json(features) + "|" + modelVersionHash)`.
- **Failure Modes:** Invalid JSON-LD, malformed HTML, NaN feature inputs, or low classifier confidence (`topProb < 0.55` or `margin < 0.08`) trigger `ABSTAIN` and fail open to the deterministic rule with `fallbackUsed: true`; anonymous `seoAudit.runLive` calls never spend `PAGESPEED_API_KEY`; oversize HTTP bodies fail fast at Hono `bodyLimit` before route parsing.
- **Neighbor Interactions (2nd Invocation Paths):** (1) `api/lib/enterprise/index.ts` is imported by browser-bundled React tabs — every module re-exported from `api/lib/enterprise/index.ts` must remain 100% browser-safe (pure TypeScript + Web-compatible FNV/SHA helpers, no `node:dns` or `node:fs`). (2) `POST /api/titan-audit` in `api/routers/aeo.ts` bypassed Hono `bodyLimit` in `api/boot.ts` because `app.route("/", aeoRouter)` sat above `app.use(bodyLimit(...))`. (3) `db/schema.ts` already defines `entity_corroborations`, `bot_access_probes`, and `schema_verification_jobs` with zero `INSERT` callers — wiring `adminQuery` write procedures activates full telemetry without touching migrations.
- **Six-Month Sanity:** Pinned linear/logistic weight matrices with explicit feature schemas, SHA-256 artifact hashes, Wilson 95% CI helpers, and framework-agnostic enrichment artifacts require zero GPU daemons, zero native binaries, and zero third-party SDK churn.

## 1. Domain & Responsibilities

- **Primary Responsibility:** Upgrade WebReady-AG to full BigQuery, Semrush, Ahrefs, Cloud-LLM, Agent-Protocol, and Local-LLM enterprise parity with deterministic machine learning (shadow-first archetype classification and uplift ranking) and an exact backend enrichment pipeline that turns any website into a top-rated, fast-ingested Agent-Grade property.
- **Scope Boundary (IN):**
  1. Repair 6 existing defects (linear wildcard robots matching, anonymous PageSpeed quota guard C2, bounded payloads C3, truncation flag C4, fragment-free `/sitemap-services.xml`, verified 50-state/metro Wikidata resolution + OWL `sameAs` purity).
  2. Implement `deterministic-ml.ts` (6-stage decision pipeline, pinned 7-class Page/Schema Archetype Classifier, pinned Logistic Visibility Uplift Ranker, canonical SHA-256 cache, Wilson 95% CI, ECE calibration, byte-for-byte repeatability check).
  3. Implement `bigquery-warehouse.ts` (GSC `searchdata_url_impression` + `searchdata_site_impression` + CrUX + GA4 AI referral analyzer, query cannibalization detector, position-CTR residual opportunity finder, zero-click AIO detector, partitioned BigQuery DDL/SQL generator).
  4. Implement `parity-suite.ts` (`36` enterprise checks across 4 pillars: 12 Ahrefs/Semrush Crawl & PageRank Equity, 8 BigQuery Warehouse & Attribution, 10 Cloud/Local LLM & Agent Fast-Ingestion, 6 Schema Semantic Integrity & Google Rich Results).
  5. Implement `agent-enrichment.ts` + `/llms-chunks.jsonl` + `/.well-known/agent.json` + `scripts/enrich-site.ts` + `AgentEnrichmentTab.tsx` + missing UI wiring in `ClassicAuditTab.tsx` and `GeneratorTab.tsx`.
- **Out of Scope:** Remote git pushes without owner authorization, paid third-party API calls, Drizzle schema/migration edits, changes to `repos/ace` or excluded Hermes paths.

## 2. Knowledge Boundaries (Encapsulation)

- **Permitted:** HTML/DOM strings, HTTP headers, `CrawledPageSummary[]`, GSC/CrUX/GA4 telemetry arrays, `safeFetchText` (in server-only admin/CLI paths), existing Drizzle tables in `db/schema.ts`.
- **Forbidden:** Importing `node:dns`, `node:fs`, or `site-crawler.ts` inside browser-bundled `api/lib/enterprise/*` modules; reading `.env` secrets directly outside `api/lib/env.ts`; mutating legacy `TitanAuditResult` scores.

## 3. Strict Prohibitions ("NEVER" Rules)

> [!CAUTION]
> - NEVER alter `CLASSIC_AUDIT_CHECK_COUNT` (`74`) or break legacy `TitanAuditResult` score invariants on pre-existing inputs.
> - NEVER allow ML to override a hard safety/SSRF/auth/provenance gate or run in `"live"` mode by default (`"shadow"` is the mandatory default until human-label eval and owner approval).
> - NEVER fabricate entity facts (ratings, review counts, phone numbers, street addresses, medical licenses, prices, or Wikidata Q-IDs) during site enrichment; emit `REQUIRED_FACT_SLOT` markers for missing data.
> - NEVER map an unverified city to Florida (`Q812`) or place topical/city Wikidata Q-IDs inside `Organization.sameAs` or `Person.sameAs` in newly enriched `@graph` schemas.
> - NEVER compile untrusted `robots.txt` `*` wildcards into backtracking `.*` regular expressions.
> - NEVER auto-spend `PAGESPEED_API_KEY` on unauthenticated `publicQuery` requests.
> - NEVER mix DGF Corporations and Verified Anti-Aging Clinics brands (Brand Airlock).

## 4. Boundary Schemas & Data Contracts

### Inputs
- `EnterpriseParityInput`: `{ url: string; html: string; headers?: Record<string, string>; robotsTxt?: string; sitemapXml?: string; llmsTxt?: string; llmsFullTxt?: string; apiCatalog?: WellKnownFetch | null; agentsJson?: WellKnownFetch | null; agentCardJson?: WellKnownFetch | null; markdownNegotiation?: { supported: boolean; body?: string; varyAccept?: boolean }; crawledPages?: CrawledPageInput[]; gscRows?: GscUrlImpressionRow[]; cruxMetrics?: CruxOriginMetrics; aiReferrals?: AiReferralRecord[]; geoPromptRuns?: GeoPromptRunInput[]; mlMode?: "off" | "shadow" | "live" }`
- `AgentEnrichmentInput`: `EnterpriseParityInput & { brandNameOverride?: string; targetLocalContextTokens?: 4096 | 8192 | 32768 }`

### Outputs
- `EnterpriseParityReport`: `{ version: "1.0.0"; url: string; overallScore: number; grade: string; pillars: Record<"crawlEquity" | "bigqueryWarehouse" | "llmAgentIngestion" | "schemaIntegrity", PillarScoreSummary>; checks: EnterpriseParityCheck[]; pageRank: InternalPageRankResult; duplicateClusters: NearDuplicateCluster[]; hreflangMatrix: HreflangClusterAudit; bigquery: BigQueryWarehouseReport; localLlmIngestion: LocalLlmIngestionProfile; mlDecision: MlPipelineDecisionRecord }`
- `AgentEnrichmentPackage`: `{ archetype: SchemaArchetypeDecision; extractedFacts: ExtractedSiteFacts; missingRequiredFactSlots: RequiredFactSlot[]; artifacts: { jsonLdGraph: string; llmsTxt: string; llmsFullTxt: string; llmsChunksJsonl: string; cleanMarkdown: string; agentCardJson: string; apiCatalogJson: string; webmcpToolsJs: string; robotsTxt: string; edgeMiddlewareTs: string; bigquerySqlPack: string }; prioritizedActions: RankedRemediationAction[]; parityBefore: EnterpriseParityReport; parityAfterPreview: EnterpriseParityReport }`

## 5. File Blast Radius (`[MODIFY]` / `[NEW]` / `[DELETE]`)

### Contract Document
#### [NEW] [enterprise-ml-enrichment.md](file:///home/chandler/Dev/repos/web-ready-ag/docs/architecture/enterprise-ml-enrichment/enterprise-ml-enrichment.md)
- **Responsibility:** Canonical 7-Vector Subsystem Contract and Deterministic ML & Cost specification.

### Slice 1 — Security, Quota & Schema Correctness Repairs
#### [NEW] [robots-wildcard.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/robots-wildcard.ts)
- **Responsibility:** Pure linear `O(N * M)` two-pointer RFC 9309 wildcard/anchor path matcher (`matchRobotsWildcard`).
#### [NEW] [robots-wildcard.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/robots-wildcard.test.ts)
- **Responsibility:** Adversarial ReDoS timing tests (`< 5 ms` on 20-wildcard patterns) and RFC 9309 conformance tests.
#### [MODIFY] [robots.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/seo-audit/robots.ts)
- **Boundary Change:** Replace backtracking `patternToRegex` with `matchRobotsWildcard`.
#### [MODIFY] [site-crawler.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/site-crawler.ts)
- **Boundary Change:** Replace backtracking `robotsRuleMatchesPath` with `matchRobotsWildcard`, reconcile true `linkGraph` clickDepth onto `CrawledPageSummary`, and implement `includeSubpageAudits`.
#### [MODIFY] [site-crawler.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/site-crawler.test.ts)
- **Boundary Change:** Add adversarial wildcard ReDoS test, `includeSubpageAudits` test, and orphan click-depth reconciliation test.
#### [MODIFY] [boot.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/boot.ts)
- **Boundary Change:** Apply `bodyLimit` middleware before mounting `aeoRouter`.
#### [MODIFY] [aeo.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/routers/aeo.ts)
- **Boundary Change:** Remove invalid `#fragment` `<loc>` URLs from `/sitemap-services.xml`, bound `POST /api/titan-audit` payloads without fabricating default `robotsTxt` when omitted, and expose `/llms-chunks.jsonl` + `/.well-known/agent.json` + `ETag`/`Cache-Control`/`Link` discovery headers.
#### [MODIFY] [aeo.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/routers/aeo.test.ts)
- **Boundary Change:** Verify fragment-free `/sitemap-services.xml`, bounded `POST /api/titan-audit`, `/llms-chunks.jsonl`, and `/.well-known/agent.json`.
#### [MODIFY] [seo-audit-router.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/routers/seo-audit-router.ts)
- **Boundary Change:** Gate server `PAGESPEED_API_KEY` usage to admin context (closing C2 anonymous auto-spend) and bound `auditHtml.headers` + `compare` report arrays (closing C3).
#### [MODIFY] [seo-audit-router.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/routers/seo-audit-router.test.ts)
- **Boundary Change:** Unit tests proving C2 anonymous quota protection and C3 input bounds.
#### [MODIFY] [types.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/seo-audit/types.ts)
- **Boundary Change:** Add optional `truncated?: boolean` to `AuditReport["overview"]` (closing C4).
#### [MODIFY] [index.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/seo-audit/index.ts)
- **Boundary Change:** Propagate `truncated: page.truncated` into `overview` and correct 72-vs-74 JSDoc comment.
#### [MODIFY] [ai.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/seo-audit/checks/ai.ts)
- **Boundary Change:** Expand `AI_CRAWLERS` to include `BraveBot`, `Googlebot`, `Bingbot`, `Applebot`, `DuckAssistBot`, `anthropic-ai`, `Amazonbot`, `cohere-ai`, `AI2Bot`, and `Claude-Web`, aligning recommendation text with WebReady-AG Zero-Penalty bot governance.
#### [MODIFY] [checks.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/seo-audit/checks.test.ts)
- **Boundary Change:** Add `BraveBot` and Zero-Penalty bot-governance assertions while preserving 74-check catalog tests.
#### [MODIFY] [json-ld.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/json-ld.ts)
- **Boundary Change:** Add verified 50-state + DC (`US_STATE_WIKIDATA`) and 35+ US metro (`US_METRO_WIKIDATA`) Q-IDs plus `resolveVerifiedGeoWikidata(city, state)` returning `null` when unverified instead of false `Q812`.
#### [MODIFY] [json-ld.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/json-ld.test.ts)
- **Boundary Change:** Add non-Florida city/state resolution tests (`Austin, TX -> Q16559`, unknown -> `null`).
#### [MODIFY] [artifact-generator.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/artifact-generator.ts)
- **Boundary Change:** Use `resolveVerifiedGeoWikidata(city, state)` and clean OWL `sameAs` vs `knowsAbout`/`areaServed` bindings while keeping 100/100 Titan audit compatibility.
#### [MODIFY] [artifact-generator.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/artifact-generator.test.ts)
- **Boundary Change:** Verify non-Florida artifact generation never emits Florida `Q812` and retains 100/100 Titan audit score.

### Slice 2 — Deterministic Machine Learning Engine & BigQuery Enterprise Warehouse
#### [NEW] [deterministic-ml.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/deterministic-ml.ts)
- **Responsibility:** Browser-safe deterministic ML pipeline (canonical JSON + SHA-256 cache key, 18-feature Page/Schema Archetype Linear Softmax Classifier, Logistic Visibility Uplift Ranker, shadow-mode comparator, Wilson 95% CI, ECE calibration, byte-repeatability verifier).
#### [NEW] [deterministic-ml.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/deterministic-ml.test.ts)
- **Responsibility:** Byte-for-byte repeatability tests, shadow-mode 100% non-interference proof, abstain/fallback tests, and Wilson interval math tests.
#### [NEW] [bigquery-warehouse.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/bigquery-warehouse.ts)
- **Responsibility:** Deterministic GSC `searchdata_url_impression` + CrUX + GA4 AI referral analyzer (query cannibalization, CTR curve residuals, zero-click AIO signatures, speed-to-rank correlation, partitioned BigQuery SQL/DDL generator).
#### [NEW] [bigquery-warehouse.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/bigquery-warehouse.test.ts)
- **Responsibility:** Unit tests for cannibalization detection, striking-distance CTR residuals, partition-pruning guard, and generated BigQuery SQL validity.

### Slice 3 — 36-Check Enterprise Parity Suite & Agent Backend Enrichment Engine
#### [NEW] [parity-suite.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/parity-suite.ts)
- **Responsibility:** All `36` missing enterprise checks across 4 pillars (Internal PageRank power iteration, hreflang reciprocal clusters, sitemap-vs-crawl reconciliation, 64-bit SimHash near-duplicates, soft-404s, conditional `ETag` recrawl headers, BigQuery 8-check integration, local-LLM 4K/8K/32K token efficiency & RAG chunking, A2A `agent.json` & `Content-Signal`, OWL `sameAs` purity & Google Rich-Result required properties).
#### [NEW] [parity-suite.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/parity-suite.test.ts)
- **Responsibility:** Unit tests covering all 4 pillars, PageRank convergence/sinks, hreflang reciprocity, SimHash collisions, local-LLM token waste, and schema rich-result checks.
#### [NEW] [agent-enrichment.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/agent-enrichment.ts)
- **Responsibility:** `enrichSiteForAgents(input)` — deterministic DOM fact extractor, `REQUIRED_FACT_SLOT` gap detector, archetype-specific `@graph` JSON-LD synthesizer, `/llms-chunks.jsonl` 128–384 token RAG chunk builder, A2A `agent.json` + edge middleware blueprint generator, and before/after parity uplift verifier.
#### [NEW] [agent-enrichment.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/agent-enrichment.test.ts)
- **Responsibility:** Proves zero-hallucination fact extraction, `REQUIRED_FACT_SLOT` emission, OWL-clean `@graph` validity, `< 384` token JSONL chunks, and measurable before-vs-after parity score uplift across top-site archetypes.
#### [MODIFY] [types.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/types.ts)
- **Boundary Change:** Export shared TypeScript interfaces for `deterministic-ml`, `bigquery-warehouse`, `parity-suite`, and `agent-enrichment`, plus `subpageAudits` on `SiteCrawlReport`.
#### [MODIFY] [index.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/lib/enterprise/index.ts)
- **Boundary Change:** Re-export browser-safe pure functions and types from the 4 new enterprise modules.

### Slice 4 — tRPC Router Wiring, Unwritten DB Telemetry Endpoints, Local CLI & Workbench UI
#### [MODIFY] [enterprise-router.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/routers/enterprise-router.ts)
- **Boundary Change:** Add `runEnterpriseParityAudit`, `analyzeBigQueryWarehouse`, `enrichSiteForAgents` (`publicQuery`), `enrichLiveUrlForAgents` (`adminQuery`), plus `recordEntityCorroboration`, `recordBotProbes`, and `enqueueSchemaVerificationJob` (`adminQuery`) activating all 3 unwritten Drizzle tables.
#### [MODIFY] [enterprise-router.test.ts](file:///home/chandler/Dev/repos/web-ready-ag/api/routers/enterprise-router.test.ts)
- **Boundary Change:** Contract & auth guard tests for the new parity, BigQuery, enrichment, and DB telemetry procedures.
#### [NEW] [enrich-site.ts](file:///home/chandler/Dev/repos/web-ready-ag/scripts/enrich-site.ts)
- **Responsibility:** Local Node CLI (`scripts/enrich-site.ts`) allowing agents to audit and emit complete backend enrichment bundles (`--html`, `--url`, `--out-dir`, `--json`) offline or live.
#### [NEW] [AgentEnrichmentTab.tsx](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/titan/AgentEnrichmentTab.tsx)
- **Responsibility:** Interactive Workbench UI tab comparing Classic 74 vs BigQuery/Semrush/Ahrefs/LLM Parity (`36` checks), displaying Deterministic ML Shadow Telemetry, BigQuery SQL views, and copy-ready Agent Backend Enrichment artifacts.
#### [MODIFY] [GeneratorTab.tsx](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/titan/GeneratorTab.tsx)
- **Boundary Change:** Expose `agentReadinessArtifacts` (`webmcpToolsJs`, `formAttributeSnippet`, `apiCatalogJson`) in the generator UI.
#### [MODIFY] [ClassicAuditTab.tsx](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/titan/ClassicAuditTab.tsx)
- **Boundary Change:** Wire offline `seoAudit.auditHtml` paste mode and `seoAudit.compare` report diffing alongside live URL mode.
#### [MODIFY] [ClassicAuditTab.test.tsx](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/titan/ClassicAuditTab.test.tsx)
- **Boundary Change:** Render & interaction tests for offline HTML mode and report comparison.
#### [MODIFY] [presets.ts](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/titan/presets.ts)
- **Boundary Change:** Add `"enrichment"` to `WorkbenchTab` union.
#### [MODIFY] [TitanEngineMatrix.tsx](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/TitanEngineMatrix.tsx)
- **Boundary Change:** Wire `Enterprise Parity & ML` tab (`AgentEnrichmentTab`) into the main workbench bar.
#### [MODIFY] [TitanEngineEnterprise.test.tsx](file:///home/chandler/Dev/repos/web-ready-ag/src/sections/TitanEngineEnterprise.test.tsx)
- **Boundary Change:** End-to-end UI tests for the new `Enterprise Parity & ML` tab and `GeneratorTab` agent-readiness artifacts.

## 6. System Invariants (Must ALWAYS Be True)

- **Pre-condition:** Baseline gates green (`41` test files, `354` tests, `tsc -b` 0, `eslint` 0, `check_ml_cost_sections.py` 138 PASS).
- **Post-condition:** All existing `354` tests plus new slice tests pass (`exit 0`), `tsc -b` 0, `eslint` 0, `vite build` + `esbuild` bundle `exit 0`, and `check_ml_cost_sections.py` `exit 0`.
- **Invariant I-1 (Legacy Score Isolation):** Existing Classic `74`-check IDs and existing `TitanAuditResult` scores remain identical on pre-existing test inputs.
- **Invariant I-2 (Deterministic Byte Equality):** Two invocations of `runEnterpriseParitySuite` or `enrichSiteForAgents` on identical inputs produce byte-identical serialized outputs (excluding explicit caller-supplied timestamps).
- **Invariant I-3 (Shadow Non-Interference):** When `mlMode === "shadow"` (default), active archetype and priority order equal `mlMode === "off"` (pure rule) for `100%` of inputs while populating `mlDecision.shadow`.

## 7. Failure Modes & Degradation

- **Malformed HTML / Broken JSON-LD:** Isolated per-check error boundary; reports structured `fail`/`warn` diagnostic without throwing.
- **Missing Multi-Page / BigQuery Telemetry on Single-Page Audit:** Checks requiring multi-page crawl or GSC export rows emit `status: "not_applicable"` (`weight: 0`) and never inflate or penalize active pillar scores.
- **Classifier Low Confidence / Out-of-Range Feature:** Emits `abstained: true`, logs shadow diagnostics, and falls back to deterministic rule (`fallbackUsed: true`).
- **Anonymous Quota Abuse / Oversize Payloads:** `seoAudit.runLive` skips `PAGESPEED_API_KEY` for unauthenticated callers; Hono `bodyLimit` rejects oversize bodies before route execution.

## 8. Verification & Status Metadata

- **Automated Verification Commands:** `npm test && npm run check && npm run lint && npm run build && python3 /home/chandler/Dev/agents/shared/scripts/check_ml_cost_sections.py`
- **Manual / Live Verification:** Run `scripts/enrich-site.ts` against sample walled-garden HTML and WebReady's own pre-rendered HTML; verify parity uplift, `/llms-chunks.jsonl` token bounds, and UI tab rendering.
- **Status:** APPROVED (implementing Slices 1–4 locally under Decision Doctrine §0.2; remote push held for `qoder-cli` final gate + owner authorization)
- **Downstream Consumers:** WebReady-AG Workbench, tRPC API clients, local CLI fleet agents.

## Deterministic ML & Cost

- **Baseline:** Current WebReady-AG runs `0` local ML models (`354` baseline tests in `8.69s`); autonomous agents performing ad-hoc LLM site classification, schema drafting, and priority triage require `1–3` LLM calls (`~4,500–12,000` tokens, `~$0.015–$0.060` per page, `3–12s` p50 latency) with non-repeatable outputs, and `seoAudit.runLive` exposed unauthenticated server `PAGESPEED_API_KEY` quota spend.
- **ML seam:** Canonical HTML/DOM/telemetry input -> hard safety/SSRF/airlock gates -> canonical SHA-256 feature normalization & 512-entry LRU cache -> deterministic rule classifier/scorer -> pinned local 18-feature Linear Softmax Archetype Classifier (`archetype-linear-v1`) & 10-feature Logistic Visibility Uplift Ranker (`uplift-logistic-v1`) in `shadow` mode (`$0.00` API cost, `0` LLM tokens, `< 1 ms` CPU inference) -> deterministic schema & RAG JSONL synthesis -> human review on `ABSTAIN` or missing required fact slots.
- **Determinism:** Pinned model artifact SHA-256 computed over canonical weight tensors and feature schema (`seed: 20261222`), fixed 18-element and 10-element ordered `[0, 1]` float64 feature vectors (zero live clock, random, or network calls inside feature extraction), deterministic `score DESC, id ASC` tie-breaking, cache key `sha256(canonical_json(inputFeatures) + "|" + modelArtifactSha256)`, verified byte-for-byte across repeat runs in `deterministic-ml.test.ts`.
- **Data & eval:** Human-confirmed page archetype and remediation-outcome labels only (`owner` or `reviewer`, never self-labelled by model or gate); frozen time-split dataset hash helper and `wilsonInterval95(successes, n)` + Expected Calibration Error (`computeExpectedCalibrationError`) implemented in `deterministic-ml.ts`; `shadow` mode leaves active output `100%` identical to deterministic rules until `n >= 150` human-confirmed labels per head pass frozen evaluation.
- **Cost target & measurement:** `$0.00` external API/LLM cost per `1,000` page enrichments (`0` LLM tokens vs `4.5M–12M` tokens/1,000 pages via ad-hoc LLM calls) and `0` anonymous PageSpeed API quota burn; measure p50/p95 CPU latency (`microseconds` per decision recorded in `mlDecision.latencyUs`) via `vitest` benchmark assertions, aborting or rolling back to pure rules if p95 exceeds `5 ms` per page or frozen-eval accuracy/calibration regresses.
- **Fallback:** On `mlMode === "off"`, `mlMode === "shadow"` (default), `ABSTAIN` (`topProb < 0.55` or `margin < 0.08`), or any numerical/feature exception, the deterministic rule classifier and rule priority scorer decide `100%` of outputs (`fallbackUsed: true`); hard SSRF, auth, brand-airlock, and zero-false-claim gates always execute first and cannot be overridden.
- **Status:** shadow (deterministic rules active live; pinned local linear/logistic heads run in shadow telemetry by default; promotion to `live` requires `>= 150` human labels + `qoder-cli` gate + owner approval).
