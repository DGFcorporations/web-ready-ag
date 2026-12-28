const BASE_URL = "https://web-ready.ag";

/**
 * Canonical Wikidata Knowledge Graph Q-IDs (Wikipedia & Cleveland Clinic Titan Pattern).
 * Binding sameAs, mainEntity, about, and areaServed to Wikidata Q-IDs disambiguates
 * entities across Google Knowledge Graph, Perplexity Sonar, OpenAI Search, and Brave/Claude.
 */
export const WIKIDATA_ENTITIES: Record<string, string> = {
  artificialIntelligence: "https://www.wikidata.org/entity/Q11660",
  searchEngineOptimization: "https://www.wikidata.org/entity/Q180711",
  softwareAgent: "https://www.wikidata.org/entity/Q2297769",
  knowledgeGraph: "https://www.wikidata.org/entity/Q33002955",
  informationRetrieval: "https://www.wikidata.org/entity/Q816826",
  florida: "https://www.wikidata.org/entity/Q812",
  miami: "https://www.wikidata.org/entity/Q8652",
  tampa: "https://www.wikidata.org/entity/Q49255",
  orlando: "https://www.wikidata.org/entity/Q49233",
  jacksonville: "https://www.wikidata.org/entity/Q49191",
  "fort-lauderdale": "https://www.wikidata.org/entity/Q487989",
  "st-petersburg": "https://www.wikidata.org/entity/Q49229",
  naples: "https://www.wikidata.org/entity/Q124197",
  sarasota: "https://www.wikidata.org/entity/Q49260",
};

export const PRIMARY_AUTHORITY_CITATIONS = [
  "https://schema.org/docs/schemas.html",
  "https://www.w3.org/TR/json-ld11/",
  "https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data",
  "https://www.wikidata.org/entity/Q180711",
];

/** Canonical Wikidata Q-IDs for all 50 US States + District of Columbia. */
export const US_STATE_WIKIDATA: Record<string, string> = {
  AL: "https://www.wikidata.org/entity/Q173",
  AK: "https://www.wikidata.org/entity/Q797",
  AZ: "https://www.wikidata.org/entity/Q816",
  AR: "https://www.wikidata.org/entity/Q1612",
  CA: "https://www.wikidata.org/entity/Q99",
  CO: "https://www.wikidata.org/entity/Q1261",
  CT: "https://www.wikidata.org/entity/Q779",
  DE: "https://www.wikidata.org/entity/Q1393",
  DC: "https://www.wikidata.org/entity/Q61",
  FL: "https://www.wikidata.org/entity/Q812",
  GA: "https://www.wikidata.org/entity/Q1428",
  HI: "https://www.wikidata.org/entity/Q782",
  ID: "https://www.wikidata.org/entity/Q1221",
  IL: "https://www.wikidata.org/entity/Q1204",
  IN: "https://www.wikidata.org/entity/Q1415",
  IA: "https://www.wikidata.org/entity/Q1546",
  KS: "https://www.wikidata.org/entity/Q1558",
  KY: "https://www.wikidata.org/entity/Q1603",
  LA: "https://www.wikidata.org/entity/Q1588",
  ME: "https://www.wikidata.org/entity/Q724",
  MD: "https://www.wikidata.org/entity/Q1391",
  MA: "https://www.wikidata.org/entity/Q771",
  MI: "https://www.wikidata.org/entity/Q1166",
  MN: "https://www.wikidata.org/entity/Q1527",
  MS: "https://www.wikidata.org/entity/Q1494",
  MO: "https://www.wikidata.org/entity/Q1581",
  MT: "https://www.wikidata.org/entity/Q1212",
  NE: "https://www.wikidata.org/entity/Q1553",
  NV: "https://www.wikidata.org/entity/Q1227",
  NH: "https://www.wikidata.org/entity/Q759",
  NJ: "https://www.wikidata.org/entity/Q1408",
  NM: "https://www.wikidata.org/entity/Q1522",
  NY: "https://www.wikidata.org/entity/Q1384",
  NC: "https://www.wikidata.org/entity/Q1454",
  ND: "https://www.wikidata.org/entity/Q1207",
  OH: "https://www.wikidata.org/entity/Q1397",
  OK: "https://www.wikidata.org/entity/Q1649",
  OR: "https://www.wikidata.org/entity/Q824",
  PA: "https://www.wikidata.org/entity/Q1400",
  RI: "https://www.wikidata.org/entity/Q1387",
  SC: "https://www.wikidata.org/entity/Q1456",
  SD: "https://www.wikidata.org/entity/Q1211",
  TN: "https://www.wikidata.org/entity/Q1509",
  TX: "https://www.wikidata.org/entity/Q1439",
  UT: "https://www.wikidata.org/entity/Q829",
  VT: "https://www.wikidata.org/entity/Q16551",
  VA: "https://www.wikidata.org/entity/Q1370",
  WA: "https://www.wikidata.org/entity/Q1223",
  WV: "https://www.wikidata.org/entity/Q1371",
  WI: "https://www.wikidata.org/entity/Q1537",
  WY: "https://www.wikidata.org/entity/Q1214",
};

