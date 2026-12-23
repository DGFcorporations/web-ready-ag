# Subsystem Contract: In-House Multi-Site Crawler

- **Status:** IMPLEMENTED (owner 1A/2A/3C + 1B on 2026-12-22 — all 4 slices complete locally; pending independent lead review & qoder-cli final gate)
- **Owner decision of record:** `1B` (2026-12-20) + `1A, 2A, 3C` (2026-12-22) + `1B` (2026-12-22, Slice 4 UI tab approved).
- **Upstream:** `docs/plans/2026-10-23-web-ag-dominance-platform-contract.md` (7-Layer Titan + Enterprise 4-Layer engine), `docs/architecture/agent-readiness/agent-readiness-layer.md` (Agent-Readiness Layer)
- **Downstream consumers:** Admin tRPC `enterprise` router, local Node CLI (`scripts/crawl-sites.ts`), optional Dashboard UI tab (Slice 4)
- **Constraint of record:** 100% self-owned. No paid services, no external APIs, no new runtime npm dependencies, no database schema changes.

> [!IMPORTANT]
> **User Review Required.**
> 1. All multi-page and multi-site crawl endpoints will be **`adminQuery` only** (never `publicQuery`) to prevent SSRF/amplification abuse and stay within Cloudflare Pages subrequest limits.
> 2. The crawler engine is **server-only** (`api/lib/site-crawler.ts`) because it reuses `url-guard.ts` (`node:dns/promises`). It must **never** be re-exported from browser-bundled modules.
> 3. **Zero changes to `repos/ace`:** Ace has 7 concurrent peer-modified files in flight and already owns J-Code swarm + BFS crawl; Ace can consume the local CLI JSON output later without code changes here.

## 0. Phase 1 Exploration Findings (7-Vector Diagnostic)

- **Architecture & Role:** Reuses existing `safeFetchText` / `validatePublicAuditUrl` (`api/lib/url-guard.ts`), `extractInternalLinks` / `parseSitemapUrls` / `normalizePath` / `buildLinkGraph` (`api/lib/link-graph.ts`), and `auditHtmlAgainstTitanStandard({ additionalPages })` (`api/lib/titan-engine.ts`). Adds one server-only module `api/lib/site-crawler.ts` with pure queue/filter/rollup helpers separated from the network loop. Zero new runtime dependencies.
- **Edge Cases:** (a) `<sitemapindex>` currently yields 0 URLs in `parseSitemapUrls` — crawler expands 1 level of same-origin child sitemaps (all by default; optional `maxChildSitemaps` if explicitly passed). (b) Query-parameter crawl traps (`?page=`, `?sort=`, `?filter=`, `?utm_*`, `?session=`) and binary/static asset extensions are filtered before enqueueing; non-HTML `Content-Type` is skipped from link extraction. (c) Cross-origin redirects are recorded as external redirects and never crawled. (d) SPA soft-404s and trailing-slash/case variants are deduplicated by normalized path. (e) Unreachable, 403, 429, or 503 seed aborts immediately after 1 fetch.
- **Invariants:** I-1 SSRF & same-origin containment via `safeFetchText` on every fetch; I-2 no artificial upper caps (owner `3C` — `maxPages`, `maxDepth`, `concurrency`, `maxSites`, `maxChildSitemaps`, and `timeoutBudgetMs` are uncapped unless explicitly supplied by the caller; raw HTML discarded immediately after link/meta extraction to bound memory); I-3 single-URL `probeAndAuditLiveUrl` stays 100% unchanged; I-4 polite crawling (`respectRobotsTxt: true` default with explicit override, `crawlDelayMs` default 100 ms, instant per-origin circuit breaker on 429/503).
- **Future Scalability:** WebReady deploys to Cloudflare Pages Functions (`functions/[[routes]].ts`) and local Node (`scripts/crawl-sites.ts`). Live crawl endpoints remain strictly `adminQuery` (never `publicQuery`) with no artificial software caps per owner `3C`; deep multi-site crawls run cleanly on local Node CLI (`scripts/crawl-sites.ts`) without edge subrequest ceilings.
- **Failure Modes:** Per-origin 429/503 triggers immediate circuit breaker (`truncatedReason: "rate_limited"`) preserving collected pages; time budget hit drains cleanly (`truncatedReason: "time_budget_exceeded"`); multi-site batch isolates per-site errors so 1 failing domain never aborts sibling domains.
- **Neighbor Interactions (2nd Invocation Paths):** (1) `titan.auditLiveUrl` and `enterprise.probeLiveEnterprise` are `publicQuery` — keep untouched. (2) `api/lib/enterprise/index.ts` is browser-bundled — never re-export `site-crawler.ts`; only add erased TypeScript types to `api/lib/enterprise/types.ts`. (3) `repos/ace` has 7 concurrent peer-modified files — untouched by this contract.
- **Six-Month Sanity:** Pure queue/filter/rollup helpers allow hermetic unit testing without live sockets; zero new dependencies, zero DB migrations, zero background worker infrastructure.

