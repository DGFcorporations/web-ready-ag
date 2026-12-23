/**
 * WebReady AG classic audit dimensions: each of the 74 checks maps to one of the
 * 7 WebReady layers and one of the 4 engines (SEO, AEO, GEO, AIO). Kept browser-safe
 * so the UI can show the scoring model without importing the Node-only engine.
 */

import type { CategoryId, EngineId } from "./types";

export interface LayerDimensionInfo {
  layerNumber: number;
  name: string;
  description: string;
}

export interface EngineDimensionInfo {
  id: EngineId;
  name: string;
  description: string;
}

export const DIMENSION_LAYERS: LayerDimensionInfo[] = [
  {
    layerNumber: 1,
    name: "Edge speed, bot allowlist and crawl fence",
    description: "Fast HTML delivery, safe machine access and clean transport.",
  },
  {
    layerNumber: 2,
    name: "Entity graph",
    description: "Schema markup that names the publisher and its entities.",
  },
  {
    layerNumber: 3,
    name: "Programmatic matrix and link mesh",
    description: "Indexable URLs, canonicals, sitemaps and a clean internal link graph.",
  },
  {
    layerNumber: 4,
    name: "Data floor and citations",
    description: "Readable depth, facts, dates and machine-readable content.",
  },
  {
    layerNumber: 5,
    name: "Top-of-DOM answer content and llms.txt",
    description: "Titles, headings, answer-ready markup and the llms.txt manifest.",
  },
  {
    layerNumber: 6,
    name: "Omnichannel consensus",
    description: "Social profiles, share cards and cross-platform signals.",
  },
  {
    layerNumber: 7,
    name: "Sentinel, security and analytics",
    description: "Security headers, email authentication, privacy and measurement.",
  },
];

export const DIMENSION_ENGINES: EngineDimensionInfo[] = [
  {
    id: "seo",
    name: "SEO",
    description: "Search engine optimization: crawl, index, links, speed and trust.",
  },
  {
    id: "aeo",
    name: "AEO",
    description: "Answer engine optimization: clear answers, headings, labels and snippets.",
  },
  {
    id: "geo",
    name: "GEO",
    description: "Generative engine optimization: entities, depth, freshness and llms.txt.",
  },
  {
    id: "aio",
    name: "AIO",
    description: "AI infrastructure optimization: crawler access, transport security and privacy.",
  },
];

export interface CheckDimension {
  layer: number;
  engine: EngineId;
}

/** Every classic check id mapped to exactly one layer and one engine. */
export const CHECK_DIMENSIONS: Record<string, CheckDimension> = {
  // On-page (19)
  title: { layer: 5, engine: "aeo" },
  "meta-description": { layer: 5, engine: "aeo" },
  "serp-preview": { layer: 5, engine: "aeo" },
  h1: { layer: 5, engine: "aeo" },
  headings: { layer: 5, engine: "aeo" },
  "content-length": { layer: 4, engine: "geo" },
  keywords: { layer: 4, engine: "geo" },
  "image-alt": { layer: 5, engine: "aeo" },
  canonical: { layer: 3, engine: "seo" },
  indexable: { layer: 3, engine: "seo" },
  "robots-txt": { layer: 1, engine: "aio" },
  sitemap: { layer: 3, engine: "seo" },
  "structured-data": { layer: 2, engine: "geo" },
  lang: { layer: 3, engine: "seo" },
  hreflang: { layer: 3, engine: "seo" },
  analytics: { layer: 7, engine: "seo" },
  "friendly-url": { layer: 3, engine: "seo" },
  doctype: { layer: 3, engine: "seo" },
  local: { layer: 2, engine: "geo" },

  // Links (4)
  "broken-links": { layer: 3, engine: "seo" },
  "link-count": { layer: 3, engine: "seo" },
  "anchor-text": { layer: 3, engine: "aeo" },
  "internal-nofollow": { layer: 3, engine: "seo" },

  // Usability (14)
  viewport: { layer: 1, engine: "seo" },
  rendering: { layer: 1, engine: "seo" },
  "accessibility-score": { layer: 5, engine: "aeo" },
  labels: { layer: 5, engine: "aeo" },
  favicon: { layer: 5, engine: "seo" },
  "apple-touch-icon": { layer: 5, engine: "seo" },
  "web-manifest": { layer: 5, engine: "seo" },
  "theme-color": { layer: 5, engine: "seo" },
  "font-size": { layer: 5, engine: "aeo" },
  iframes: { layer: 1, engine: "seo" },
  plugins: { layer: 1, engine: "seo" },
  "email-privacy": { layer: 7, engine: "aio" },
  "deprecated-html": { layer: 3, engine: "seo" },
  "inline-styles": { layer: 1, engine: "seo" },

  // Performance (15)
  "web-vitals": { layer: 1, engine: "seo" },
  "response-time": { layer: 1, engine: "seo" },
  "load-time": { layer: 1, engine: "seo" },
  "page-size": { layer: 1, engine: "seo" },
  requests: { layer: 1, engine: "seo" },
  compression: { layer: 1, engine: "seo" },
  http2: { layer: 1, engine: "seo" },
  images: { layer: 1, engine: "seo" },
  caching: { layer: 1, engine: "seo" },
  minification: { layer: 1, engine: "seo" },
  "render-blocking": { layer: 1, engine: "seo" },
  redirects: { layer: 3, engine: "seo" },
  "image-dimensions": { layer: 1, engine: "seo" },
  "lazy-loading": { layer: 1, engine: "seo" },
  "dom-size": { layer: 1, engine: "seo" },

  // Social (5)
  "open-graph": { layer: 6, engine: "geo" },
  "og-image": { layer: 6, engine: "geo" },
  "twitter-card": { layer: 6, engine: "geo" },
  "social-profiles": { layer: 6, engine: "geo" },
  "ad-pixels": { layer: 6, engine: "seo" },

  // Security (10)
  https: { layer: 1, engine: "aio" },
  "https-redirect": { layer: 1, engine: "aio" },
  "ssl-certificate": { layer: 1, engine: "aio" },
  "mixed-content": { layer: 1, engine: "aio" },
  hsts: { layer: 7, engine: "aio" },
  "security-headers": { layer: 7, engine: "aio" },
  "email-auth": { layer: 7, engine: "aio" },
  cookies: { layer: 7, engine: "aio" },
  "server-signature": { layer: 7, engine: "aio" },
  server: { layer: 7, engine: "aio" },

  // AI search (7)
  "ai-crawlers": { layer: 1, engine: "aio" },
  "llms-txt": { layer: 5, engine: "geo" },
  "content-in-html": { layer: 4, engine: "geo" },
  "semantic-html": { layer: 5, engine: "aeo" },
  "entity-schema": { layer: 2, engine: "geo" },
  freshness: { layer: 4, engine: "geo" },
  snippets: { layer: 5, engine: "aeo" },
};

const CATEGORY_FALLBACK_ENGINE: Record<CategoryId, EngineId> = {
  onpage: "seo",
  links: "seo",
  usability: "aeo",
  performance: "seo",
  social: "geo",
  security: "aio",
  ai: "aio",
};

/** Mapping for a check id, with a safe fallback for check-group error rows. */
export function dimensionForCheck(id: string, category: CategoryId): CheckDimension {
  return CHECK_DIMENSIONS[id] ?? { layer: 7, engine: CATEGORY_FALLBACK_ENGINE[category] ?? "seo" };
}
