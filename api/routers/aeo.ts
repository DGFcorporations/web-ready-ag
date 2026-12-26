import { createHash } from "node:crypto";
import { Hono } from "hono";
import { getDb } from "../queries/connection";
import {
  WEB_AG_LAYERS,
  TARGET_ENGINES,
  buildCanonicalRobotsTxt,
  auditHtmlAgainstTitanStandard,
} from "../lib/titan-engine";
import { injectMeta, resolveRouteMeta } from "../lib/html-inject";
import { WIKIDATA_ENTITIES } from "../lib/json-ld";
import { mdLink, buildKeyPagesSection } from "../lib/llms-txt";
import {
  MAX_HTML_BYTES,
  MAX_ROBOTS_BYTES,
  safeFetchText,
  validatePublicAuditUrl,
} from "../lib/url-guard";
import {
  extractCleanMarkdown,
  UNIFIED_CHECKPOINT_COUNT,
} from "../lib/enterprise";
import { defaultLiveAuditGuard, extractClientKey } from "../lib/rate-limit";

import { SITE_RELEASE_DATE } from "../lib/compare-catalog";

const SITE_URL = "https://web-ready.ag";
const MAX_URL_LENGTH = 2048;

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function applyFastCrawlHeaders(c: { header: (k: string, v: string) => void }, bodyText: string): string {
  const etag = `"${sha256Hex(bodyText).slice(0, 24)}"`;
  c.header("ETag", etag);
  c.header("Cache-Control", "public, max-age=300, stale-while-revalidate=86400");
  c.header(
    "Link",
    `</llms.txt>; rel="llms-txt", </llms-chunks.jsonl>; rel="alternate"; type="application/jsonl", </.well-known/agent.json>; rel="agent-card"`,
  );
  return etag;
}

const aeoRouter = new Hono();

async function safeDbQuery<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

function safeParseFeatures(features: unknown): string[] {
  if (Array.isArray(features)) return features.filter((v): v is string => typeof v === "string");
  if (typeof features === "string") {
    try {
      const parsed = JSON.parse(features);
      if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === "string");
    } catch {
      return [];
    }
  }
  return [];
}

function formatLastmod(input?: Date | string | null): string {
  if (input) {
    const parsed = input instanceof Date ? input : new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return SITE_RELEASE_DATE;
}

function renderUrlsetXml(
  urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }>,
): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>`;
}

// Dynamic Segmented Sitemap Index
aeoRouter.get("/sitemap.xml", async (c) => {
  const [geoPages, blogPosts] = await Promise.all([
    safeDbQuery(
      () => getDb().query.geoPages.findMany({ where: (geo, { eq }) => eq(geo.isActive, true) }),
      [],
    ),
    safeDbQuery(
      () => getDb().query.blogPosts.findMany({ where: (post, { eq }) => eq(post.isPublished, true) }),
      [],
    ),
  ]);

  const today = formatLastmod();
  const latestGeo = geoPages.reduce((latest, p) => {
    const candidate = formatLastmod(
      (p as { updatedAt?: Date | string | null; createdAt?: Date | string | null }).updatedAt ??
        (p as { createdAt?: Date | string | null }).createdAt,
    );
    return candidate > latest ? candidate : latest;
  }, today);

  const latestGuide = blogPosts.reduce((latest, p) => {
    const candidate = formatLastmod(
      (p as { updatedAt?: Date | string | null; publishedAt?: Date | string | null }).updatedAt ??
        p.publishedAt,
    );
    return candidate > latest ? candidate : latest;
  }, today);

  const segments = [
    { loc: `${SITE_URL}/sitemap-core.xml`, lastmod: today },
    { loc: `${SITE_URL}/sitemap-services.xml`, lastmod: today },
    { loc: `${SITE_URL}/sitemap-locations.xml`, lastmod: latestGeo },
    { loc: `${SITE_URL}/sitemap-guides.xml`, lastmod: latestGuide },
    { loc: `${SITE_URL}/sitemap-compare.xml`, lastmod: today },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${segments
  .map(
    (s) => `  <sitemap>
    <loc>${s.loc}</loc>
    <lastmod>${s.lastmod}</lastmod>
  </sitemap>`,
  )
  .join("\n")}
</sitemapindex>`;

  c.header("Content-Type", "application/xml");
  return c.body(xml);
});

