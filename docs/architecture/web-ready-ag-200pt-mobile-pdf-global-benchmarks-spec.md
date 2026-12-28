# SPEC — WebReady-AG 200-Point Mobile / PDF / HTML / SQL / Global AI-Ready Benchmark Upgrade

> **Superseded for rubric composition on 2026-12-27:** the implemented checkpoint system is now the 232-checkpoint half-point rubric (`200 base evidence + 7 layer-integrity + 25 GEO buyer-prompt checkpoints`). This document remains the historical authority for the original 200-point mobile/PDF/HTML/SQL/global-benchmark slice; use `docs/architecture/232-checkpoint-rubric/232-checkpoint-rubric-contract.md` for the active scoring and checkpoint-count contract.

- **Spec ID:** `web-ready-ag-200pt-mobile-pdf-global-benchmarks-spec`
- **Written:** 2026-12-23 ~7:55 AM ET by SAGE
- **OWNER-SIGNOFF:** SAGE
- **AUTHORIZED-BY:** SAGE
- **Authority:** These are **Josh's own orders, written down by SAGE**.
- **Target repo:** `/home/chandler/Dev/repos/web-ready-ag`, branch `enterprise-upgrade/web-ready-ag-dashboard`, baseline `HEAD b63ff9a` (10 commits ahead of origin, nothing pushed).
- **PUSH:** n/a — local commit only. Independent audit + `qoder-cli` gate required before any push.
- **Anti-collision state (SAGE, 2026-12-23 7:51 AM ET):** Antigravity **claimed and is running** the same job (`OPS/queue/antigravity/2026-12-23-antigravity-web-ready-ag-200pt-mobile-pdf-global-benchmarks.md`, state `running`, claimed 7:48:18 AM ET, heartbeat 7:51:48 AM ET, runner pid 17512). The order was therefore **NOT withdrawn**. Per Josh's 2026-12-01 rule (Devin and Antigravity never run the same job at the same time), the Devin **build** order is **staged, not queued**. Devin's role after Antigravity's build is the independent **audit**, using this spec as the acceptance contract.

---

## 1. Architecture & Authority

### 1.1 Josh's requirements (verbatim intent)

- **7:41 AM ET (t2409u):** FreeBuff was to merge OpenSEO's 74-point inspection with WebReady-AG's 7-layer / 4-quadrant enterprise hardening so WebReady-AG reports a 100-point inspection with a PDF, SQL for sites, and a dashboard HTML with interactive inspection of results, giving clients `***/100` and a letter grade (90/100 = A). AG delivered hardening using Cleveland Clinic's 100 perfect score as the base/reflection, and brought in Lighthouse, BigQuery, Ahrefs, Semrush, Vercel and Cloudflare to enhance bot placement and overall value/visualization. Josh asked to check whether that was done. (SAGE audit result: partial — see §1.3.)
- **7:46 AM ET (t2410u):** "Also on mobile. No API use Bigquery Semrush Ahrefs Vercel systems MCP:REA reverse engineering anything. If pushes to 200 points inspection that is fine. And raging against Cleveland clinics 100 points perfect website. Or any other top rated website in the world check to meet standards based on the top rated website in the world pick the top three also make sure that they are set to AI engines as well."
- **7:50 AM ET (t2411u):** "Build full specs hand off to Devin."

### 1.2 Hard constraints

1. **NO EXTERNAL PAID APIs.** BigQuery, Semrush, Ahrefs, Vercel (and Cloudflare) are represented ONLY by reverse-engineered local deterministic checks derived from each system's published methodology. No API clients, no MCP connectors, no scraped keys, no credentials. Plain public HTTP GETs of public pages (client site + benchmark sites) are allowed.
2. **Zero new installs, zero dependency changes, zero `sudo`.** PDF uses the already-installed `/usr/bin/chromium` and `/usr/bin/google-chrome`.
3. Up to **200** checkpoints is acceptable ("If pushes to 200 points inspection that is fine"); the client-facing result is always one `***/100` + letter grade.
4. Mobile is in scope (inspection + UI).
5. No fabricated scores, baselines or evidence. Unmeasured values are reported as not measured, never assumed.
6. No push. No outbound contact with any site owner or prospect.