/** Verified Wikidata Q-IDs for major US cities & metros (expanding beyond the original 8 FL cities). */
export const US_METRO_WIKIDATA: Record<string, string> = {
  miami: "https://www.wikidata.org/entity/Q8652",
  tampa: "https://www.wikidata.org/entity/Q49255",
  orlando: "https://www.wikidata.org/entity/Q49233",
  jacksonville: "https://www.wikidata.org/entity/Q49191",
  "fort-lauderdale": "https://www.wikidata.org/entity/Q487989",
  "st-petersburg": "https://www.wikidata.org/entity/Q49229",
  naples: "https://www.wikidata.org/entity/Q124197",
  sarasota: "https://www.wikidata.org/entity/Q49260",
  "boca-raton": "https://www.wikidata.org/entity/Q487974",
  "palm-beach": "https://www.wikidata.org/entity/Q486927",
  "west-palm-beach": "https://www.wikidata.org/entity/Q486472",
  austin: "https://www.wikidata.org/entity/Q16559",
  dallas: "https://www.wikidata.org/entity/Q16557",
  houston: "https://www.wikidata.org/entity/Q16555",
  "san-antonio": "https://www.wikidata.org/entity/Q975",
  "new-york": "https://www.wikidata.org/entity/Q60",
  "los-angeles": "https://www.wikidata.org/entity/Q65",
  "beverly-hills": "https://www.wikidata.org/entity/Q127856",
  "san-francisco": "https://www.wikidata.org/entity/Q62",
  "san-diego": "https://www.wikidata.org/entity/Q16552",
  "san-jose": "https://www.wikidata.org/entity/Q16553",
  chicago: "https://www.wikidata.org/entity/Q1297",
  phoenix: "https://www.wikidata.org/entity/Q16556",
  scottsdale: "https://www.wikidata.org/entity/Q49221",
  philadelphia: "https://www.wikidata.org/entity/Q1345",
  seattle: "https://www.wikidata.org/entity/Q5083",
  denver: "https://www.wikidata.org/entity/Q16554",
  boston: "https://www.wikidata.org/entity/Q100",
  atlanta: "https://www.wikidata.org/entity/Q23556",
  nashville: "https://www.wikidata.org/entity/Q23197",
  charlotte: "https://www.wikidata.org/entity/Q16565",
  "las-vegas": "https://www.wikidata.org/entity/Q23768",
  portland: "https://www.wikidata.org/entity/Q6106",
  detroit: "https://www.wikidata.org/entity/Q12439",
  minneapolis: "https://www.wikidata.org/entity/Q36091",
  washington: "https://www.wikidata.org/entity/Q61",
  baltimore: "https://www.wikidata.org/entity/Q5092",
  "salt-lake-city": "https://www.wikidata.org/entity/Q23337",
  "kansas-city": "https://www.wikidata.org/entity/Q41819",
  columbus: "https://www.wikidata.org/entity/Q16567",
  indianapolis: "https://www.wikidata.org/entity/Q6346",
  raleigh: "https://www.wikidata.org/entity/Q41087",
};

/**
 * Strictly verified geographic Wikidata resolver. Returns `null` when a city or
 * state is not in the verified dictionary — never fabricates or defaults to Florida Q812.
 */