aeoRouter.get("/sitemap-core.xml", (c) => {
  const today = formatLastmod();
  c.header("Content-Type", "application/xml");
  return c.body(
    renderUrlsetXml([
      { loc: `${SITE_URL}/`, lastmod: today, changefreq: "weekly", priority: "1.0" },
      { loc: `${SITE_URL}/pricing`, lastmod: today, changefreq: "weekly", priority: "0.9" },
      { loc: `${SITE_URL}/locations`, lastmod: today, changefreq: "weekly", priority: "0.8" },
      { loc: `${SITE_URL}/blog`, lastmod: today, changefreq: "weekly", priority: "0.8" },
    ]),
  );
});

aeoRouter.get("/sitemap-services.xml", async (c) => {
  const services = await safeDbQuery(
    () =>
      getDb().query.services.findMany({
        where: (svc, { eq }) => eq(svc.isActive, true),
        orderBy: (svc, { asc }) => [asc(svc.sortOrder)],
      }),
    [],
  );
  const today = formatLastmod();
  const latestServiceDate = services.reduce((latest, svc) => {
    const candidate = formatLastmod(
      (svc as { updatedAt?: Date | string | null; createdAt?: Date | string | null }).updatedAt ??
        (svc as { createdAt?: Date | string | null }).createdAt,
    );
    return candidate > latest ? candidate : latest;
  }, today);
  const urls = [
    { loc: `${SITE_URL}/services`, lastmod: latestServiceDate, changefreq: "weekly", priority: "0.9" },
  ];
  c.header("Content-Type", "application/xml");
  return c.body(renderUrlsetXml(urls));
});

aeoRouter.get("/sitemap-locations.xml", async (c) => {
  const geoPages = await safeDbQuery(
    () => getDb().query.geoPages.findMany({ where: (geo, { eq }) => eq(geo.isActive, true) }),
    [],
  );
  const urls = geoPages.map((page) => ({
    loc: `${SITE_URL}/locations/${page.slug}`,
    lastmod: formatLastmod(
      (page as { updatedAt?: Date | string | null; createdAt?: Date | string | null }).updatedAt ??
        (page as { createdAt?: Date | string | null }).createdAt,
    ),
    changefreq: "monthly",
    priority: "0.8",
  }));
  c.header("Content-Type", "application/xml");
  return c.body(renderUrlsetXml(urls));
});

aeoRouter.get("/sitemap-guides.xml", async (c) => {
  const blogPosts = await safeDbQuery(
    () => getDb().query.blogPosts.findMany({ where: (post, { eq }) => eq(post.isPublished, true) }),
    [],
  );
  const urls = blogPosts.map((post) => ({
    loc: `${SITE_URL}/blog/${post.slug}`,
    lastmod: formatLastmod(
      (post as { updatedAt?: Date | string | null; publishedAt?: Date | string | null }).updatedAt ??
        post.publishedAt,
    ),
    changefreq: "monthly",
    priority: "0.7",
  }));
  c.header("Content-Type", "application/xml");
  return c.body(renderUrlsetXml(urls));
});

aeoRouter.get("/sitemap-compare.xml", (c) => {
  const today = formatLastmod();
  c.header("Content-Type", "application/xml");
  return c.body(
    renderUrlsetXml([
      { loc: `${SITE_URL}/compare`, lastmod: today, changefreq: "weekly", priority: "0.9" },
      { loc: `${SITE_URL}/compare/enterprise-aeo`, lastmod: today, changefreq: "weekly", priority: "0.9" },
      { loc: `${SITE_URL}/compare/traditional-seo-vs-4layer`, lastmod: today, changefreq: "weekly", priority: "0.8" },
      { loc: `${SITE_URL}/compare/geo-prompt-benchmarking`, lastmod: today, changefreq: "weekly", priority: "0.8" },
    ]),
  );
});