## 1. Domain & Responsibilities

- **Primary Responsibility:** Crawl one or more authorized public origins within strict SSRF, politeness, and subrequest caps to produce multi-page link graphs, broken-link/duplicate-title/canonical/redirect diagnostics, and cross-site comparison rollups.
- **Scope Boundary (IN):** Same-origin BFS crawler, 1-level `<sitemapindex>` expansion, trap/asset filtering, per-origin circuit breaker, multi-site batch orchestrator, admin-only tRPC endpoints, local Node CLI, optional admin UI tab.
- **Out of Scope:** JavaScript execution/headless rendering, credentialed crawling, DB persistence/migrations, background cron/queue infrastructure, changes to `repos/ace`, changes to single-URL `probeAndAuditLiveUrl`.

## 2. Knowledge Boundaries (Encapsulation)

- **Permitted:** Public HTTP responses via `safeFetchText`, existing pure link-graph and Titan audit evaluators, request options validated by Zod.
- **Forbidden:** Direct `fetch` bypassing `safeFetchText`; database writes; environment secrets; browser bundle imports of `site-crawler.ts`.

## 3. Strict Prohibitions ("NEVER" Rules)

> [!CAUTION]
> - NEVER fetch outside `safeFetchText` / validated origin (blocks private IPs, loopback, Tailscale CGNAT, cloud metadata, and non-80/443 ports).
> - NEVER expose multi-page or multi-site crawl endpoints as `publicQuery` (strictly `adminQuery`).
> - NEVER re-export `site-crawler.ts` from `api/lib/enterprise/index.ts` or any browser-bundled module.
> - NEVER alter `probeAndAuditLiveUrl` single-URL behavior or scores.
> - NEVER keep crawling an origin after HTTP 429 or 503.
> - NEVER retain full raw HTML bodies in returned crawl summaries (keep bounded metadata + link graph only).
> - NEVER add paid services, external APIs, new runtime npm packages, or DB migrations.
> - NEVER modify `repos/ace`.

## 4. Boundary Schemas & Data Contracts

### Inputs — `SiteCrawlOptions`
- `maxPages?: number` (optional; uncapped when omitted per owner `3C`)
- `maxDepth?: number` (optional; uncapped when omitted per owner `3C`)
- `concurrency?: number` (optional; default batch width 5, no upper cap per owner `3C`)
- `timeoutBudgetMs?: number` (optional; uncapped when omitted per owner `3C`)
- `crawlDelayMs?: number` (optional; default 100 ms polite delay between batches)
- `respectRobotsTxt?: boolean` (default `true` per owner `2A`; explicit override supported)
- `maxChildSitemaps?: number` (optional; uncapped when omitted per owner `3C`)
- `includeSubpageAudits?: boolean` (default `false`)
- `fetchImpl?: typeof fetch` (hermetic testing)
- `dnsLookup?: DnsLookupFn` (hermetic testing)