### 1.3 Baseline gap list at `b63ff9a` (SAGE read-only audit, 2026-12-23)

| Gap | Evidence at `b63ff9a` |
|---|---|
| Classic 74 not passed into graph on CLI/enrichment path | `buildUnifiedCheckpointGraph` reads `input.classicReport?.checks` (`unified-checkpoint-graph.ts` L577); `agent-enrichment.ts` L971-981 and L983-992 call it without `classicReport`, so `evaluateInlineClassicFallback` (L382-458) returns `not_applicable` / "requires full classic audit pass" for every classic id except the ~14 handled inline (https, title, meta-description, h1, canonical, structured-data, entity-schema, robots-txt, llms-txt, semantic-html, lang, viewport, doctype, indexable) → ~60/74 fallback. |
| Hardcoded "after" edge metrics | `agent-enrichment.ts` L921 `ttfbMs: 22`; L930 `"x-vercel-cache": "HIT"`; L931 `"server-timing": "edge;dur=22"`; L932 `"alt-svc": 'h3=":443"; ma=86400'`; L933 `"content-encoding": "br"`; plus assumed `cache-control`, HSTS, CSP and other security headers in the same object (L928-L940); L991 `ttfbMs: 22`. |
| No PDF export | No PDF library in `package.json`; no print/PDF path. `/usr/bin/chromium` and `/usr/bin/google-chrome` exist on the tower. |
| No per-site result SQL | `bigquery-warehouse.ts` `generateBigQueryWarehouseSql` (L160) emits templates with placeholders `your-gcp-project` (L166) and `analytics_000000000` (L168). |
| No interactive client HTML report | React tabs lack status filters and export buttons; scratch showcase HTML is static. |
| No live Cleveland Clinic / global baseline | "Cleveland Clinic" appears only as labels. |
| No dedicated mobile suite | Mobile only indirectly (classic viewport/usability checks). |

### 1.4 Antigravity in-progress snapshot (uncommitted, observed 7:49–7:52 AM ET, still changing)

Recorded so the auditor knows what to expect; it is **not** a verdict.

- Modified (uncommitted): `api/lib/enterprise/agent-enrichment.ts`, `api/lib/enterprise/index.ts`, `api/lib/enterprise/unified-checkpoint-graph.ts`, `api/lib/enterprise/unified-checkpoint-graph.test.ts`, `scripts/enrich-site.ts`, `src/sections/titan/AgentEnrichmentTab.tsx`, `src/sections/titan/ClassicAuditTab.tsx`.
- New (untracked): `api/lib/enterprise/mobile-inspection.ts`, `api/lib/enterprise/global-benchmarks.ts`, `api/lib/enterprise/client-report.ts`, `api/lib/enterprise/mobile-benchmarks-report.test.ts`.
- Graph now declares `CLASSIC 74 + TITAN 33 + ENTERPRISE_PARITY 53 + MOBILE 12 + AI_BENCHMARK 28 = 200` (`UNIFIED_CHECKPOINT_COUNT`), report `version: "3.0.0"`, new suites `mobile_12` and `ai_benchmark_28`.
- `agent-enrichment.ts`: `auditHtmlOffline` now builds `classicReportBefore` / `classicReportAfter` and passes `classicReport` to both graphs; hardcoded `ttfbMs: 22`, `x-vercel-cache`, `server-timing`, `alt-svc`, `content-encoding` and assumed security headers removed from the after preview (now spreads `input.headers`).
- `scripts/enrich-site.ts`: adds `findBrowserBinary` / `renderPdfFromHtml` (headless `--print-to-pdf`), writes `client-report.html` and **`site-results.sql`**, and `client-report.pdf`.
- `global-benchmarks.ts`: static baselines fetched 2026-12-23T12:48:39Z–12:48:43Z — anchor Cleveland Clinic (`https://my.clevelandclinic.org/`) **95/100** (seo 96, aeo 92, geo 94, aio 98); top 3 Cloudflare 96, Vercel 93, Stripe 92; Mayo Clinic excluded (`/llms.txt` 404, no HSTS, TTFB 327 ms).
- `client-report.ts`: `generatePerSiteSql(pkg)` (tables `wra_site_audits`, `wra_layer_scores`, `wra_engine_scores`, `wra_benchmark_deltas`, `wra_checkpoints`; `sqlStr` escapes quotes) and `renderClientReportHtml(pkg)` (status filter buttons all/pass/warn/fail/not_applicable, `#cp-search`, `<details>` per checkpoint, `@media (max-width:640px)`, `@media print`, "Print / Save PDF" button).
- Tabs: `AgentEnrichmentTab.tsx` adds HTML Report / Print-PDF / Per-Site SQL downloads, status filter, benchmark + mobile score line, `sm:`/`lg:` grid; `ClassicAuditTab.tsx` adds status filter, Print/PDF, Export JSON.