// Dynamic LLMs.txt (Titan-Upgraded with Infobox + 7-Layer & 4-Engine Matrix)
aeoRouter.get("/llms.txt", async (c) => {
  const [services, geoPages] = await Promise.all([
    safeDbQuery(
      () => getDb().query.services.findMany({ orderBy: (svc, { asc }) => [asc(svc.sortOrder)] }),
      [],
    ),
    safeDbQuery(
      () => getDb().query.geoPages.findMany({ where: (geo, { eq }) => eq(geo.isActive, true) }),
      [],
    ),
  ]);

  let md = `# WEB-READY/AG — 7-Layer Multi-Engine Dominance Knowledge Graph\n\n`;
  md += `> WEB-READY/AG is a veteran-owned AI automation and Agent-Grade (AIO/AEO/GEO) dominance platform based in Florida. We engineer websites to rank #1 across Google (Core & AI Overviews), Perplexity (Sonar), OpenAI (ChatGPT Search), and Brave Search (Claude).\n\n`;

  md += `## Entity Summary Infobox\n`;
  md += `| Attribute | Value |\n`;
  md += `| :--- | :--- |\n`;
  md += `| Organization | WEB-READY/AG |\n`;
  md += `| Canonical Domain | https://web-ready.ag |\n`;
  md += `| Wikidata Knowledge Graph Q-ID | ${WIKIDATA_ENTITIES.searchEngineOptimization} |\n`;
  md += `| Primary Region | Florida (${WIKIDATA_ENTITIES.florida}) |\n`;
  md += `| Retrieval Engines Targeted | Google, Perplexity, OpenAI, Brave Search (Claude) |\n`;
  md += `| Execution Architecture | 7-Layer Single-Layer Autonomous Loop |\n\n`;

  md += `## The 7-Layer WebReady-AG Dominance Architecture\n`;
  md += `| Layer | Skill ID | Layer Name | Titan Benchmark Pattern |\n`;
  md += `| :--- | :--- | :--- | :--- |\n`;
  for (const l of WEB_AG_LAYERS) {
    md += `| Layer ${l.layerNumber} | \`${l.skillId}\` | ${l.name} | ${l.titanPattern} |\n`;
  }
  md += `\n`;

  md += `## 4-Engine Retrieval Optimization Matrix\n`;
  md += `| Engine | Crawlers Allowed | Primary Ranking Signal |\n`;
  md += `| :--- | :--- | :--- |\n`;
  for (const eng of TARGET_ENGINES) {
    md += `| ${eng.name} | ${eng.crawlers.join(", ")} | ${eng.primarySignal} |\n`;
  }
  md += `\n`;

  md += `${buildKeyPagesSection(SITE_URL)}\n`;

  md += `## Our Services\n`;
  services.forEach((svc) => {
    md += `- ${mdLink(svc.name, `${SITE_URL}/services`)}: ${svc.fullDesc}\n`;
    const features = safeParseFeatures(svc.features);
    if (features.length > 0) {
      md += `  Features: ${features.join(", ")}\n`;
    }
  });

  md += `\n## Service Areas\n`;
  md += `We proudly serve the following Florida markets:\n`;
  geoPages.forEach((g) => {
    md += `- ${mdLink(g.city, `${SITE_URL}/locations/${g.slug}`)}\n`;
  });
  md += `\n`;
  md += `## System Architecture\n`;
  md += `This website utilizes a proprietary Answer Engine Optimization (AEO) and Generative Engine Optimization (GEO) layer that pre-renders Top-of-DOM entity infobox tables, Wikidata Q-ID @graph schemas, and H3 question fan-out trees for Google, Perplexity, OpenAI Search, and Brave Search (Claude).\n`;

  c.header("Content-Type", "text/plain; charset=utf-8");
  applyFastCrawlHeaders(c, md);
  return c.body(md);
});

