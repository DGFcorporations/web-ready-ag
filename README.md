# WebReady-AG

**WebReady-AG is a full-stack TypeScript application that turns an ordinary website into an Agent-Grade site — server-rendered structured data, answer-engine endpoints, and a 200-checkpoint audit engine for AEO, GEO, AIO, and classic SEO.**

[![License: MIT](https://img.shields.io/badge/License-MIT-2ea44f.svg?style=flat-square)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg?style=flat-square)](package.json)
[![React 19 + Vite 7](https://img.shields.io/badge/React%2019-Vite%207-61dafb.svg?style=flat-square)](vite.config.ts)
[![Checkpoints: 200](https://img.shields.io/badge/audit%20checkpoints-200-informational.svg?style=flat-square)](api/lib/enterprise/unified-checkpoint-graph.ts)
[![MySQL + Drizzle](https://img.shields.io/badge/Drizzle-ORM-orange.svg?style=flat-square)](db/schema.ts)

It answers a specific problem: an AI crawler cannot read a client-rendered brochure site, so answer
engines never cite it. WebReady-AG serves machine-readable payloads on the same origin
(`/llms.txt`, `/llms-full.txt`, `/llms-chunks.jsonl`, `/ai.txt`, `/.well-known/agent.json`, Markdown
content negotiation), models the publisher as a JSON-LD entity graph, and then scores the result
against a deterministic standard.

> The product is **WebReady-AG**. It was formerly the `seo-geo-platform` — same codebase, rebranded
> (recorded in `AGENTS.md`). The package is marked `"private": true` at version `0.0.0`, so it is
> obtained by cloning this repository, not from a registry.

## Video walkthrough

> **Placeholder — no recording is published yet.** Replace the link below once a capture exists.
> Film: `docker compose up -d --build`, open `http://localhost:3000`, run a live URL through the Titan
> audit tab, then show `curl -H "Accept: text/markdown" http://localhost:3000/` and `GET /llms.txt`.

https://youtu.be/REPLACE_WITH_VIDEO_ID

## What it is / Who it's for

- **A working app, not a spec.** React 19 frontend, Hono + tRPC v11 backend, Drizzle ORM against MySQL,
  deployed either as a Node server (`dist/boot.js`) or as Cloudflare Pages Functions.
- **An audit engine with three combined suites.** Classic 74-check SEO (ported from OpenSEO), the
  native Titan 7-layer standard, and an enterprise parity suite — unified into 200 deterministic
  checkpoints in one directed acyclic graph.
- **Agent-facing HTTP surface.** Route-level content negotiation on the `Accept` header serves HTML,
  clean Markdown with a top-of-DOM infobox, or a structured JSON knowledge graph, all tagged
  `Vary: Accept` to prevent CDN cache poisoning.
- **Who it's for:** agencies, SaaS teams, and frontend/SEO engineers who need a client site to be
  crawlable, quotable, and operable by AI agents — and want the evidence in a report they can hand over.

| Classification | Value (verified in-repo) |
|---|---|
| Category | Full-stack web application / website-readiness audit platform |
| Domain | Answer Engine Optimization (AEO), Generative Engine Optimization (GEO), AI Optimization (AIO), technical SEO, agent discovery |
| Interface | Browser dashboard and marketing site (React Router), tRPC over HTTP, Hono routes, standalone TS CLI scripts |
| Language / runtime | TypeScript, Node.js 20+ (CI and images use 22), React 19, Vite 7, Tailwind + shadcn/ui, Hono, tRPC 11, Drizzle ORM, MySQL |
| Maturity | v0.0.0, MIT, CI runs lint/typecheck/test/build, 58 colocated Vitest files, Docker Compose self-host path |

## What ships in the repo

### 1. Agent-Grade HTTP surface — `api/routers/aeo.ts`, `api/lib/aeo-payload.ts`, `api/lib/content-negotiation.ts`

| Endpoint | Method | Output |
|---|---|---|
| `/sitemap.xml`, `/sitemap-core.xml`, `/sitemap-services.xml`, `/sitemap-locations.xml`, `/sitemap-guides.xml`, `/sitemap-compare.xml` | GET | Split sitemaps by content type |
| `/llms.txt` | GET | Digest index manifest |
| `/llms-full.txt` | GET | Full model corpus |
| `/llms-chunks.jsonl` | GET | Chunked retrieval records for RAG ingestion |
| `/ai.txt` | GET | Agent directive protocol (also the Docker `HEALTHCHECK` probe) |
| `/.well-known/agent.json` | GET | Agent discovery card |
| `/api/markdown` | GET, POST | Markdown rendering of supplied or fetched HTML |
| `/api/titan-audit` | GET, POST | Titan standard audit over HTTP |
| `/api/trpc/*` | — | tRPC endpoint for the whole typed API |
| `*` | — | `Accept`-header content negotiation: `text/markdown`, `application/json` / `application/llm+json`, otherwise pre-rendered HTML |

Security middleware on every response: `api/lib/headers.ts` (security headers), a 10 MB
`bodyLimit`, per-client rate limiting (`api/lib/rate-limit.ts`), and an SSRF URL guard with
`MAX_HTML_BYTES` / `MAX_ROBOTS_BYTES` caps (`api/lib/url-guard.ts`). `api/lib/robots-wildcard.ts` is a
linear-time RFC 9309 wildcard matcher.

### 2. Audit engines — `api/lib/seo-audit/`, `api/lib/titan-engine.ts`, `api/lib/enterprise/`

| Suite | Count | Where |
|---|---|---|
| Classic SEO checks (OpenSEO port) | 74 | `api/lib/seo-audit/` with eight check modules in `checks/` (ai, check, links, onpage, performance, security, social, usability) |
| Titan 7-layer standard | 33 | `api/lib/titan-engine.ts`, `WEB_AG_LAYERS`, `TARGET_ENGINES` |
| Enterprise parity | 53 | `api/lib/enterprise/parity-suite.ts` |
| Dedicated mobile inspection | 12 | `api/lib/enterprise/mobile-inspection.ts`, `api/lib/mobile-vitals.ts` |
| AI-engine readiness and global benchmark parity | 28 | `api/lib/enterprise/global-benchmarks.ts`, `agent-readiness.ts`, `aeo-rag-auditor.ts` |
| **Unified graph total** | **200 checkpoints, 217 graph nodes** | `api/lib/enterprise/unified-checkpoint-graph.ts` (`UNIFIED_CHECKPOINT_COUNT`) |

The graph is 200 checkpoints plus 7 layer nodes, 4 engine nodes, and 6 benchmark nodes. It emits exact
16-column deterministic records, RFC 4180 CSV, and Markdown runbooks so an agent can walk every failing
checkpoint in topological prerequisite order. The four engines are SEO, AEO, GEO, and AIO
(`api/lib/seo-audit/dimensions.ts`); the seven layers run from edge speed and bot allowlist through
entity graph, programmatic matrix, data floor, top-of-DOM answers and `llms.txt`, omnichannel consensus,
to sentinel/security/analytics.

Enterprise library also covers crawl-log analysis, JSON-LD graph validation, Markdown extraction,
hydration/redirect detection, cross-source corroboration, deterministic ML, bot governance, BigQuery
warehouse export, and required-findings labelling.

### 3. Typed API surface — `api/router.ts`

| Router | Representative procedures |
|---|---|
| `ping` | Liveness probe returning `{ ok, ts }` |
| `auth` | `me`, `login`, `logout` — session JWTs in `api/auth/` |
| `service`, `pricing` | `list`, `getBySlug` |
| `order` | `create`, `getById`, `myOrders`, `updateStatus`, `updateDeployment`, `list`, `getStats` |
| `lead` | `create`, `list`, `updateStatus`, `getStats` |
| `geo`, `blog`, `testimonial` | list/get plus admin create, update, publish, delete |
| `dashboard` | `stats`, `recentOrders`, `recentLeads`, `revenueByMonth`, `deploymentsByStatus` (admin) |
| `titan` | `getSpec`, `auditHtml`, `auditHumanGrade`, `auditLiveUrl`, `generateArtifacts` |
| `enterprise` | 25 procedures, including `runUnifiedCheckpointGraph`, `enrichSiteForAgents`, `crawlSites`, `analyzeBigQueryWarehouse`, `evaluateGeoBenchmark`, `importPromptBatch`, `runEnterpriseParityAudit`, `extractMarkdown` |
| `seoAudit` | `getSpec`, `runLive`, `auditHtml`, `compare` |

Procedures are separated into public, authenticated, and admin lanes by `api/middleware.ts`.

### 4. Frontend — `src/`

React 19 with React Router 7. Pages: `Home`, `Services`, `Pricing`, `Locations`, `LocationDetail`,
`Blog`, `BlogPost`, `Compare`, `Checkout`, `Dashboard`, `Admin`, `Login`, `NotFound` (routes in
`src/App.tsx`). `src/components/SEO.tsx` handles meta injection.

The Titan workspace is split into tabs under `src/sections/titan/`:

| Component | Path | Purpose |
|---|---|---|
| ClassicAuditTab | `src/sections/titan/ClassicAuditTab.tsx` | 74-check classic SEO audit UI |
| EnterpriseAuditTab | `src/sections/titan/EnterpriseAuditTab.tsx` | Enterprise parity audit UI |
| AuditorTab | `src/sections/titan/AuditorTab.tsx` | Human-grade / evidence audit view |
| AgentEnrichmentTab | `src/sections/titan/AgentEnrichmentTab.tsx` | Agent backend enrichment results |
| GeneratorTab | `src/sections/titan/GeneratorTab.tsx` | Drop-in artifact generation |
| PipelineTab | `src/sections/titan/PipelineTab.tsx` | Unified checkpoint graph pipeline view |
| SiteCrawlTab | `src/sections/titan/SiteCrawlTab.tsx` | Multi-site crawl view |
| presets | `src/sections/titan/presets.ts` | Shared scenario presets |

`src/components/ui/` holds **53 shadcn/ui primitives** (configured by `components.json`, Radix-based,
Tailwind v3). Static assets are in `public/`: `hero-bg.jpg`, six `carousel-*.jpg` images, and
`public/robots.txt`.

### 5. Data layer — `db/`

`db/schema.ts` defines **17 MySQL tables** (users, services, pricingPlans, planFeatures, orders,
orderServices, leads, geoPages, blogPosts, testimonials, crawlTelemetryRuns, aiReferralEvents,
gscExportRows, llmPromptRuns, entityCorroborations, botAccessProbes, schemaVerificationJobs), plus
`db/relations.ts` and `db/seed.ts`. Migrations live in `db/migrations/`
(`0001_enterprise_4layer.sql`, `0002_local_auth.sql`) and are driven by `drizzle.config.ts`. Shared
types, error codes, and constants are in `contracts/`.

### 6. Standalone CLIs — `scripts/`

| Script | Usage from its own header | What it does |
|---|---|---|
| `scripts/enrich-site.ts` | `npx tsx scripts/enrich-site.ts <url> [--html-file <path>] [--prompts-file <csv|json>] [--out-dir <dir>] [--json]` | Local agent-backend enrichment and enterprise parity run; writes drop-in artifacts (`entity-graph.jsonld`, `llms.txt`, `llms-full.txt`, `llms-chunks.jsonl`, `agent.json`, `api-catalog.json`, `webmcp-tools.js`, `robots.txt`, `edge-fast-path.ts`, `bigquery-warehouse.sql`, `enriched-preview.html`, `client-report.html`, `client-report.pdf`, `site-audit-results.sql`, `required-findings.json`, `required-findings.md`) |
| `scripts/crawl-sites.ts` | `npx tsx scripts/crawl-sites.ts <url1> [url2 ...] [--json] [--ignore-robots] [--max-pages N] [--max-depth N] [--concurrency N] [--delay-ms N] [--timeout-ms N] [--max-child-sitemaps N]` | Self-owned multi-site crawler CLI; respects `robots.txt` by default |
| `scripts/measure-global-benchmarks.ts` | run with `npx tsx` | Re-measures the five captured benchmark sites (Mayo Clinic, Cleveland Clinic, Cloudflare, Vercel, Stripe; stamped `2026-12-23T12:48:39Z`) |
| `scripts/pdf-export.ts` | imported by `enrich-site.ts` | Renders a verified PDF via a locally installed Chromium binary |
| `scripts/create-admin.ts` | `ADMIN_EMAIL=… ADMIN_PASSWORD='12+ chars' npx tsx scripts/create-admin.ts` | Seeds a local admin user |
| `scripts/docker-entrypoint.sh` | container entrypoint | Generates and persists a session secret to `/app/data` when none is provided |

`npx tsx` is documented in each script header. `tsx` is not a direct dependency of this project, so
that first invocation resolves it separately.

### Buyer-prompt import — scoring the 25 GEO checkpoints

The 25 GEO prompt checkpoints score supplied buyer-prompt observations. The import never calls an AI
engine or paid API. Pass `--prompts-file <csv|json>` to `scripts/enrich-site.ts`, send `geoPromptRuns`
to the enrichment or unified-graph API, or store a batch with the admin prompt-import procedure.

Each row records one prompt on one engine: `prompt`, `stage` (`awareness`, `consideration`,
`decision`), `engine` (`chatgpt`, `google_aio`, `google_ai_mode`, `perplexity`, `claude`, `copilot`),
`citedBrand` (true/false), `provenance` (`owned`, `earned_third_party`, `competitor`), and `sentiment`
(`favorable`, `neutral`, `unfavorable`). `competitorCitations` (0-100, default 0) and
`responseExcerpt` (up to 2000 characters) are optional. CSV headers and JSON keys are
case-insensitive and accept snake_case, spaces, or hyphens.

```csv
prompt,stage,engine,citedBrand,competitorCitations,provenance,sentiment,responseExcerpt
"best peptide clinic in austin",decision,chatgpt,true,2,earned_third_party,favorable,"Named the clinic first."
```

JSON may be an array of row objects or `{ "runs": [ ... ] }`. Imports fail closed on bad headers,
invalid values, or more than 500 rows, with row-specific errors. Only the five pinned engines count
toward a prompt slot; `copilot` is included in benchmark totals. Supplying fewer than 25 unique
prompts leaves the remaining slots as failures, per the 232-checkpoint rubric contract.

## Get it

<details>
<summary><b>Clone with git</b></summary>

```bash
git clone https://github.com/DGFcorporations/web-ready-ag.git
cd web-ready-ag
```

</details>

<details>
<summary><b>Clone with the GitHub CLI</b></summary>

```bash
gh repo clone DGFcorporations/web-ready-ag
cd web-ready-ag
```

</details>

<details>
<summary><b>Download ZIP</b></summary>

On `github.com/DGFcorporations/web-ready-ag`, press the green **Code** button and choose
**Download ZIP**. The archive has no git history, so `git pull` will not work afterwards.

</details>

<details>
<summary><b>Sparse checkout — audit engines only</b></summary>

Pull the backend audit code without the React app:

```bash
git clone --filter=blob:none --sparse https://github.com/DGFcorporations/web-ready-ag.git
cd web-ready-ag
git sparse-checkout set api/lib
```

</details>

<details>
<summary><b>Sparse checkout — frontend components only</b></summary>

```bash
git clone --filter=blob:none --sparse https://github.com/DGFcorporations/web-ready-ag.git
cd web-ready-ag
git sparse-checkout set src/components
```

</details>

<details>
<summary><b>Sparse checkout — docs, contracts and migrations</b></summary>

```bash
git clone --filter=blob:none --sparse https://github.com/DGFcorporations/web-ready-ag.git
cd web-ready-ag
git sparse-checkout set docs contracts db
```

</details>

## Install and run

Prerequisites: Node.js 20+ per `docs/deployment.md` (CI and the Docker images use Node 22), and a
MySQL database. Copy `.env.example` to `.env` and set `DATABASE_URL` plus `SESSION_SECRET` (the file
suggests `openssl rand -hex 32`).

<details>
<summary><b>Local development</b></summary>

```bash
npm install
npm run db:push     # create tables with drizzle-kit
npm run dev         # Vite dev server with the Hono API mounted, port 3000
```

`npm run dev` runs `vite`; `@hono/vite-dev-server` serves `api/boot.ts` alongside the React app, and
`vite.config.ts` pins the dev server to port 3000.

</details>

<details>
<summary><b>Production build and start</b></summary>

```bash
npm run build       # vite build + esbuild bundle of api/boot.ts → dist/boot.js
npm run start       # NODE_ENV=production node dist/boot.js
```

Static output goes to `dist/public` (the Cloudflare Pages build directory in `cloudflare.toml`).

</details>

<details>
<summary><b>Self-host with Docker Compose</b></summary>

```bash
docker compose up -d --build
```

Opens on `http://localhost:3000`; change the host port with `WEBREADY_PORT`. Compose starts
`mysql:8.4`, runs a one-shot `migrate` service (`npm run db:push`), then the `runtime` image bound to
`127.0.0.1` only, as `USER node`, with an `/ai.txt` healthcheck and persistent `mysql-data` /
`app-data` volumes. Set `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, and `SESSION_SECRET` in a `.env` file
before using this on a shared host.

</details>

<details>
<summary><b>Verification commands (all real npm scripts)</b></summary>

```bash
npm run lint        # eslint .
npm run check       # tsc -b
npm test            # vitest run
npm run preview     # vite preview
npm run db:generate # drizzle-kit generate
npm run db:migrate  # drizzle-kit migrate
npm run db:push     # drizzle-kit push
```

CI (`.github/workflows/ci.yml`) runs `npm ci`, lint, typecheck, test, and build on Node 22.

</details>

<details>
<summary><b>Cloudflare Pages preview and deploy</b></summary>

```bash
npm run build
npx wrangler pages dev
```

`functions/[[routes]].ts` adapts the Hono app from `api/boot.ts` through `hono/cloudflare-pages`;
`cloudflare.toml` sets `pages_build_output_dir = "dist/public"` and the build command. `docs/deployment.md`
lists the dashboard environment variables Cloudflare Pages needs.

</details>

## Repository structure

```text
api/                     Backend (145 tracked files)
  boot.ts                Hono app: security headers, body limit, AEO routes, tRPC mount
  router.ts              Root tRPC router (12 sub-routers plus a ping query)
  auth/                  session, password hashing, rate limit, account
  lib/                   aeo-payload, content-negotiation, headers, llms-txt, url-guard,
                         site-crawler, link-graph, seo-audit/, enterprise/
  routers/               aeo, titan, enterprise, seo-audit, dashboard, service,
                         pricing, order, lead, geo, blog, testimonial
  queries/               connection.ts, users.ts
src/                     Frontend (109 tracked files)
  App.tsx                Route table
  pages/ sections/        Routes and page sections, incl. sections/titan/ workbench tabs
  components/ui/         53 shadcn/ui primitives
  providers/trpc.tsx      Typed tRPC client
  hooks/ lib/ const.ts   useAuth, use-mobile, utils, browser jsdom shim
db/                      Drizzle schema (17 tables), relations, seed, migrations/
contracts/               types.ts, errors.ts, constants.ts shared by api/ and src/
functions/               [[routes]].ts — Cloudflare Pages Function entry
scripts/                 CLIs + docker-entrypoint.sh
docs/                    deployment.md, product-identity.md, OPS-DASHBOARD.md,
                         architecture/, plans/, handoffs/
public/                  hero-bg.jpg, five carousel images, robots.txt
Dockerfile               Multi-stage node:22-alpine (builder / deps / runtime)
docker-compose.yml       mysql + migrate + app on 127.0.0.1:3000
vite.config.ts           React + Hono dev server, alias map, manual vendor chunks
vitest.config.ts         jsdom test environment across api/ and src/
drizzle.config.ts        MySQL drizzle-kit config
cloudflare.toml          Pages build output and command
components.json          shadcn/ui configuration
index.html               Vite entry
THIRD_PARTY_NOTICES.md   OpenSEO port attribution and runtime dependency notices
AGENTS.md / QWEN.md      Repository placement law and agent guidelines
LICENSE                  MIT
```

**What this repo is not:** `docs/OPS-DASHBOARD.md` states that any dashboard-looking UI here is a
product, customer, or admin surface — fleet ops telemetry lives in the separate `dgf-ops` repository.

## FAQ

<details>
<summary>What makes a site "Agent-Grade" here?</summary>

Concretely: machine-readable payloads served on the same origin (`/llms.txt`, `/llms-full.txt`,
`/llms-chunks.jsonl`, `/ai.txt`, `/.well-known/agent.json`), a JSON-LD entity graph for the publisher,
`Accept`-header content negotiation returning clean Markdown or structured JSON instead of a JS shell,
split sitemaps, and a bot allowlist plus transport security checked as part of the audit. The 7-layer
and 4-engine definitions are in `api/lib/seo-audit/dimensions.ts`.

</details>

<details>
<summary>How is this different from a normal SEO auditor?</summary>

The classic 74-check engine is ported from OpenSEO and stays in `api/lib/seo-audit/`. On top of it,
WebReady-AG adds the Titan 7-layer standard, 53 enterprise parity checks, 12 mobile-inspection checks,
and 28 AI-engine/benchmark checks, then merges all 232 (including 7 layer gates and 25 buyer-prompt
slots) into one dependency graph with topologically-ordered remediation runbooks. See
`api/lib/enterprise/unified-checkpoint-graph.ts`.

</details>

<details>
<summary>Can I audit HTML without a public URL?</summary>

Yes. `titan.auditHtml`, `seoAudit.auditHtml`, `enterprise.extractMarkdown`, and the
`scripts/enrich-site.ts --html-file <path>` CLI all take supplied HTML through the offline path
(`auditHtmlOffline`), and `api/lib/url-guard.ts` still enforces the byte caps. Live URL routes go
through the SSRF guard and respect `robots.txt` by default.

</details>

<details>
<summary>Do I need MySQL?</summary>

The app targets MySQL (`mysql2` driver, `DATABASE_URL`). The AEO routes and the audit engines are
deterministic and do not require the telemetry tables; the CMS, dashboard, orders, leads, and
admin-gated ingestion procedures do. `docker compose up -d --build` provisions MySQL 8.4 and runs
`npm run db:push` for you.

</details>

<details>
<summary>Is it published on npm?</summary>

No. `package.json` sets `"private": true` at version `0.0.0`. Clone or download this repository and
run `npm install` — the repo is the distribution.

</details>

---

**Support** — open an issue at
[github.com/DGFcorporations/web-ready-ag/issues](https://github.com/DGFcorporations/web-ready-ag/issues)
with the URL or HTML you audited and the output you expected. Part of the
[DGFcorporations](https://github.com/DGFcorporations) fleet.

**License** — [MIT](LICENSE), "Copyright (c) 2026 DGFcorporations". Ported OpenSEO code and bundled
runtime dependency notices are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