---

## 2. Up-to-200-Point Unified Checkpoint Graph & `/100` Grading Contract

### 2.1 Existing contracts (grounded)

- `api/lib/enterprise/unified-checkpoint-graph.ts` (HEAD): `CLASSIC_CHECKPOINT_COUNT = 74` (L30), `TITAN_CHECKPOINT_COUNT = 33` (L31), `UNIFIED_CHECKPOINT_COUNT = 74+33+ENTERPRISE_PARITY_CHECK_COUNT` = 160 (L32-34); `ENTERPRISE_PARITY_CHECK_COUNT = 53` (`parity-suite.ts` L31).
- `CheckpointSuiteId = "classic_74" | "titan_33" | "enterprise_parity_53"` (L56); `IndustryBenchmarkId = "OpenSEO" | "Semrush" | "Ahrefs" | "BigQuery" | "Vercel/Cloud" | "WebReady-AG"` (L58-64); `UnifiedCheckpointStatus = "pass" | "warn" | "fail" | "info" | "not_applicable"` (L66).
- `UnifiedCheckpointRow` (L68-85) carries the 16 `AGENT_CHECKPOINT_COLUMNS` (L35-52).
- `UnifiedCheckpointGraphInput` (L147-160) with optional `classicReport?: AuditReport`; `AuditReport` in `api/lib/seo-audit/types.ts` L139+; `auditHtmlOffline(input: OfflineAuditInput): AuditReport` in `api/lib/seo-audit/index.ts` L251.
- `buildUnifiedCheckpointGraph(input)` (L561) → `UnifiedCheckpointGraphReport` (L162-181): `overallScore`, `grade`, `rows`, `engineBenchmarks`, `layerBenchmarks`, `industryBenchmarks`, `graph`, `agentExecutionPlan`. Rollup excludes `info` and `not_applicable` rows and rows with null score or weight 0 (`computeRollupScore`, L535-543). Serializers: `serializeCheckpointsCsv` (L882), `serializeCheckpointsMarkdown` (L909).
- Layer/engine mapping of the classic 74: `CHECK_DIMENSIONS` in `api/lib/seo-audit/dimensions.ts` (74 entries; each maps to one `layer` and one `engine`).

### 2.2 Target composition (≤ 200)

| Suite | Count | Source | Notes |
|---|---|---|---|
| `classic_74` | 74 | OpenSEO 74-point inspection (ported, MIT attributed) | Must be evaluated from the real classic report (see §2.4). |
| `titan_33` | 33 | WebReady-AG 7-layer / 4-engine enterprise hardening | Unchanged semantics. |
| `enterprise_parity_53` | 53 | Reverse-engineered BigQuery (8) / Semrush (6) / Ahrefs (6) / local-LLM / Vercel-Cloud edge (17) parity | Local only; no APIs. |
| `mobile_12` (new) | 12 | Mobile inspection (§4) | New suite id. |
| `ai_benchmark_28` (new) | 28 | AI-engine readiness + global-benchmark reflection checks | New suite id. |
| **Total** | **200** | | Acceptable upper bound; fewer is allowed only if justified in the receipt. |