### Outputs — `CrawledPageSummary`
- `{ url, normalizedPath, depth, status, finalUrl, redirectHops, redirectedOffOrigin, contentType, ttfbMs, title, canonicalUrl, canonicalSelfReferencing, wordCount, jsonLdTypes, internalLinksCount, brokenOutboundLinks, truncated, error? }`

### Outputs — `SiteCrawlReport`
- `{ origin, entryUrl, status ("complete" | "partial" | "blocked" | "unreachable"), truncatedReason?, startedAt, durationMs, pagesCrawled, requestsMade, childSitemapsExpanded, pages: CrawledPageSummary[], linkGraph, brokenInternalLinks, duplicateTitles, canonicalMismatches, redirectChains, siteAudit: TitanAuditResult }`

### Outputs — `MultiSiteCrawlReport`
- `{ startedAt, durationMs, sitesRequested, sitesCompleted, sitesFailed, sites: SiteCrawlReport[], comparison: Array<{ origin, status, overallScore, enterpriseScore, agentReadinessScore, pagesCrawled, orphanCount, brokenLinksCount, redirectChainsCount, avgTtfbMs }> }`

## 5. File Blast Radius (`[MODIFY]` / `[NEW]` / `[DELETE]`)

### Slice 1 — Single-Site BFS Crawler Engine
#### [NEW] api/lib/site-crawler.ts
- **Responsibility:** Server-only SSRF-guarded BFS crawler with 1-level `<sitemapindex>` expansion, trap/asset filtering, `robots.txt` check, and per-origin 429/503 circuit breaker.
#### [NEW] api/lib/site-crawler.test.ts
- **Responsibility:** Hermetic unit tests for URL filtering, sitemapindex expansion, soft-404 dedupe, redirect containment, 429/503 circuit breaker, and time-budget drain.
#### [MODIFY] api/lib/enterprise/types.ts
- **Boundary Change:** Export erased TypeScript interfaces (`SiteCrawlOptions`, `CrawledPageSummary`, `SiteCrawlReport`, `MultiSiteCrawlReport`) only — zero runtime code.

### Slice 2 — Multi-Site Batch Orchestrator & Comparison Rollup
#### [MODIFY] api/lib/site-crawler.ts
- **Boundary Change:** Add `crawlMultipleSites(urls, options)` with per-site error isolation and `comparison[]` rollup table.
#### [MODIFY] api/lib/site-crawler.test.ts
- **Boundary Change:** Tests proving 1 failed site never aborts sibling domains and comparison metrics match per-site reports.

### Slice 3 — Admin-Only tRPC Endpoints & Local Node CLI
#### [MODIFY] api/routers/enterprise-router.ts
- **Boundary Change:** Add `adminQuery` procedures `crawlSite` and `crawlSites` with Zod type validation and no artificial upper caps (owner `3C`).
#### [MODIFY] api/routers/enterprise-router.test.ts
- **Boundary Change:** Auth rejection tests (unauthenticated / non-admin blocked) and SSRF rejection tests.
#### [NEW] scripts/crawl-sites.ts
- **Responsibility:** Local Node CLI with no artificial caps and `--json` / `--ignore-robots` flags.

### Slice 4 (APPROVED per Owner Decision `1B`, 2026-12-22) — Admin Multi-Site Crawl UI Tab
#### [NEW] src/sections/titan/SiteCrawlTab.tsx
- **Responsibility:** Admin-only multi-site crawl form and comparison matrix matching existing dark/gold design tokens (uses erased `import type` only — zero runtime server imports).
#### [MODIFY] src/sections/titan/presets.ts
- **Boundary Change:** Add `"crawl"` to `WorkbenchTab` union type.
#### [MODIFY] src/sections/TitanEngineMatrix.tsx
- **Boundary Change:** Wire `SiteCrawlTab` tab button and panel.
#### [MODIFY] src/sections/TitanEngineEnterprise.test.tsx
- **Boundary Change:** Render tests for single-site, multi-site, truncated/blocked, and auth-error states.