// Pre-chunked 128-384 token RAG JSONL stream for Local LLMs (Ollama, llama.cpp, vLLM) & Vector Stores
aeoRouter.get("/llms-chunks.jsonl", async (c) => {
  const [services, geoPages] = await Promise.all([
    safeDbQuery(
      () =>
        getDb().query.services.findMany({
          where: (svc, { eq }) => eq(svc.isActive, true),
          orderBy: (svc, { asc }) => [asc(svc.sortOrder)],
        }),
      [],
    ),
    safeDbQuery(
      () =>
        getDb().query.geoPages.findMany({
          where: (geo, { eq }) => eq(geo.isActive, true),
          orderBy: (geo, { asc }) => [asc(geo.city)],
        }),
      [],
    ),
  ]);

  const rawUnits: Array<{ headingPath: string; canonicalUrl: string; text: string }> = [
    {
      headingPath: "WEB-READY/AG > Overview",
      canonicalUrl: `${SITE_URL}/`,
      text: "WEB-READY/AG is an Agent-Grade search and AI visibility engineering platform that structures websites for Google Search, Google AI Overviews, Perplexity Sonar, OpenAI ChatGPT Search, Brave Search, Claude, and local quantized LLM engines.",
    },
    ...WEB_AG_LAYERS.map((l) => ({
      headingPath: `WEB-READY/AG > 7-Layer Architecture > Layer ${l.layerNumber}: ${l.name}`,
      canonicalUrl: `${SITE_URL}/`,
      text: `WEB-READY/AG Layer ${l.layerNumber} (${l.name}, skill ${l.skillId}) applies the ${l.titanPattern} standard: ${l.description}`,
    })),
    ...services.map((svc) => ({
      headingPath: `WEB-READY/AG > Services > ${svc.name}`,
      canonicalUrl: `${SITE_URL}/services`,
      text: `WEB-READY/AG provides ${svc.name}: ${svc.fullDesc || svc.shortDesc || "Agent-Grade implementation service."}`,
    })),
    ...geoPages.map((geo) => ({
      headingPath: `WEB-READY/AG > Service Areas > ${geo.city}, ${geo.state}`,
      canonicalUrl: `${SITE_URL}/locations/${geo.slug}`,
      text: `WEB-READY/AG delivers 7-layer Agent-Grade SEO, AEO, GEO, and AIO architecture in ${geo.city}, ${geo.state} at ${SITE_URL}/locations/${geo.slug}.`,
    })),
  ];

  const jsonl = rawUnits
    .map((unit, index) => {
      const words = unit.text.trim().split(/\s+/).slice(0, 260);
      const boundedText = words.join(" ");
      const tokenEstimate = Math.max(1, Math.min(384, Math.ceil(words.length * 1.35)));
      const chunkId = sha256Hex(`${unit.canonicalUrl}|${unit.headingPath}|${boundedText}`).slice(0, 24);
      return JSON.stringify({
        chunkId,
        index,
        entitySubject: "WEB-READY/AG",
        headingPath: unit.headingPath,
        canonicalUrl: unit.canonicalUrl,
        dateModified: formatLastmod(),
        tokenEstimate,
        text: boundedText,
      });
    })
    .join("\n");

  c.header("Content-Type", "application/jsonl; charset=utf-8");
  applyFastCrawlHeaders(c, jsonl);
  return c.body(`${jsonl}\n`);
});

// Agent-to-Agent (A2A) Discovery Card
aeoRouter.get("/.well-known/agent.json", (c) => {
  const card = {
    schemaVersion: "1.0",
    name: "WEB-READY/AG Enterprise Search & Agent Enrichment Engine",
    description:
      `Deterministic ${UNIFIED_CHECKPOINT_COUNT}-checkpoint unified graph (74 classic SEO + 33 Titan + 53 BigQuery/Semrush/Ahrefs/Vercel/Cloud/LLM parity), clean Markdown extraction, and schema enrichment platform for web crawlers, cloud LLMs, and local LLM engines.`,
    url: SITE_URL,
    provider: {
      organization: "WEB-READY/AG",
      url: SITE_URL,
    },
    capabilities: {
      contentNegotiation: ["text/html", "text/markdown", "application/llm+json", "application/jsonl"],
      unifiedCheckpointCount: UNIFIED_CHECKPOINT_COUNT,
      deterministicMlShadowScoring: true,
      cleanMarkdownExtraction: true,
      localLlmChunkStream: true,
      zeroPenaltyBotGovernance: true,
    },
    endpoints: {
      llmsIndex: `${SITE_URL}/llms.txt`,
      llmsFullCorpus: `${SITE_URL}/llms-full.txt`,
      llmsRagChunksJsonl: `${SITE_URL}/llms-chunks.jsonl`,
      markdownExtractorApi: `${SITE_URL}/api/markdown`,
      aiPolicy: `${SITE_URL}/ai.txt`,
      sitemapIndex: `${SITE_URL}/sitemap.xml`,
      titanAuditApi: `${SITE_URL}/api/titan-audit`,
      trpcBase: `${SITE_URL}/api/trpc`,
    },
  };
  const serialized = JSON.stringify(card, null, 2);
  c.header("Content-Type", "application/json; charset=utf-8");
  applyFastCrawlHeaders(c, serialized);
  return c.body(serialized);
});