export function resolveVerifiedGeoWikidata(
  city?: string | null,
  state?: string | null,
): { cityUri: string | null; stateUri: string | null } {
  const cityKey = (city || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const stateKey = (state || "").trim().toUpperCase();

  const cityUri = cityKey ? US_METRO_WIKIDATA[cityKey] ?? null : null;
  const stateUri = stateKey ? US_STATE_WIKIDATA[stateKey] ?? null : null;
  return { cityUri, stateUri };
}

export function resolveCityWikidataUri(cityOrSlug: string, stateCode?: string): string | null {
  const verified = resolveVerifiedGeoWikidata(cityOrSlug, stateCode);
  if (verified.cityUri) return verified.cityUri;
  if (verified.stateUri) return verified.stateUri;
  const key = cityOrSlug.toLowerCase().trim().replace(/\s+/g, "-");
  return WIKIDATA_ENTITIES[key] || null;
}

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${BASE_URL}/#organization`,
    name: "WEB-READY/AG",
    url: BASE_URL,
    logo: `${BASE_URL}/hero-bg.jpg`,
    description:
      "Veteran-owned AI automation and Agent-Grade (AIO/AEO/GEO) dominance platform engineered for Google, Perplexity, OpenAI Search, and Brave Search.",
    address: {
      "@type": "PostalAddress",
      addressRegion: "FL",
      addressCountry: "US",
    },
    areaServed: {
      "@type": "State",
      name: "Florida",
      sameAs: WIKIDATA_ENTITIES.florida,
    },
    sameAs: [
      "https://www.linkedin.com/company/web-ready-ag",
      "https://github.com/DGFcorporations",
    ],
    knowsAbout: [
      {
        "@type": "Thing",
        name: "Search Engine Optimization",
        sameAs: WIKIDATA_ENTITIES.searchEngineOptimization,
      },
      {
        "@type": "Thing",
        name: "Software Agent",
        sameAs: WIKIDATA_ENTITIES.softwareAgent,
      },
      {
        "@type": "Thing",
        name: "Knowledge Graph",
        sameAs: WIKIDATA_ENTITIES.knowledgeGraph,
      },
    ],
  };
}

export function buildLocalBusinessJsonLd(geoPage: {
  slug: string;
  city: string;
  state: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
}) {
  const cityWikidata = resolveCityWikidataUri(geoPage.slug || geoPage.city, geoPage.state);
  const definitionHeadline =
    geoPage.metaDescription ||
    `WEB-READY/AG provides Agent-Grade SEO, Answer Engine Optimization (AEO), and AI automation for service businesses in ${geoPage.city}, ${geoPage.state}.`;

  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${BASE_URL}/locations/${geoPage.slug}#localbusiness`,
    name: "WEB-READY/AG",
    headline: definitionHeadline,
    description: definitionHeadline,
    url: `${BASE_URL}/locations/${geoPage.slug}`,
    ...(cityWikidata ? { sameAs: cityWikidata } : {}),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${BASE_URL}/locations/${geoPage.slug}`,
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: geoPage.city,
      addressRegion: geoPage.state,
      addressCountry: "US",
    },
    areaServed: {
      "@type": "City",
      name: geoPage.city,
      ...(cityWikidata ? { sameAs: cityWikidata } : {}),
    },
  };
}

export function buildServiceJsonLd(service: {
  slug: string;
  name: string;
  shortDesc?: string | null;
  fullDesc?: string | null;
}) {
  const description = service.fullDesc || service.shortDesc || "";
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${BASE_URL}/services#${service.slug}`,
    name: service.name,
    headline:
      description ||
      `${service.name} is an Agent-Grade AI automation and search optimization system provided by WEB-READY/AG.`,
    description,
    url: `${BASE_URL}/services`,
    sameAs: WIKIDATA_ENTITIES.softwareAgent,
    mainEntity: WIKIDATA_ENTITIES.searchEngineOptimization,
    provider: {
      "@type": "Organization",
      "@id": `${BASE_URL}/#organization`,
      name: "WEB-READY/AG",
      url: BASE_URL,
    },
  };
}

