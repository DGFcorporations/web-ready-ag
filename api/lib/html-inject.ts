import { getDb } from "../queries/connection";
import {
  buildOrganizationJsonLd,
  buildLocalBusinessJsonLd,
  buildBlogPostingJsonLd,
  buildBreadcrumbJsonLd,
  buildWebsiteJsonLd,
  buildWebPageJsonLd,
  buildPersonJsonLd,
  buildFaqPageJsonLd,
  buildUnifiedGraphJsonLd,
  resolveCityWikidataUri,
  WIKIDATA_ENTITIES,
} from "./json-ld";
import { ALL_COMPARISON_SPECS, SITE_RELEASE_DATE } from "./compare-catalog";

export interface InfoboxRow {
  label: string;
  value: string;
}

export interface FanOutQuestion {
  pillar?: string;
  question: string;
  answer: string;
}

export interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  ogImage?: string;
  jsonLd?: object[];
  summaryLead?: string;
  wikidataUri?: string;
  lastUpdated?: string;
  infobox?: InfoboxRow[];
  fanOutQuestions?: FanOutQuestion[];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Escape a value for safe use inside a double-quoted HTML attribute or text node. */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function replaceOrInsert(
  html: string,
  selector: { tag: string; attr: string; value: string },
  content: string,
): string {
  const { tag, attr, value } = selector;
  const pattern = attr
    ? new RegExp(`<${tag}[^>]*${attr}=["']${escapeRegex(value)}["'][^>]*>`, "i")
    : new RegExp(`<${tag}[^>]*>`, "i");

  if (pattern.test(html)) {
    return html.replace(pattern, content);
  }
  return html.replace("</head>", `  ${content}\n</head>`);
}

/**
 * Builds the Wikipedia Top-of-DOM <table class="entity-infobox"> and
 * Cleveland Clinic H2 Pillar x Question H3 Fan-Out semantic shell inside #root.
 * Guarantees 0.00 CLS and immediate 0-JS extractability for Googlebot, BraveBot,
 * PerplexityBot, and OAI-SearchBot.
 */