### Contract Document
#### [NEW] docs/architecture/multi-site-crawler/multi-site-crawler.md
- **Responsibility:** This contract.

## 6. System Invariants (Must ALWAYS Be True)

- **I-1 (SSRF & same-origin containment):** Every outbound request passes through `safeFetchText`; cross-origin redirects are never followed for crawling.
- **I-2 (Uncapped frontier with bounded memory):** Per owner `3C`, no artificial upper caps are imposed on pages, depth, concurrency, child sitemaps, sites, or total time; optional caller-provided limits are honored when supplied, and raw HTML is discarded immediately after link/metadata extraction.
- **I-3 (Single-URL isolation):** `probeAndAuditLiveUrl` behavior and scores are untouched.
- **I-4 (Polite crawling):** `respectRobotsTxt: true` default, `>= 100 ms` batch delay floor, instant per-origin stop on 429/503.

## 7. Failure Modes & Degradation

- **HTTP 429 / 503:** Trip per-origin circuit breaker immediately, return `status: "partial"` (or `"blocked"` if seed), `truncatedReason: "rate_limited"`, keep collected pages.
- **Time budget exceeded:** Stop enqueueing, drain in-flight fetches, return `status: "partial"`, `truncatedReason: "time_budget_exceeded"`.
- **Single site failure in batch:** Record failure on that site's report and continue remaining sites.
- **Malformed XML / non-HTML response:** Skip safely without crashing; never retain binary payloads.

## 8. Verification & Status Metadata

- **Automated Verification Commands:** `npm test`, `npm run check`, `npm run lint`, `npm run build` — all exit 0 per slice.
- **Manual / Live Verification:** Run `scripts/crawl-sites.ts --json` against 2 owned domains; confirm subrequest counts, orphan/broken-link reporting, and clean exit.
- **Independent Gate:** Non-authoring lead review, then `qoder-cli` final gate; no push without owner decision.
- **Status:** IMPLEMENTED (Slices 1–4 complete locally on 2026-12-22)

## 9. Open Decisions (Resolved 2026-12-22)

- **D-1 Implementation Scope — RESOLVED (`1A`, then `1B`):** Slices 1–3 landed first; Slice 4 (Dashboard UI tab) approved via owner `1B` (2026-12-22).
- **D-2 `robots.txt` Default Policy — RESOLVED (`2A`):** `respectRobotsTxt: true` by default, with explicit admin/CLI override (`respectRobotsTxt: false` / `--ignore-robots`).
- **D-3 Budget Caps — RESOLVED (`3C`):** No artificial caps implemented. Optional limits remain available if explicitly passed by caller; uncapped by default.

## Deterministic ML & Cost
- Baseline: unmeasured — crawl coverage, extraction error rate, p95 run time, and reviewer minutes per 1,000 pages.
- ML seam: shadow-only pinned local page-type/extraction-quality classifier may rank or flag ambiguous pages after 150 human-labelled pages; deterministic robots/sitemap/allowlist/dedupe rules decide first; no model active.
- Determinism: Fixed URL canonicalization, ordered crawl frontier, pinned model hash/version, fixed seed, tie-break, canonical input/cache key; deterministic extractor fallback.
- Data & eval: Human-confirmed page labels only; frozen time-based split hash; shadow leaves emitted facts unchanged 100%; report precision/coverage, abstain rate, 95% Wilson interval + n; at least 150 labelled pages per head.
- Cost target & measurement: No new LLM cost; measure crawl time and false-extraction rate per 1,000 pages; abort if precision or cost regresses.
- Fallback: Store only deterministic extracted fields and flag ambiguous pages for human review; never invent content.
- Status: off (shadow seam only; no model active).
