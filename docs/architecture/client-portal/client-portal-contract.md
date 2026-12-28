# Subsystem Contract: WebReady-AG Hosted Client Visibility Portal

- **Status:** `IMPLEMENTED` (owner directive `1A`, 2026-12-27; all 4 repo gates + ML & Cost gate green)
- **Target Repo:** `/home/chandler/Dev/repos/web-ready-ag`
- **Owner Scope:** Multi-tenant, privacy-locked client portal for local clients to inspect their persisted WebReady-AG unified-rubric scores, historical trends, 4-engine / 7-layer / mobile / global-benchmark breakdowns, interactive remediation checklist, and one-click HTML / Print-PDF / Per-Site SQL downloads.

---

## 0. Phase 1 Exploration Findings (7-Vector Diagnostic)

- **Architecture & Role:** Reuses existing Hono + tRPC (`authedQuery` / `adminQuery`), Drizzle MySQL schema, `enrichSiteForAgents`, `renderClientReportHtml`, and `generatePerSiteSql` (Ponytail Rung 2–3, zero new npm packages). Adds 3 normalized tables (`client_domains`, `client_audit_snapshots`, `client_remediation_items`), 1 tRPC router (`clientPortal`), and 1 dedicated portal page (`/portal` and `/portal/:token`).
- **Edge Cases:** (1) Client with 0 assigned domains or 0 saved snapshots renders an honest empty state, never fabricated scores; (2) revoked or invalid share tokens return `NOT_FOUND` without disclosing whether a domain exists; (3) client-initiated live re-scans are restricted strictly to the client's assigned domain URL (never arbitrary URLs) and rate-limited by `defaultLiveAuditGuard`.
- **Invariants:** (1) Strict tenant isolation: a non-admin user may ONLY read/update domains, snapshots, and remediation items where `client_domains.user_id === ctx.user.id`; (2) share tokens are stored ONLY as SHA-256 digests (`share_token_hash`), never plaintext; (3) every portal page and shared link emits `noindex, nofollow` and `Cache-Control: private, no-store` so zero client/prospect data is ever indexed or cached publicly.
- **Future Scalability:** Snapshots store compact summary JSON + pre-rendered HTML/SQL per audit run; index on `(client_domain_id, created_at)` keeps trend queries O(log N) across thousands of client runs; Cloudflare Hyperdrive connection pooling supported alongside `DATABASE_URL`.
- **Failure Modes:** If DB is unreachable or a live re-scan fetch fails, procedures fail closed with explicit tRPC error codes (`INTERNAL_SERVER_ERROR` / `BAD_GATEWAY`) and never write partial or fabricated scores.
- **Neighbor Interactions (2nd Invocation Paths):** `api/boot.ts` serves `/api/trpc/*` and SPA routes; `src/pages/Dashboard.tsx` links signed-in clients directly into `/portal` while keeping internal agency telemetry admin-gated; `src/components/SEO.tsx` manages `<meta name="robots">` dynamically.
- **Six-Month Sanity:** Zero new dependencies, zero external paid APIs, full unit + UI test coverage across tenant isolation, token hashing/revocation, and portal rendering.

---

## 1. Strict Prohibitions ("NEVER" Rules)

- Must NEVER expose another client's domain, audit snapshot, email, or remediation items to an authenticated non-admin user (`FORBIDDEN` on any mismatch).
- Must NEVER store plaintext share tokens in the database (SHA-256 hash only).
- Must NEVER allow search engines or public CDN caches to index `/portal` or `/portal/:token` (`noindex, nofollow` + `private, no-store`).
- Must NEVER allow clients to pass arbitrary external URLs to `requestRescan` (must resolve strictly from `client_domains.domain`).
- Must NEVER call paid external APIs (Semrush, Ahrefs, BigQuery, Vercel).

---

## 2. File Blast Radius (`[MODIFY]` / `[NEW]`)

### Database & Hosting Layer
- `[MODIFY]` `db/schema.ts` — Add `clientDomains`, `clientAuditSnapshots`, `clientRemediationItems`.
- `[MODIFY]` `db/relations.ts` — Add Drizzle relations for client portal tables.
- `[NEW]` `db/migrations/0003_client_portal.sql` — Numbered idempotent SQL migration.
- `[MODIFY]` `api/queries/connection.ts` — Support Cloudflare Hyperdrive connection string fallback alongside `DATABASE_URL`.
- `[MODIFY]` `cloudflare.toml` — Add `nodejs_compat` compatibility flag and documented Hyperdrive binding template.

### Backend API & Security
- `[NEW]` `api/routers/client-portal-router.ts` — Tenant-isolated client portal tRPC procedures (`assignDomain`, `saveOfflineSnapshot`, `runAndSaveAudit`, `rotateShareToken`, `revokeShareToken`, `myDomains`, `domainOverview`, `downloadReport`, `updateRemediationStatus`, `requestRescan`, `getSharedPortal`).
- `[NEW]` `api/routers/client-portal-router.test.ts` — Unit tests covering tenant isolation, cross-tenant `FORBIDDEN`, SHA-256 token hashing/revocation, snapshot persistence, and remediation updates.
- `[MODIFY]` `api/router.ts` — Wire `clientPortal: clientPortalRouter`.
- `[MODIFY]` `api/boot.ts` — Enforce `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store` on `/portal*` and `/api/trpc/clientPortal.*`.

### Frontend Client Portal
- `[MODIFY]` `src/components/SEO.tsx` — Add optional `noindex?: boolean` prop to emit `<meta name="robots" content="noindex, nofollow">`.
- `[NEW]` `src/pages/ClientPortal.tsx` — Clean, client-facing interactive unified-rubric scorecard, score trend timeline, 4-engine/7-layer/mobile/benchmark views, remediation tracker, and one-click HTML/PDF/SQL downloads.
- `[NEW]` `src/pages/ClientPortal.test.tsx` — UI tests for authenticated client view, shared token view, status filtering, and noindex enforcement.
- `[MODIFY]` `src/App.tsx` — Register `/portal` and `/portal/:token` routes.
- `[MODIFY]` `src/pages/Dashboard.tsx` — Add direct "Open Client Visibility Portal" entry card for signed-in users.

---

## 3. Deterministic ML & Cost

- **Baseline:** 0 persisted per-client unified-rubric portal snapshots, 0 tenant-isolated client views, and $0.00 external API cost per audit.
- **ML seam:** `None` for portal persistence, tenant authorization, remediation tracking, or report rendering — all portal logic is 100% deterministic CRUD + rule-based scoring. Underlying unified-rubric audits retain WebReady-AG's already-pinned shadow linear classifier (`archetype-linear-v1`, shadow-only, zero LLM calls).
- **Determinism:** Every saved snapshot stores the exact deterministic unified-rubric `graph_sha256` fingerprint, scores, and remediation rows with zero randomness and byte-for-byte repeatable HTML/SQL exports.
- **Data & eval:** Verified via unit and UI tests covering tenant isolation, token hashing/revocation, remediation state transitions, and full 4-gate verification (`npm run check`, `npm run lint`, `npm test`, `npm run build`).
- **Cost target & measurement:** **$0.00 per audit and $0.00 per portal render** (0 LLM calls, 0 external paid API calls; runs within standard Cloudflare Pages + Hyperdrive/MySQL hosting).
- **Fallback:** If the live portal database is unavailable, `scripts/enrich-site.ts` continues to generate identical standalone offline HTML/PDF/SQL bundles with zero data loss.
- **Status:** `IMPLEMENTED` — all 4 verification gates green (56/56 test files, 419/419 tests); ready for release gate.