Each new row must set `layer_id` (1-7), `primary_engine` and `engines` from `SEO | AEO | GEO | AIO`, `source_benchmark`, `weight`, `priority`, `deterministic_goal`, `measured_value`, `artifact_target`, `depends_on`, and keep the graph acyclic (`cycleFree === true`). The 16-column CSV contract must not change column order.

### 2.3 7 layers and 4 engines

Layers (`dimensions.ts` L23-54): 1 Edge speed, bot allowlist and crawl fence · 2 Entity graph · 3 Programmatic matrix and link mesh · 4 Data floor and citations · 5 Top-of-DOM answer content and llms.txt · 6 Omnichannel consensus · 7 Sentinel, security and analytics.
Engines (L61-77): `seo` SEO · `aeo` AEO · `geo` GEO · `aio` AIO. (Josh calls these "4 quadrants"; the code calls them engines — same four.)

### 2.4 Mandatory classic-report wiring

- `enrichSiteForAgents` (`agent-enrichment.ts`, L690) must compute the classic report for the original HTML and for the enriched preview via `auditHtmlOffline` and pass `classicReport` into both `buildUnifiedCheckpointGraph` calls (HEAD L971 and L983).
- `scripts/enrich-site.ts` must reach the graph only through a path that supplies the classic report (directly or via `enrichSiteForAgents`).
- Acceptance: on the CLI path, the number of `classic_74` rows whose `measured_value` is `"requires full classic audit pass"` is **0** for any fetched page that the classic audit can score. Classic rows must equal the classic `AuditReport.checks` statuses one-for-one.
- `evaluateInlineClassicFallback` may remain only as a last-resort path for callers that pass no classic report; it must not be hit by the CLI or UI paths.

### 2.5 Scoring and letter grade

- Unified `overallScore` (0-100 integer) = weighted rollup over applicable rows (existing `computeRollupScore`); `info` / `not_applicable` excluded.
- Classic audit keeps its own `combinedScore` (`api/lib/seo-audit/scoring.ts` L140-151: equal-weight average of weighted check score, 7-layer average, 4-engine average).
- Letter grade table — use the classic table (`api/lib/seo-audit/grades.ts` `GRADE_THRESHOLDS` L66-78) everywhere a client sees a grade:

| Score | Grade |
|---|---|
| 95-100 | A+ |
| 90-94 | A |
| 85-89 | A- |
| 80-84 | B+ |
| 75-79 | B |
| 70-74 | B- |
| 65-69 | C+ |
| 60-64 | C |
| 55-59 | C- |
| 50-54 | D+ |
| 45-49 | D |
| 40-44 | D- |
| < 40 | F |

- **Inconsistency to resolve:** the graph-local `gradeFor` (HEAD L309-319) skips C+, C-, D+, D- and returns F below 50. Client outputs (HTML report, PDF, SQL, tabs) must use one table; recommended: import/reuse `gradeFor` from `seo-audit/grades.ts`.
- Display format: `<score>/100 (<grade>)`, e.g. `90/100 (A)`.

---

## 3. Hardcoding Removal & Honesty Contract

Remove from `api/lib/enterprise/agent-enrichment.ts` (HEAD line numbers):

- L921 `ttfbMs: 22` in `parityAfterPreview` → use `input.ttfbMs` (undefined ⇒ checks report not measured).
- L928-L940 assumed after-preview headers: `"cache-control": "public, s-maxage=300..."`, L930 `"x-vercel-cache": "HIT"`, L931 `"server-timing": "edge;dur=22"`, L932 `"alt-svc": 'h3=":443"; ma=86400'`, L933 `"content-encoding": "br"`, and assumed HSTS/CSP/nosniff/referrer/permissions headers → carry forward only headers actually observed on the origin response (`input.headers`), plus headers that the generated artifacts themselves define (e.g. `link`, `content-signal`) and that are genuinely emitted by WebReady routes.
- L991 `ttfbMs: 22` in `unifiedGraphAfterPreview` → `input.ttfbMs`; also pass `headers: input.headers`.