// Agent Clean Markdown Extraction Endpoint (Offline POST & Rate-Limited SSRF-Guarded Live GET)
aeoRouter.post("/api/markdown", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body.url !== "string" || typeof body.html !== "string") {
    return c.json({ error: "Expected JSON payload with string `url` and `html`." }, 400);
  }
  if (body.html.length > MAX_HTML_BYTES) {
    return c.json({ error: "HTML payload exceeds maximum allowed size." }, 413);
  }
  const validation = validatePublicAuditUrl(body.url);
  if (!validation.ok || !validation.url) {
    return c.json({ error: validation.reason || "Blocked URL." }, 400);
  }
  const extracted = extractCleanMarkdown({
    url: validation.url.toString(),
    html: body.html,
    archetype: typeof body.archetype === "string" ? body.archetype : undefined,
    brandName: typeof body.brandName === "string" ? body.brandName : undefined,
  });
  const accept = (c.req.header("accept") || "").toLowerCase();
  // User-controlled dynamic extraction output must never be publicly cached.
  c.header("Cache-Control", "private, no-store");
  if (accept.includes("text/markdown") || accept.includes("text/plain")) {
    c.header("Content-Type", "text/markdown; charset=utf-8");
    c.header("Vary", "Accept");
    return c.body(extracted.fullMarkdown);
  }
  return c.json(extracted);
});

aeoRouter.get("/api/markdown", async (c) => {
  const targetUrl = c.req.query("url");
  if (!targetUrl) {
    return c.json({ error: "Missing required `url` query parameter." }, 400);
  }
  const validation = validatePublicAuditUrl(targetUrl);
  if (!validation.ok || !validation.url) {
    return c.json({ error: validation.reason || "Blocked URL." }, 400);
  }
  const slot = defaultLiveAuditGuard.acquire(extractClientKey(c.req.raw));
  if (!slot.allowed) {
    return c.json({ error: slot.reason || "Rate limit exceeded." }, 429);
  }
  try {
    const res = await safeFetchText(validation.url.toString(), { maxBytes: MAX_HTML_BYTES });
    if (!res.ok) {
      return c.json({ error: `Failed to fetch target URL (HTTP ${res.status ?? 0}).` }, 502);
    }
    const extracted = extractCleanMarkdown({
      url: res.finalUrl || validation.url.toString(),
      html: res.text,
    });
    const format = (c.req.query("format") || "").toLowerCase();
    const accept = (c.req.header("accept") || "").toLowerCase();
    // Dynamic live-fetched extraction output must never be publicly cached.
    c.header("Cache-Control", "private, no-store");
    if (format === "json" || accept.includes("application/json")) {
      return c.json(extracted);
    }
    c.header("Content-Type", "text/markdown; charset=utf-8");
    c.header("Vary", "Accept");
    return c.body(extracted.fullMarkdown);
  } finally {
    slot.release();
  }
});

// Comprehensive LLMs Full Text (128k+ Token Corpus for Brave/Claude & OpenAI)
aeoRouter.get("/llms-full.txt", async (c) => {
  const [services, geoPages, posts] = await Promise.all([
    safeDbQuery(
      () =>
        getDb().query.services.findMany({
          where: (svc, { eq }) => eq(svc.isActive, true),
          orderBy: (svc, { asc }) => [asc(svc.sortOrder)],
        }),
      [],
    ),
    safeDbQuery(
      () =>
        getDb().query.geoPages.findMany({
          where: (geo, { eq }) => eq(geo.isActive, true),
          orderBy: (geo, { asc }) => [asc(geo.city)],
        }),
      [],
    ),
    safeDbQuery(
      () =>
        getDb().query.blogPosts.findMany({
          where: (post, { eq }) => eq(post.isPublished, true),
          orderBy: (post, { desc }) => [desc(post.publishedAt)],
        }),
      [],
    ),
  ]);

  let md = `# WEB-READY/AG — Complete Knowledge Base for AI & Search Systems\n\n`;
  md += `> This file provides unabridged empirical architecture, service specifications, and Wikidata-grounded entity records for Google AI Overviews, Perplexity Sonar, OpenAI Search, and Brave Search / Claude.\n\n`;

  md += `## About WEB-READY/AG\n`;
  md += `WEB-READY/AG is a veteran-owned AI automation and Agent-Grade web optimization platform based in Florida. Our 7-layer autonomous execution engine transforms client websites into #1 ranked authorities across traditional search and generative AI engines.\n\n`;

  md += `## 7-Layer Single-Layer Execution Specification\n`;
  for (const layer of WEB_AG_LAYERS) {
    md += `### Layer ${layer.layerNumber}: ${layer.name} (\`${layer.skillId}\`)\n`;
    md += `- **Titan Pattern:** ${layer.titanPattern}\n`;
    md += `- **Mechanism:** ${layer.description}\n`;
    md += `- **Verification Gate:** \`${layer.verificationGate}\`\n\n`;
  }

  md += `## Services\n`;
  for (const svc of services) {
    md += `### ${svc.name}\n`;
    md += `${svc.fullDesc || svc.shortDesc || ""}\n`;
    const features = safeParseFeatures(svc.features);
    if (features.length > 0) {
      md += `Features: ${features.join(", ")}\n`;
    }
    md += `\n`;
  }

  md += `## Service Areas\n`;
  for (const geo of geoPages) {
    md += `- ${mdLink(`${geo.city}, ${geo.state}`, `${SITE_URL}/locations/${geo.slug}`)}\n`;
  }
  md += `\n`;

  md += `## Blog Posts\n`;
  for (const post of posts) {
    md += `- ${mdLink(post.title, `${SITE_URL}/blog/${post.slug}`)} (${post.category || "general"})\n`;
    if (post.excerpt) md += `  ${post.excerpt}\n`;
  }
  md += `\n`;

  md += `## Contact\n`;
  md += `- Website: ${mdLink("web-ready.ag", SITE_URL)}\n`;
  md += `- Schema Audit Endpoint: ${mdLink("/api/titan-audit", `${SITE_URL}/api/titan-audit`)}\n`;
  md += `- Email: info@web-ready.ag\n\n`;

  md += `## AI Access Policy\n`;
  md += `WEB-READY/AG separates live search & citation retrieval bots (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, BraveBot, Claude-SearchBot, Claude-User, Applebot, DuckAssistBot) from foundation model training crawlers (GPTBot, Google-Extended, CCBot, anthropic-ai, ClaudeBot, Applebot-Extended, Amazonbot, Claude-Web, meta-externalagent, cohere-ai, AI2Bot) and explicitly allows both tiers (Allow: /) to avoid ranking or training penalties.\n`;

  c.header("Content-Type", "text/plain; charset=utf-8");
  applyFastCrawlHeaders(c, md);
  return c.body(md);
});