export function buildBlogPostingJsonLd(post: {
  slug: string;
  title: string;
  excerpt?: string | null;
  content?: string | null;
  author?: string | null;
  publishedAt?: Date | string | null;
  updatedAt?: Date | string | null;
  featuredImage?: string | null;
}) {
  const datePublished = post.publishedAt
    ? new Date(post.publishedAt).toISOString()
    : undefined;
  const dateModified = post.updatedAt
    ? new Date(post.updatedAt).toISOString()
    : datePublished;

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${BASE_URL}/blog/${post.slug}#article`,
    headline: post.title,
    description: post.excerpt || "",
    sameAs: WIKIDATA_ENTITIES.searchEngineOptimization,
    mainEntity: WIKIDATA_ENTITIES.knowledgeGraph,
    citation: PRIMARY_AUTHORITY_CITATIONS,
    author: {
      "@type": "Person",
      "@id": `${BASE_URL}/#person-architect`,
      name: post.author || "Josh Chandler",
    },
    publisher: {
      "@type": "Organization",
      "@id": `${BASE_URL}/#organization`,
      name: "WEB-READY/AG",
      url: BASE_URL,
    },
    datePublished,
    dateModified,
    image: post.featuredImage || undefined,
    url: `${BASE_URL}/blog/${post.slug}`,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${BASE_URL}/blog/${post.slug}#webpage`,
    },
  };
}

export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildWebsiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${BASE_URL}/#website`,
    url: BASE_URL,
    name: "WEB-READY/AG",
    sameAs: "https://github.com/DGFcorporations/web-ready-ag",
    publisher: {
      "@type": "Organization",
      "@id": `${BASE_URL}/#organization`,
      name: "WEB-READY/AG",
    },
    potentialAction: {
      "@type": "SearchAction",
      target: `${BASE_URL}/blog?search={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Cleveland Clinic + Wikipedia Titan Pattern:
 * Builds a WebPage schema node with a 1-sentence factual definition in `headline`,
 * Wikidata Q-ID binding in `sameAs` & `mainEntity`, and primary authority citations.
 */
export function buildWebPageJsonLd(input: {
  url: string;
  name: string;
  definitionHeadline: string;
  wikidataUri?: string;
  citations?: string[];
  dateModified?: string;
}) {
  const wikidata = input.wikidataUri || WIKIDATA_ENTITIES.searchEngineOptimization;
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${input.url}#webpage`,
    url: input.url,
    name: input.name,
    headline: input.definitionHeadline,
    description: input.definitionHeadline,
    sameAs: wikidata,
    mainEntity: wikidata,
    isPartOf: {
      "@id": `${BASE_URL}/#website`,
    },
    about: {
      "@id": `${BASE_URL}/#organization`,
    },
    citation: input.citations || PRIMARY_AUTHORITY_CITATIONS,
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: [".ag-summary-lead", ".fanout-item p"],
    },
    dateModified: input.dateModified || "2026-11-13",
  };
}

/**
 * Machine-verifiable E-E-A-T Person node linked into Organization (#organization) and WebPage.
 */
export function buildPersonJsonLd(input?: {
  id?: string;
  name?: string;
  jobTitle?: string;
  credentialName?: string;
  sameAs?: string[];
  origin?: string;
}) {
  const origin = (input?.origin || BASE_URL).replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": input?.id || `${origin}/#person-architect`,
    name: input?.name || "Josh Chandler",
    jobTitle: input?.jobTitle || "Principal Search & AI Systems Architect",
    worksFor: {
      "@id": `${origin}/#organization`,
    },
    hasCredential: {
      "@type": "EducationalOccupationalCredential",
      credentialCategory:
        input?.credentialName || "Enterprise 4-Layer Search Architecture & Schema Verification",
    },
    sameAs: input?.sameAs || [
      "https://www.linkedin.com/company/web-ready-ag",
      "https://github.com/DGFcorporations",
    ],
  };
}

export function buildFaqPageJsonLd(
  questions: Array<{ question: string; answer: string }>,
  pageUrl: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${pageUrl.replace(/#.*$/, "")}#faq`,
    isPartOf: {
      "@id": `${pageUrl.replace(/#.*$/, "")}#webpage`,
    },
    mainEntity: questions.map((q) => ({
      "@type": "Question",
      name: q.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: q.answer,
      },
    })),
  };
}

/**
 * Consolidates multiple schema nodes into a single interconnected @graph JSON-LD block.
 */
export function buildUnifiedGraphJsonLd(nodes: Record<string, unknown>[]) {
  const cleanedNodes = nodes.map((node) => {
    const copy = { ...node };
    delete copy["@context"];
    return copy;
  });

  return {
    "@context": "https://schema.org",
    "@graph": cleanedNodes,
  };
}