Rules:
1. Edge/transport metrics that cannot be measured locally (CDN cache status, HTTP/3 negotiation, Brotli at the edge, edge TTFB) are `not_applicable` or reported as `not_measured` in `measured_value`; never assumed pass.
2. Before/after uplift = after − before using the same measurement basis on both sides.
3. Test: grep/assert that `agent-enrichment.ts` contains no `"x-vercel-cache": "HIT"`, `ttfbMs: 22`, `edge;dur=22`, or `h3=":443"` literals in preview construction, and that an input without headers does not produce edge-cache/HTTP3/Brotli passes on the after preview.

---

## 4. Mobile Inspection & Responsive UI Spec

### 4.1 Mobile checks (target 12, suite `mobile_12`), local heuristics only

| # | Check id (suggested) | What it measures | Layer / engine |
|---|---|---|---|
| 1 | `mob-viewport-meta` | `<meta name="viewport">` with `width=device-width` | 1 / seo |
| 2 | `mob-viewport-zoom` | no `user-scalable=no` / `maximum-scale=1` (accessibility) | 7 / seo |
| 3 | `mob-tap-targets` | inline-sized links/buttons under 36-48 px; heuristic | 5 / aeo |
| 4 | `mob-font-legibility` | inline `font-size` < 12 px count | 5 / aeo |
| 5 | `mob-image-responsive` | `srcset`/`sizes`/responsive width on images | 1 / seo |
| 6 | `mob-lazy-images` | `loading="lazy"` on below-fold images | 1 / seo |
| 7 | `mob-horizontal-overflow` | fixed widths > viewport, `overflow-x` risks (heuristic on inline styles/attributes) | 1 / seo |
| 8 | `mob-cwv-ttfb` | measured mobile-UA TTFB (mobile fetch); not measured ⇒ `not_applicable` | 1 / seo |
| 9 | `mob-cwv-html-weight` | HTML byte weight budget | 1 / seo |
| 10 | `mob-cwv-script-weight` | inline/blocking script weight | 1 / seo |
| 11 | `mob-ua-parity-ratio` | mobile vs desktop UA HTML similarity (search/AI crawler mobile rendering parity) | 1 / aio |
| 12 | `mob-ua-viewport-parity` / `mob-ua-heading-parity` | mobile UA served same viewport + headings as desktop | 5 / aio |

(If the implementation merges 11/12 differently, the suite must still total the declared `MOBILE_CHECKPOINT_COUNT` and cover viewport, zoom, tap targets, font legibility, responsive images, overflow, mobile CWV heuristics and mobile/desktop bot parity.)

Mobile fetch: plain public GET with a mobile browser User-Agent and with representative crawler UAs; respect robots; timeouts recorded honestly.

### 4.2 Responsive UI

- `src/sections/titan/ClassicAuditTab.tsx` and `src/sections/titan/AgentEnrichmentTab.tsx`: single-column stacking below 640 px, wrapping button rows, horizontally scrollable tables (`overflow-x:auto`), tap targets ≥ 40 px, no fixed pixel widths that overflow 360 px.
- Standalone `client-report.html`: `<meta name="viewport" content="width=device-width, initial-scale=1">`, `@media (max-width:640px)` rules, readable at 360 px.
- Verify at 360×800 and 414×896 viewports (headless Chromium screenshot or manual inspection) and record evidence.

---

## 5. Client Deliverables Spec

### 5.1 PDF export (zero installs)

- CLI: after writing `client-report.html`, run the installed browser: `/usr/bin/chromium --headless --disable-gpu --no-pdf-header-footer --print-to-pdf=<out>/client-report.pdf file://<out>/client-report.html` (fallback `/usr/bin/google-chrome`), via `execFile` (no shell string), with a timeout. If no browser exists, report "PDF skipped" honestly and still emit HTML + SQL.
- Output `client-report.pdf` must be non-empty and start with `%PDF-`.
- UI: "Print / PDF" button calls `window.print()` on a print-styled view; standalone report has the same button (`no-print` hidden in print).
- Print CSS: `@media print` — light background, dark text, hide controls, `break-inside: avoid` on checkpoint cards, expand `<details>` content for print.