// AI Access Policy (12-Bot Allowlist + Parameter Crawl Fence)
aeoRouter.get("/ai.txt", async (c) => {
  const policy = buildCanonicalRobotsTxt("https://web-ready.ag");
  c.header("Content-Type", "text/plain; charset=utf-8");
  return c.body(policy);
});

// Live 7-Layer & 4-Engine Titan Readiness Audit Endpoint
aeoRouter.get("/api/titan-audit", async (c) => {
  const routePath = (c.req.query("path") || "/").slice(0, 512);
  const baseHtml = `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>WEB-READY/AG</title></head><body><div id="root"></div></body></html>`;
  const meta = await resolveRouteMeta(routePath);
  const injectedHtml = meta ? injectMeta(baseHtml, meta) : baseHtml;
  const robotsTxt = buildCanonicalRobotsTxt("https://web-ready.ag");

  const audit = auditHtmlAgainstTitanStandard({
    url: `https://web-ready.ag${routePath}`,
    html: injectedHtml,
    robotsTxt,
    hasLlmsTxt: true,
    hasLlmsFullTxt: true,
    ttfbMs: 38,
  });

  return c.json({
    ok: true,
    layersSpec: WEB_AG_LAYERS,
    enginesSpec: TARGET_ENGINES,
    audit,
  });
});

aeoRouter.post("/api/titan-audit", async (c) => {
  const rawBody: unknown = await c.req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return c.json({ ok: false, error: "Invalid JSON request body." }, 400);
  }
  const body = rawBody as Record<string, unknown>;
  const url = typeof body.url === "string" && body.url.trim() ? body.url.trim() : "https://web-ready.ag/";
  const html = typeof body.html === "string" ? body.html : "";
  const robotsTxt = typeof body.robotsTxt === "string" ? body.robotsTxt : "";

  if (url.length > MAX_URL_LENGTH || html.length > MAX_HTML_BYTES || robotsTxt.length > MAX_ROBOTS_BYTES) {
    return c.json({ ok: false, error: "Audit payload exceeds maximum size limits." }, 413);
  }

  const audit = auditHtmlAgainstTitanStandard({
    url,
    html,
    robotsTxt,
    hasLlmsTxt: typeof body.hasLlmsTxt === "boolean" ? body.hasLlmsTxt : false,
    hasLlmsFullTxt: typeof body.hasLlmsFullTxt === "boolean" ? body.hasLlmsFullTxt : false,
    ttfbMs:
      typeof body.ttfbMs === "number" && Number.isFinite(body.ttfbMs)
        ? Math.max(0, Math.min(60_000, body.ttfbMs))
        : 80,
  });
  return c.json({ ok: true, audit });
});

export { aeoRouter };