export function buildPrerenderedBodyShell(meta: PageMeta): string {
  const wikidataUri = meta.wikidataUri || WIKIDATA_ENTITIES.searchEngineOptimization;
  const summaryLead = meta.summaryLead || meta.description;

  const infoboxRows: InfoboxRow[] = meta.infobox && meta.infobox.length > 0
    ? meta.infobox
    : [
        { label: "Entity", value: meta.title.split("|")[0].trim() || "WEB-READY/AG" },
        { label: "Canonical URL", value: meta.canonical },
        { label: "Wikidata Entity Q-ID", value: wikidataUri },
        { label: "Target Retrieval Engines", value: "Google, Perplexity, OpenAI, Brave Search (Claude)" },
        { label: "Architecture Standard", value: "WEB-READY/AG Enterprise 4-Layer Engine (SEO + AEO + GEO + AIO)" },
      ];

  const questions: FanOutQuestion[] = meta.fanOutQuestions && meta.fanOutQuestions.length > 0
    ? meta.fanOutQuestions
    : [
        {
          pillar: "Overview & Architecture",
          question: `What is ${meta.title.split("|")[0].trim()} and how does it work?`,
          answer: `${meta.title.split("|")[0].trim()} is an Agent-Grade search engineering system designed for zero-friction entity retrieval across Google, Perplexity, OpenAI Search, and Claude. Every deployment binds Wikidata identifiers, sub-1.8 second mobile vitals, transparent pricing tables, and connected @graph schemas inside initial server HTML.`,
        },
        {
          pillar: "Multi-Engine Optimization",
          question: "How does WebReady-AG optimize for Google, Perplexity, OpenAI Search, and Brave Search?",
          answer:
            "WEB-READY/AG executes a deterministic 4-layer enterprise architecture uniting sub-second server-rendered HTML, connected Wikidata @graph schemas, Top-of-DOM entity infoboxes, 40 to 60 word pronoun-free answer capsules, and explicit crawler permissions so retrieval and training bots index verified facts cleanly.",
        },
      ];

  const lastUpdatedIso = meta.lastUpdated || SITE_RELEASE_DATE;

  const infoboxHtml = infoboxRows
    .map(
      (r) =>
        `        <tr><th scope="row">${escapeAttr(r.label)}</th><td>${escapeAttr(r.value)}</td></tr>`,
    )
    .join("\n");

  const anchorNavHtml = questions
    .map(
      (q, i) =>
        `        <a href="#faq-${i}">${escapeAttr(q.pillar || `Question ${i + 1}`)}</a>`,
    )
    .join("\n");

  const fanOutHtml = questions
    .map(
      (q, i) =>
        `      <div id="faq-${i}" class="fanout-item">\n        <h3>${escapeAttr(q.question)}</h3>\n        <p>${escapeAttr(q.answer)}</p>\n      </div>`,
    )
    .join("\n");

  return [
    `<main class="ag-prerender-shell min-h-screen">`,
    `  <article class="ag-entity-article">`,
    `    <header class="ag-entity-header">`,
    `      <h1>${escapeAttr(meta.title)}</h1>`,
    `      <p class="ag-summary-lead">${escapeAttr(summaryLead)}</p>`,
    `      <p class="ag-freshness">Last Updated: <time datetime="${lastUpdatedIso}">${lastUpdatedIso}</time></p>`,
    `    </header>`,
    `    <table class="entity-infobox" aria-label="Entity Summary Infobox">`,
    `      <tbody>`,
    infoboxHtml,
    `      </tbody>`,
    `    </table>`,
    `    <nav class="ag-summary-anchors" aria-label="On this page">`,
    anchorNavHtml,
    `    </nav>`,
    `    <section class="query-fanout-tree">`,
    `      <h2>Overview &amp; Common Questions</h2>`,
    fanOutHtml,
    `    </section>`,
    `  </article>`,
    `</main>`,
  ].join("\n");
}