### 5.2 Interactive per-site HTML client dashboard (`client-report.html`)

Self-contained (inline CSS + JS, no CDN), per audited site:
1. Hero: site URL, generated timestamp, `***/100` + letter grade, checkpoint total, pass/warn/fail/N/A counts, mobile score.
2. 7-layer and 4-engine visual breakdown (score bars + grades).
3. Status filter buttons: All / Pass / Warn / Fail / N/A; optional suite/engine filter.
4. Search box over checkpoint id, suite, layer, evidence.
5. Expandable `<details>` per checkpoint: status, suite, source benchmark, layer, engine, measured value, deterministic goal, artifact target, remediation.
6. Mobile results section.
7. Global benchmark delta cards/table: client vs Cleveland Clinic and each top-3 site (§6).
8. Print / Save PDF button; mobile responsive.
9. All dynamic text HTML-escaped.

React tabs `ClassicAuditTab.tsx` and `AgentEnrichmentTab.tsx`: add status filters (at least pass/warn/fail, ideally + not_applicable) and download/export buttons for HTML report, PDF (print) and per-site SQL.

### 5.3 Per-site SQL export

- Emit `site-audit-results.sql` (spec name; the in-progress Antigravity build currently writes `site-results.sql` — either is acceptable if the receipt, UI download name and tests agree; prefer `site-audit-results.sql`), alongside the existing `bigquery-warehouse.sql` templates.
- Content: `CREATE TABLE IF NOT EXISTS` DDL + `INSERT INTO` rows for:
  - run metadata: audit id, site URL, generated_at, archetype, total checkpoints, graph sha256;
  - overall `/100` score, grade, mobile score, mobile parity ratio;
  - 7-layer rollups and 4-engine rollups;
  - benchmark deltas vs Cleveland Clinic and each top-3 site;
  - every checkpoint row (step, id, suite, source, layer, engine, status, score, weight, priority, measured value, goal, artifact).
- Escaping: single quotes doubled, NUL stripped; numbers emitted unquoted or `NULL`; no string concatenation of raw site content without escaping.
- Dialect: ANSI-ish SQL loadable by SQLite. Validate with Node 22 built-in `node:sqlite` (`DatabaseSync(':memory:')`, no install; `sqlite3` CLI is not installed on the tower) — execute the file and assert row counts equal the graph row count.
- No placeholder project ids in the per-site file.

---

## 6. Live Global Benchmark Reflection (Cleveland Clinic + Top 3 World-Class AI-Ready Sites)

### 6.1 Measurement

- Anchor: **Cleveland Clinic** (`clevelandclinic.org`; `my.clevelandclinic.org` is the live host). Josh calls it the "100 points perfect website"; the recorded baseline must be the **measured** score, never forced to 100. If measured < 100, record it and say so.
- Candidates for top 3: `stripe.com`, `cloudflare.com`, `vercel.com`, `mayoclinic.org`, or other top-rated global sites. Evaluate every candidate; select the best three by measured composite score; record the selection rationale and why excluded candidates were excluded.
- Fetch with plain public HTTP GETs (desktop UA + mobile UA), plus `/robots.txt`, `/sitemap.xml`, `/llms.txt`. Record `fetchedAt`, HTTP status, TTFB, bytes. Blocks, 403/404, timeouts ⇒ recorded honestly; never invent a baseline.
- Score each benchmark with the **same** unified pipeline used for client sites (same checkpoints, same grading), across traditional SEO **and** AI engines: `llms.txt` / `llms-full.txt`, JSON-LD structured data / entity graph, AI bot visibility in robots.txt (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended), Markdown/technical readiness, mobile parity. Record per-engine scores `seo`, `aeo`, `geo`, `aio`.
- Baselines may be stored as a pinned snapshot with timestamps (as in the in-progress `global-benchmarks.ts`) plus an optional refresh script; the snapshot must be reproducible from recorded evidence.

### 6.2 Reflection schema

For each benchmark `b` in {Cleveland Clinic, top3[0], top3[1], top3[2]}:

```
BenchmarkDeltaRow {
  id, name, url, role: "anchor" | "top3_global", fetchedAt,
  benchmarkScore, clientScore, scoreDelta = clientScore - benchmarkScore,
  seoDelta, aeoDelta, geoDelta, aioDelta,
  layerDeltas?: { layerId: 1..7, delta: number }[],   // required by this spec for the client report
  benchmarkMobileParity, clientMobileParity | null, mobileParityDelta | null,
  benchmarkTtfbMs, clientTtfbMs | null, ttfbDeltaMs | null
}
```

- Show deltas overall, per engine and per layer in the HTML report, PDF, SQL (`wra_benchmark_deltas`) and `AgentEnrichmentTab.tsx`. The in-progress `BenchmarkDeltaRow` has overall + engine + mobile parity + TTFB but **no per-layer deltas** — add them or justify omission in the receipt.
- Unmeasured client values ⇒ `null` displayed as "not measured".

---

## 7. Verification, Test Matrix & Handoff Gates

### 7.1 Commands (repo root)

| Gate | Command | Pass condition |
|---|---|---|
| Type check | `npm run check` (`tsc -b`) | exit 0 |
| Lint | `npm run lint` (`eslint .`) | exit 0 |
| Tests | `npm test -- --run` (`vitest run`) | all pass; quote files/tests counts |
| Build | `npm run build` | exit 0 |
| CLI smoke | `npx tsx scripts/enrich-site.ts <public url> --out-dir _agent-scratch/smoke-<ts>` | emits `client-report.html`, `client-report.pdf`, per-site SQL, `bigquery-warehouse.sql` |

### 7.2 Required new/updated tests

1. **Classic wiring:** CLI/enrichment graph has 0 classic rows with "requires full classic audit pass"; classic row statuses equal `auditHtmlOffline` statuses.
2. **Count:** `rows.length === UNIFIED_CHECKPOINT_COUNT` (≤ 200, target 200); suite counts 74/33/53/12/28; `cycleFree === true`; 16 CSV columns unchanged.
3. **No hardcoded edge values:** §3 test.
4. **Grading:** grade boundaries incl. 95 A+, 90 A, 65 C+, 40 D-, 39 F; same table across graph, HTML, SQL.
5. **Mobile:** each mobile check pass/warn/fail fixture; missing mobile fetch ⇒ honest `not_applicable`.
6. **SQL:** generated file executes in `node:sqlite` memory DB; row counts match; values containing quotes/newlines round-trip.
7. **HTML:** contains score + grade, filter buttons for pass/warn/fail/not_applicable, search input, one `<details>` per checkpoint, benchmark rows for Cleveland Clinic + 3, viewport meta, `@media print`; escaping of `<`, `&`, quotes.
8. **PDF:** CLI smoke PDF exists, non-empty, `%PDF-` header (may be a smoke check rather than unit test if spawning a browser in vitest is undesirable).
9. **Benchmarks:** schema fields present; deltas = client − benchmark; excluded candidates recorded; no baseline equals a hardcoded 100 without evidence.

### 7.3 Handoff gates

1. Builder (Antigravity, currently running) commits locally only on `enterprise-upgrade/web-ready-ag-dashboard`, `PUSH: n/a`; files `OPS/handoffs/2026-12-23-antigravity-web-ready-ag-200pt-mobile-pdf-global-benchmarks.md`.
2. **Independent audit** of that build against this spec by the other seat (Devin audits Antigravity's work per Josh's chain of command; Devin never audits its own build). Audit is read-only.
3. `qoder-cli` final gate. Push only after gate passes and Josh confirms.
4. If Josh decides Devin should build instead, Antigravity's run must finish or be stopped first (anti-collision), then the staged Devin build order may be dropped.

### 7.4 Hard stops

- No push, force-push, deploy, amend/rebase/reset.
- No installs, dependency updates, or sudo.
- No paid/external APIs, MCP connectors, keys or credentials; no secrets in files.
- No fabricated scores or baselines; no self-approval.
- No outbound contact with site owners or prospects.