export function injectMeta(html: string, meta: PageMeta): string {
  let result = html;

  // Title
  result = result.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(meta.title)}</title>`);

  // Description
  result = replaceOrInsert(
    result,
    { tag: "meta", attr: "name", value: "description" },
    `<meta name="description" content="${escapeAttr(meta.description)}" />`,
  );

  // Canonical
  result = replaceOrInsert(
    result,
    { tag: "link", attr: "rel", value: "canonical" },
    `<link rel="canonical" href="${escapeAttr(meta.canonical)}" />`,
  );

  // OG title
  result = replaceOrInsert(
    result,
    { tag: "meta", attr: "property", value: "og:title" },
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
  );

  // OG description
  result = replaceOrInsert(
    result,
    { tag: "meta", attr: "property", value: "og:description" },
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
  );

  // OG url
  result = replaceOrInsert(
    result,
    { tag: "meta", attr: "property", value: "og:url" },
    `<meta property="og:url" content="${escapeAttr(meta.canonical)}" />`,
  );

  // OG image
  if (meta.ogImage) {
    result = replaceOrInsert(
      result,
      { tag: "meta", attr: "property", value: "og:image" },
      `<meta property="og:image" content="${escapeAttr(meta.ogImage)}" />`,
    );
  }

  // Twitter title
  result = replaceOrInsert(
    result,
    { tag: "meta", attr: "property", value: "twitter:title" },
    `<meta property="twitter:title" content="${escapeAttr(meta.title)}" />`,
  );

  // Twitter description
  result = replaceOrInsert(
    result,
    { tag: "meta", attr: "property", value: "twitter:description" },
    `<meta property="twitter:description" content="${escapeAttr(meta.description)}" />`,
  );

  // JSON-LD
  if (meta.jsonLd && meta.jsonLd.length > 0) {
    result = result.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, "");

    const blocks = meta.jsonLd
      .map((obj) => `  <script type="application/ld+json">\n${JSON.stringify(obj).replace(/</g, "\\u003c")}\n  </script>`)
      .join("\n");
    result = result.replace("</head>", `${blocks}\n</head>`);
  }

  // Pre-rendered Top-of-DOM Infobox + Question H3 Fan-Out inside empty #root (Titan Upgrade)
  if (/<div\s+id=["']root["']\s*><\/div>/i.test(result)) {
    const bodyShell = buildPrerenderedBodyShell(meta);
    result = result.replace(
      /<div\s+id=["']root["']\s*><\/div>/i,
      `<div id="root">\n${bodyShell}\n</div>`,
    );
  }

  return result;
}

const BASE_URL = "https://web-ready.ag";

interface StaticRouteConfig {
  title: string;
  description: string;
  wikidataUri: string;
  faq?: FanOutQuestion[];
}

const STATIC_ROUTE_FAQ: Record<string, FanOutQuestion[]> = {
  "/": [
    {
      pillar: "Overview",
      question: "What does WEB-READY/AG do for a website?",
      answer:
        "WEB-READY/AG turns an ordinary website into an Agent-Grade property. It combines server-rendered structured data, answer-engine endpoints, clean Markdown negotiation, and a deterministic multi-engine audit platform built for Google, Perplexity, OpenAI Search, and Claude. The work targets businesses that need measurable visibility across search and AI answer engines.",
    },
    {
      pillar: "Audit Engine",
      question: "How many checkpoints does the WebReady-AG audit engine use?",
      answer:
        "The unified audit graph contains 232 deterministic checkpoints. The 200 base evidence checkpoints cover classic SEO, the Titan seven-layer standard, enterprise parity, mobile inspection, and AI benchmarks, plus seven layer-integrity gates and 25 GEO buyer-prompt checkpoints. Every applicable checkpoint uses half-point scoring across SEO, AEO, GEO, and AIO.",
    },
    {
      pillar: "Retrieval Engines",
      question: "Which search and AI engines does WebReady-AG target?",
      answer:
        "WEB-READY/AG targets Google Search and AI Overviews, Bing and Copilot, Perplexity, OpenAI ChatGPT Search, Brave Search, Claude, and other answer engines that read HTML, llms.txt, and machine-readable JSON-LD entity graphs. The platform separates live retrieval bots from model training crawlers and allows both tiers by default.",
    },
    {
      pillar: "Machine Artifacts",
      question: "What machine-readable files does WebReady-AG publish?",
      answer:
        "The platform publishes llms.txt, llms-full.txt, llms-chunks.jsonl, ai.txt, a segmented sitemap index, an agent discovery card, an API catalog, and a connected JSON-LD entity graph. The files let crawlers, AI agents, and local language models read verified facts without executing JavaScript.",
    },
    {
      pillar: "Cost & Evidence",
      question: "Does WebReady-AG depend on paid third-party APIs?",
      answer:
        "No. The audit and enrichment pipeline runs local deterministic checks with plain public HTTP requests. The pipeline does not require paid Semrush, Ahrefs, BigQuery, or Vercel API keys. Data that was not measured is reported as not applicable instead of being filled with guesses or fabricated scores.",
    },
  ],
  "/services": [
    {
      pillar: "Services",
      question: "What services does WEB-READY/AG provide?",
      answer:
        "WEB-READY/AG provides voice AI agents, outreach automation, CRM automation, review generation, AI assistants, and seven-layer SEO, AEO, GEO, and AIO engineering. The firm serves Florida service businesses that want leads answered quickly, follow-up automated, and web content readable by both search engines and AI answer engines.",
    },
    {
      pillar: "Method",
      question: "How does the seven-layer Web AG standard work?",
      answer:
        "The seven-layer standard moves from edge speed and bot allowlists through entity graph structure, programmatic link mesh, data and citations, top-of-DOM answers and llms.txt, omnichannel consensus, and finally sentinel, security, and analytics. Each layer maps to measurable checkpoints and a deterministic remediation order for agents.",
    },
    {
      pillar: "Deliverables",
      question: "What does a WebReady-AG engagement deliver?",
      answer:
        "An engagement delivers a scored audit report, required-findings checklist, PDF and HTML reports, per-site SQL, an enriched entity graph, llms.txt, llms-full.txt, llms-chunks.jsonl, an agent card, an API catalog, robots guidance, and a prioritized fix list. Every artifact is generated locally from measured evidence.",
    },
    {
      pillar: "Markets",
      question: "Which businesses does WEB-READY/AG serve?",
      answer:
        "WEB-READY/AG serves service businesses across Florida, including Miami, Tampa, Orlando, Jacksonville, Naples, and Fort Lauderdale. The work is designed for teams that depend on local search, phone calls, booked appointments, and clear service pages that answer buyer questions directly.",
    },
  ],
  "/pricing": [
    {
      pillar: "Plans",
      question: "How is WEB-READY/AG pricing structured?",
      answer:
        "Published plans are Starter at 397 dollars per month, Professional at 897 dollars per month, and Enterprise at 1,897 dollars per month. Every plan includes setup, training, and 30 days of support. Customers should confirm current plan details and feature lists on this page before purchase.",
    },
    {
      pillar: "Inclusions",
      question: "What is included in every plan?",
      answer:
        "Every plan includes full setup, team training, and 30 days of support after launch. Plans differ by the number of voice agents, included minutes, CRM depth, outreach and review automation, local SEO coverage, workflow customization, account management, and API access. The goal is a clear flat monthly rate instead of hourly billing.",
    },
    {
      pillar: "Enterprise",
      question: "Can multi-location businesses use WEB-READY/AG?",
      answer:
        "Yes. The Enterprise plan covers multi-location SEO, unlimited voice agents and minutes, a full CRM suite, a custom workflow builder, a dedicated account manager, priority support, and API access. Multi-location businesses should confirm location count and integration needs during scoping before deployment.",
    },
    {
      pillar: "Timeline",
      question: "How fast can a system be deployed?",
      answer:
        "WEB-READY/AG states that standard systems can be deployed in under one week. Actual timing depends on how quickly the business supplies phone numbers, service details, CRM access, and approval for live call handling and outbound messages. A free strategy call can confirm scope.",
    },
  ],
  "/locations": [
    {
      pillar: "Service Area",
      question: "Which Florida markets does WEB-READY/AG serve?",
      answer:
        "WEB-READY/AG serves Florida service businesses with a published focus on Miami, Tampa, Orlando, Jacksonville, Naples, and Fort Lauderdale. Each market receives a dedicated location page so the business can describe local services, service areas, contact details, and nearby customer questions clearly.",
    },
    {
      pillar: "Geo Matrix",
      question: "What is a geo matrix page?",
      answer:
        "A geo matrix page is a location-specific page built for a city and state. The page pairs a clear local summary with LocalBusiness structured data, a verified place identifier when one exists, service descriptions, and questions that local buyers ask. The goal is useful local detail without duplicate city spam.",
    },
    {
      pillar: "Local Search",
      question: "How does local search visibility work?",
      answer:
        "Local visibility depends on consistent business name, address, and phone details, clear service pages, accurate LocalBusiness structured data, local citations, fast mobile pages, and direct answers to common customer questions. WebReady-AG checks these signals and turns missing items into ordered fixes.",
    },
    {
      pillar: "Multi-Location",
      question: "Can WEB-READY/AG support multi-location SEO?",
      answer:
        "Yes. WebReady-AG can structure one organization with separate location pages, local structured data, service-area definitions, and shared entity identifiers. The structure helps search engines and AI answer systems understand which office or service area should answer each local query. The audit report shows gaps per location.",
    },
  ],
  "/blog": [
    {
      pillar: "Topics",
      question: "What topics does the WebReady-AG blog cover?",
      answer:
        "The WebReady-AG blog covers Google AI Overviews, Perplexity Sonar, OpenAI Search, Brave Search, Claude, structured data, answer engine optimization, generative engine optimization, technical SEO, and the enterprise four-layer methodology used in the audit platform. Articles focus on practical checks and implementation steps.",
    },
    {
      pillar: "AEO",
      question: "What is answer engine optimization?",
      answer:
        "Answer engine optimization prepares a page so it can be quoted as a direct answer. The page uses clear question headings, concise factual answers, connected structured data, citations, and server-rendered text that crawlers can read without relying on client-side JavaScript. WebReady-AG tests these elements in every audit.",
    },
    {
      pillar: "GEO",
      question: "What is generative engine optimization?",
      answer:
        "Generative engine optimization measures whether AI answer engines mention a brand and cite its pages. The audit tracks buyer prompts across multiple engines, separates favorable from unfavorable mentions, and checks whether the page provides enough evidence for a model to quote. Unmeasured prompts stay marked not applicable.",
    },
    {
      pillar: "AIO",
      question: "What is AI optimization for websites?",
      answer:
        "AI optimization for websites ensures retrieval crawlers and AI agents can access, parse, and use site content. The discipline covers crawler permissions, llms.txt files, clean Markdown, stable entity identifiers, and API or agent discovery endpoints. WebReady-AG treats these as measurable infrastructure, not one-time setup tasks.",
    },
  ],
};

const STATIC_ROUTES: Record<string, StaticRouteConfig> = {
  "/": {
    title: "WEB-READY/AG | 7-Layer AI & Search Dominance Platform",
    description:
      "WEB-READY/AG engineers Agent-Grade websites that rank #1 across Google, Perplexity, OpenAI Search, and Brave Search via a 7-layer autonomous optimization engine.",
    wikidataUri: WIKIDATA_ENTITIES.searchEngineOptimization,
  },
  "/services": {
    title: "AI Automation & 7-Layer Web AG Services | WEB-READY/AG",
    description:
      "Voice AI, outreach automation, CRM, review management, 7-layer SEO/AEO/GEO, and AI assistants engineered for Florida service businesses.",
    wikidataUri: WIKIDATA_ENTITIES.softwareAgent,
  },
  "/pricing": {
    title: "Transparent Pricing & Data Floor | WEB-READY/AG",
    description:
      "Transparent monthly and annual pricing for Agent-Grade website optimization and AI automation services.",
    wikidataUri: WIKIDATA_ENTITIES.searchEngineOptimization,
  },
  "/locations": {
    title: "Florida Service Areas & Geo Matrix | WEB-READY/AG",
    description:
      "WEB-READY/AG serves Florida service businesses across Miami, Tampa, Orlando, Jacksonville, Naples, and Fort Lauderdale.",
    wikidataUri: WIKIDATA_ENTITIES.florida,
  },
  "/blog": {
    title: "AI Search, AEO & GEO Engineering Blog | WEB-READY/AG",
    description:
      "Technical research on Google AI Overviews, Perplexity Sonar, OpenAI Search, Brave Search, and Enterprise 4-Layer website engineering.",
    wikidataUri: WIKIDATA_ENTITIES.knowledgeGraph,
  },
  ...Object.fromEntries(
    ALL_COMPARISON_SPECS.map((spec) => [
      spec.path,
      {
        title: `${spec.title} | WEB-READY/AG`,
        description: spec.answerCapsule,
        wikidataUri: spec.wikidataUri,
      },
    ]),
  ),
};

export async function resolveRouteMeta(pathname: string): Promise<PageMeta | null> {
  // Static routes (including all /compare* routes)
  if (STATIC_ROUTES[pathname]) {
    const r = STATIC_ROUTES[pathname];
    const compareSpec = ALL_COMPARISON_SPECS.find((spec) => spec.path === pathname);
    const canonical = `${BASE_URL}${pathname === "/" ? "/" : pathname}`;
    const lastUpdated = compareSpec?.lastUpdated || SITE_RELEASE_DATE;
    const orgNode = buildOrganizationJsonLd();
    const siteNode = buildWebsiteJsonLd();
    const personNode = buildPersonJsonLd({ origin: BASE_URL });
    const pageNode = buildWebPageJsonLd({
      url: canonical,
      name: r.title,
      definitionHeadline: r.description,
      wikidataUri: r.wikidataUri,
      dateModified: lastUpdated,
    });
    const routeFaq = STATIC_ROUTE_FAQ[pathname] ?? [];
    const fanOutQuestions: FanOutQuestion[] = compareSpec
      ? [
          {
            pillar: "Comparison Summary",
            question: compareSpec.questionHeading,
            answer: compareSpec.answerCapsule,
          },
        ]
      : routeFaq.length > 0
        ? routeFaq
        : [
            {
              pillar: "Overview & Architecture",
              question: `What is ${r.title.split("|")[0].trim()} and how does it work?`,
              answer: r.description,
            },
          ];
    const faqNode = buildFaqPageJsonLd(
      fanOutQuestions.map((q) => ({ question: q.question, answer: q.answer })),
      canonical,
    );
    const graphNodes: Record<string, unknown>[] = [
      orgNode,
      siteNode,
      personNode,
      pageNode,
      faqNode,
    ];
    if (pathname !== "/") {
      const breadcrumbs =
        compareSpec && pathname !== "/compare"
          ? [
              { name: "Home", url: BASE_URL },
              { name: "Compare", url: `${BASE_URL}/compare` },
              { name: r.title.split("|")[0].trim(), url: canonical },
            ]
          : [
              { name: "Home", url: BASE_URL },
              { name: r.title.split("|")[0].trim(), url: canonical },
            ];
      graphNodes.push(buildBreadcrumbJsonLd(breadcrumbs));
    }
    const jsonLd: object[] = [
      buildUnifiedGraphJsonLd(graphNodes),
      pageNode,
    ];
    return {
      title: r.title,
      description: r.description,
      canonical,
      wikidataUri: r.wikidataUri,
      lastUpdated,
      summaryLead: r.description,
      fanOutQuestions,
      jsonLd,
    };
  }

  // /locations/:slug
  const locMatch = pathname.match(/^\/locations\/([^/]+)$/);
  if (locMatch) {
    try {
      const db = getDb();
      const page = await db.query.geoPages.findFirst({
        where: (g, { eq, and }) => and(eq(g.slug, locMatch[1]), eq(g.isActive, true)),
      });
      if (!page) return null;
      const canonical = `${BASE_URL}/locations/${page.slug}`;
      const description =
        page.metaDescription ||
        `Veteran-owned AI automation and Agent-Grade SEO/AEO agency serving ${page.city}, ${page.state}.`;
      const cityWikidata = resolveCityWikidataUri(page.slug || page.city, page.state);
      const pageTitle = page.metaTitle || `AI Automation Services in ${page.city}, ${page.state}`;
      const rawUpdated =
        (page as { updatedAt?: Date | string | null; createdAt?: Date | string | null }).updatedAt ??
        (page as { createdAt?: Date | string | null }).createdAt;
      const lastUpdated =
        rawUpdated && !Number.isNaN(new Date(rawUpdated).getTime())
          ? new Date(rawUpdated).toISOString().slice(0, 10)
          : SITE_RELEASE_DATE;
      const locQuestions: FanOutQuestion[] = [
        {
          question: `What AI automation and SEO services are available in ${page.city}, ${page.state}?`,
          answer: description,
        },
        {
          question: `How does WEB-READY/AG rank ${page.city} businesses across Google, Perplexity, OpenAI, and Brave Search?`,
          answer: `We deploy our Enterprise 4-Layer Agent-Grade architecture—including pre-rendered edge HTML, Wikidata Q-ID @graph schemas, Top-of-DOM infoboxes, and transparent pricing tables—tailored for ${page.city}, ${page.state}.`,
        },
      ];
      const webPageNode = buildWebPageJsonLd({
        url: canonical,
        name: pageTitle,
        definitionHeadline: description,
        wikidataUri: cityWikidata ?? undefined,
        dateModified: lastUpdated,
      });
      const locGraph = buildUnifiedGraphJsonLd([
        buildOrganizationJsonLd(),
        buildWebsiteJsonLd(),
        buildPersonJsonLd({ origin: BASE_URL }),
        buildLocalBusinessJsonLd(page),
        webPageNode,
        buildFaqPageJsonLd(locQuestions, canonical),
        buildBreadcrumbJsonLd([
          { name: "Home", url: BASE_URL },
          { name: "Locations", url: `${BASE_URL}/locations` },
          { name: page.city, url: canonical },
        ]),
      ]);

      return {
        title: pageTitle,
        description,
        canonical,
        wikidataUri: cityWikidata ?? undefined,
        lastUpdated,
        summaryLead: description,
        infobox: [
          { label: "Service Market", value: `${page.city}, ${page.state}` },
          { label: "Canonical URL", value: canonical },
          ...(cityWikidata ? [{ label: "Wikidata Location Q-ID", value: cityWikidata }] : []),
          { label: "Target Retrieval Engines", value: "Google, Perplexity, OpenAI, Brave Search (Claude)" },
          { label: "Optimization Standard", value: "WEB-READY/AG Enterprise 4-Layer Engine" },
        ],
        fanOutQuestions: locQuestions,
        jsonLd: [locGraph, webPageNode],
      };
    } catch {
      return null;
    }
  }

  // /blog/:slug
  const blogMatch = pathname.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    try {
      const db = getDb();
      const post = await db.query.blogPosts.findFirst({
        where: (b, { eq, and }) => and(eq(b.slug, blogMatch[1]), eq(b.isPublished, true)),
      });
      if (!post) return null;
      const canonical = `${BASE_URL}/blog/${post.slug}`;
      const description =
        post.excerpt ||
        (post.content ? post.content.replace(/<[^>]+>/g, "").slice(0, 155) : post.title);
      const rawUpdated =
        (post as { updatedAt?: Date | string | null; publishedAt?: Date | string | null }).updatedAt ??
        post.publishedAt;
      const lastUpdated =
        rawUpdated && !Number.isNaN(new Date(rawUpdated).getTime())
          ? new Date(rawUpdated).toISOString().slice(0, 10)
          : SITE_RELEASE_DATE;
      const blogPageNode = buildWebPageJsonLd({
        url: canonical,
        name: post.title,
        definitionHeadline: description,
        wikidataUri: WIKIDATA_ENTITIES.knowledgeGraph,
        dateModified: lastUpdated,
      });
      const blogGraph = buildUnifiedGraphJsonLd([
        buildOrganizationJsonLd(),
        buildWebsiteJsonLd(),
        buildPersonJsonLd({
          name: post.author || "Josh Chandler",
          origin: BASE_URL,
        }),
        blogPageNode,
        buildBlogPostingJsonLd(post),
        buildBreadcrumbJsonLd([
          { name: "Home", url: BASE_URL },
          { name: "Blog", url: `${BASE_URL}/blog` },
          { name: post.title, url: canonical },
        ]),
      ]);
      return {
        title: `${post.title} | WEB-READY/AG Blog`,
        description,
        canonical,
        ogImage: post.featuredImage || undefined,
        wikidataUri: WIKIDATA_ENTITIES.knowledgeGraph,
        lastUpdated,
        summaryLead: description,
        jsonLd: [blogGraph, blogPageNode],
      };
    } catch {
      return null;
    }
  }

  return null;
}
