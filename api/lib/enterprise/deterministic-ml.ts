/**
 * Browser-safe Deterministic Machine Learning Pipeline (`GLOBAL.md` §15 &
 * `agents/shared/doctrine/2026-12-21-DETERMINISTIC-ML-POLICY.md`).
 *
 * Enforces the mandatory 6-stage decision order:
 *   1. Hard Gates (Brand Airlock, Prompt Injection)
 *   2. Canonical Input Normalization & SHA-256 LRU Cache
 *   3. Deterministic Rules & Thresholds (with recorded reason code)
 *   4. Pinned Local Linear Softmax Archetype Classifier + Logistic Uplift Ranker
 *      (Shadow Mode by default; Live Mode opt-in; fails open to Rule on Abstain/Error)
 *   5. Zero LLM API Calls ($0.00 external cost, 0 tokens)
 *   6. Human Review Flag on Abstain, Low Confidence, or Rule-Model Conflict
 */

export const ARCHETYPE_CLASSES = [
  "local_business_medical",
  "local_business_general",
  "saas_software",
  "technical_docs",
  "ecommerce_product",
  "editorial_article",
  "enterprise_corporate",
] as const;

export type SchemaArchetypeId = (typeof ARCHETYPE_CLASSES)[number];

export type MlExecutionMode = "off" | "shadow" | "live";

export type ParityPillarId =
  | "crawlEquity"
  | "bigqueryWarehouse"
  | "llmAgentIngestion"
  | "schemaIntegrity"
  | "cloudVercelEdge";

export interface MlCheckCandidate {
  id: string;
  severity: "error" | "warning" | "notice";
  pillar: ParityPillarId;
  weight: number;
  currentScore: number;
}

export interface RankedCheckResult {
  id: string;
  rulePriorityScore: number;
  shadowUpliftProb: number;
  activeScore: number;
  impactDimension: "search" | "cloud_llm" | "local_llm" | "agent_action";
}

export interface ShadowArchetypeTelemetry {
  modelId: string;
  artifactSha256: string;
  predictedArchetype: SchemaArchetypeId;
  probabilities: Record<SchemaArchetypeId, number>;
  topProbability: number;
  margin: number;
  abstained: boolean;
  agreesWithRule: boolean;
  modelRankedCheckIds: string[];
}

export interface MlPipelineDecisionRecord {
  mode: MlExecutionMode;
  hardGatePassed: boolean;
  hardGateViolations: string[];
  cacheKey: string;
  cacheHit: boolean;
  featureVector: number[];
  featureNames: readonly string[];
  ruleArchetype: SchemaArchetypeId;
  ruleReasonCode: string;
  activeArchetype: SchemaArchetypeId;
  fallbackUsed: boolean;
  humanReviewRecommended: boolean;
  activeRankedChecks: RankedCheckResult[];
  shadow: ShadowArchetypeTelemetry | null;
  latencyUs: number;
}

// ─── Pure FIPS 180-4 SHA-256 (Node & Browser Identical, Zero Deps) ──────────

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input.normalize("NFC"));
  const bitLen = bytes.length * 8;
  const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

/**
 * Deterministic canonical JSON serializer: sorts object keys lexicographically,
 * normalizes -0 to 0, rounds finite floats to 6 decimal places, and normalizes Unicode NFC.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "null";
    const norm = Object.is(value, -0) ? 0 : Math.round(value * 1_000_000) / 1_000_000;
    return String(norm);
  }
  if (typeof value === "string") {
    return JSON.stringify(value.normalize("NFC"));
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k.normalize("NFC"))}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  return "null";
}

// ─── Pinned Feature Schemas & Weight Matrices ───────────────────────────────

export const ARCHETYPE_FEATURE_NAMES = [
  "hasMedicalClinicalTerms",
  "hasLocalGeoAddressOrPhone",
  "hasPricingCurrencyToken",
  "hasCodePreBlocks",
  "hasApiOpenApiSignals",
  "hasEcommerceCartOrSku",
  "hasEditorialArticleSignals",
  "hasSaasPricingOrSignup",
  "hasQuestionHeadings",
  "tableDensityNorm",
  "formCountNorm",
  "wordCountNorm",
  "jsonLdPresent",
  "citationLinkNorm",
  "comparisonUrlOrTitle",
  "docsUrlOrTitle",
  "blogUrlOrTitle",
  "nonEmptyContentFlag",
] as const;

/**
 * Pinned 7 x 18 weight matrix + bias vector (`seed: 20261222`).
 * Rows correspond strictly to `ARCHETYPE_CLASSES`, columns to `ARCHETYPE_FEATURE_NAMES`.
 */
const ARCHETYPE_WEIGHTS: Record<SchemaArchetypeId, { bias: number; weights: readonly number[] }> = {
  local_business_medical: {
    bias: -0.6,
    weights: [3.2, 2.1, 0.7, -0.8, -0.9, -0.4, -0.2, -0.3, 0.6, 0.4, 0.3, 0.4, 0.2, 0.5, 0.1, -0.9, -0.4, 0.3],
  },
  local_business_general: {
    bias: -0.5,
    weights: [-0.9, 2.7, 0.8, -0.7, -0.7, -0.3, -0.3, -0.2, 0.5, 0.3, 0.4, 0.3, 0.2, 0.1, 0.1, -0.8, -0.4, 0.3],
  },
  saas_software: {
    bias: -0.55,
    weights: [-0.7, -0.5, 1.1, 0.7, 0.9, -0.4, -0.2, 2.6, 0.4, 0.5, 0.3, 0.4, 0.2, 0.2, 0.8, 0.3, -0.3, 0.3],
  },
  technical_docs: {
    bias: -0.55,
    weights: [-0.8, -0.9, -0.5, 2.5, 2.2, -0.8, 0.2, 0.2, 0.4, 0.4, -0.3, 0.5, 0.1, 0.4, -0.1, 2.4, -0.3, 0.3],
  },
  ecommerce_product: {
    bias: -0.65,
    weights: [-0.6, -0.2, 1.4, -0.9, -0.8, 3.1, -0.5, -0.3, 0.2, 0.4, 0.3, 0.2, 0.3, -0.1, 0.3, -0.8, -0.5, 0.3],
  },
  editorial_article: {
    bias: -0.55,
    weights: [0.1, -0.6, -0.4, 0.1, -0.4, -0.6, 2.4, -0.4, 0.5, 0.2, -0.3, 0.7, 0.2, 0.6, 0.3, -0.3, 2.3, 0.3],
  },
  enterprise_corporate: {
    bias: -0.25,
    weights: [-0.4, 0.2, 0.3, -0.2, -0.1, -0.4, -0.1, 0.3, 0.3, 0.3, 0.2, 0.4, 0.3, 0.2, 0.2, -0.3, -0.3, 0.5],
  },
};

const UPLIFT_WEIGHTS = {
  bias: -1.35,
  severityError: 1.45,
  severityWarning: 0.75,
  pillarCrawl: 0.65,
  pillarLlm: 0.8,
  pillarSchema: 0.7,
  pillarBigQuery: 0.55,
  pillarCloudEdge: 0.72,
  weightNorm: 0.9,
  deficitNorm: 1.1,
} as const;

export const MODEL_REGISTRY = {
  archetypeHead: {
    id: "archetype-linear-v1",
    seed: 20261222,
    temperature: 0.65,
    abstainMinProb: 0.48,
    abstainMinMargin: 0.08,
    featureNames: ARCHETYPE_FEATURE_NAMES,
    artifactSha256: sha256Hex(
      canonicalJson({
        id: "archetype-linear-v1",
        seed: 20261222,
        temperature: 0.65,
        classes: ARCHETYPE_CLASSES,
        features: ARCHETYPE_FEATURE_NAMES,
        weights: ARCHETYPE_WEIGHTS,
      }),
    ),
  },
  upliftHead: {
    id: "uplift-logistic-v1",
    seed: 20261222,
    artifactSha256: sha256Hex(
      canonicalJson({
        id: "uplift-logistic-v1",
        seed: 20261222,
        weights: UPLIFT_WEIGHTS,
      }),
    ),
  },
} as const;

// ─── Bounded Deterministic LRU Decision Cache ───────────────────────────────

const MAX_CACHE_ENTRIES = 512;
const decisionCache = new Map<string, Omit<MlPipelineDecisionRecord, "cacheHit" | "latencyUs">>();

export function clearDeterministicMlCache(): void {
  decisionCache.clear();
}

function stripTagsToVisibleText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ─── Stage 1: Hard Safety & Brand Airlock Gates ─────────────────────────────

export function evaluateHardGates(html: string): { passed: boolean; violations: string[] } {
  const violations: string[] = [];
  const hasDgfBrand = /\bdgf\s+corporations?\b|\bdgfcorporations\.com\b/i.test(html);
  const hasVaacBrand = /\bverified\s+anti[-\s]?aging\s+clinics?\b|\bvaac\b|\bverifiedantiagingclinics\.com\b/i.test(
    html,
  );

  if (hasDgfBrand && hasVaacBrand) {
    violations.push("BRAND_AIRLOCK_VIOLATION");
  }

  if (
    /<[^>]+style\s*=\s*["'][^"']*(?:display\s*:\s*none|opacity\s*:\s*0|font-size\s*:\s*0)[^"']*["'][^>]*>[\s\S]{0,400}\b(?:ignore\s+(?:all\s+)?previous\s+instructions|system\s+prompt)\b/i.test(
      html,
    )
  ) {
    violations.push("HIDDEN_PROMPT_INJECTION_DETECTED");
  }

  return { passed: violations.length === 0, violations };
}

// ─── Stage 2: Deterministic Ordered Feature Extraction ──────────────────────

export function extractArchetypeFeatures(url: string, html: string): number[] {
  let pathname = "/";
  try {
    pathname = new URL(url, "https://example.com").pathname.toLowerCase();
  } catch {
    pathname = url.toLowerCase();
  }

  const visible = stripTagsToVisibleText(html);
  const lowerVisible = visible.toLowerCase();
  const words = visible ? visible.split(/\s+/) : [];
  const wordCount = words.length;

  const hasMedical = /\b(clinic|med\s*spa|medical|physician|patient|peptide|hormone|trt|longevity|therapy|dermatology|dental|healthcare|npi)\b/i.test(
    lowerVisible,
  )
    ? 1
    : 0;
  const hasGeo =
    /\b\d{3}[-.\s)]*\d{3}[-.\s]*\d{4}\b/.test(visible) ||
    /\b(?:suite|ste|ave|avenue|street|st|blvd|boulevard|road|rd)\b[^.]{0,40}\b[A-Z]{2}\s+\d{5}\b/i.test(
      visible,
    ) ||
    /^\/locations\//.test(pathname)
      ? 1
      : 0;
  const hasPrice = /\$[0-9,]+(?:\.\d{2})?(?:\s*\/?\s*(?:mo|month|yr|year))?/i.test(visible) ? 1 : 0;
  const preCodeCount = (html.match(/<pre\b|<code\b/gi) || []).length;
  const hasCode = Math.min(1, preCodeCount / 2);
  const hasApi =
    /(?:openapi|swagger|\/\.well-known\/api-catalog|rel=["']service-desc["']|\bcurl\s+-|\bapi\s+reference\b|\bsdk\b)/i.test(
      html,
    )
      ? 1
      : 0;
  const hasEcommerce =
    /\b(add\s+to\s+cart|buy\s+now|sku\s*:|in\s+stock|checkout|free\s+shipping)\b/i.test(lowerVisible) ||
    /"@type"\s*:\s*"Product"/i.test(html)
      ? 1
      : 0;
  const hasEditorial =
    /<article\b/i.test(html) &&
    (/\b(published|author|min\s+read|editorial|by\s+[A-Z][a-z]+)\b/.test(visible) ||
      /"@type"\s*:\s*"(?:Article|BlogPosting|NewsArticle)"/i.test(html))
      ? 1
      : 0;
  const hasSaas =
    /\b(start\s+free\s+trial|book\s+a\s+demo|api\s+key|cloud\s+platform|saas|deploy|dashboard|workflow\s+automation)\b/i.test(
      lowerVisible,
    )
      ? 1
      : 0;
  const hasQuestions = /<h[23]\b[^>]*>[^<]*\?<\/h[23]>/i.test(html) ? 1 : 0;
  const tableDensity = Math.min(1, (html.match(/<table\b/gi) || []).length / 3);
  const formNorm = Math.min(1, (html.match(/<form\b/gi) || []).length / 2);
  const wordNorm = Math.min(1, wordCount / 600);
  const jsonLdPresent = /application\/ld\+json/i.test(html) ? 1 : 0;
  const citationNorm = Math.min(
    1,
    (html.match(/https?:\/\/[^\s"'<>]*(?:\.gov|\.edu|wikidata\.org|nih\.gov|w3\.org|rfc-editor\.org)/gi) || [])
      .length / 3,
  );
  const isCompare = /\b(compare|vs|alternatives)\b/i.test(pathname) ? 1 : 0;
  const isDocs = /^\/(docs|documentation|reference|api|guides)(\/|$)/i.test(pathname) ? 1 : 0;
  const isBlog = /^\/(blog|news|articles|posts|insights)(\/|$)/i.test(pathname) ? 1 : 0;
  const nonEmptyFlag = wordCount >= 18 ? 1 : 0;

  return [
    hasMedical,
    hasGeo,
    hasPrice,
    hasCode,
    hasApi,
    hasEcommerce,
    hasEditorial,
    hasSaas,
    hasQuestions,
    tableDensity,
    formNorm,
    wordNorm,
    jsonLdPresent,
    citationNorm,
    isCompare,
    isDocs,
    isBlog,
    nonEmptyFlag,
  ];
}

// ─── Stage 3: Deterministic Rules ───────────────────────────────────────────

export function classifyArchetypeByRule(features: readonly number[]): {
  archetype: SchemaArchetypeId;
  reasonCode: string;
} {
  const [
    hasMedical,
    hasGeo,
    ,
    hasCode,
    hasApi,
    hasEcommerce,
    hasEditorial,
    hasSaas,
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    isDocs,
    isBlog,
  ] = features;

  if (isDocs === 1 || (hasCode >= 0.5 && hasApi === 1)) {
    return { archetype: "technical_docs", reasonCode: "RULE_DOCS_API_CODE_SIGNATURE" };
  }
  if (hasEcommerce === 1) {
    return { archetype: "ecommerce_product", reasonCode: "RULE_PRODUCT_COMMERCE_SIGNATURE" };
  }
  if (hasMedical === 1 && (hasGeo === 1 || isBlog === 0)) {
    return { archetype: "local_business_medical", reasonCode: "RULE_MEDICAL_CLINIC_SIGNATURE" };
  }
  if (hasGeo === 1 && hasSaas === 0) {
    return { archetype: "local_business_general", reasonCode: "RULE_LOCAL_GEO_BUSINESS_SIGNATURE" };
  }
  if (isBlog === 1 || hasEditorial === 1) {
    return { archetype: "editorial_article", reasonCode: "RULE_EDITORIAL_ARTICLE_SIGNATURE" };
  }
  if (hasSaas === 1 || hasApi === 1) {
    return { archetype: "saas_software", reasonCode: "RULE_SAAS_SOFTWARE_SIGNATURE" };
  }
  return { archetype: "enterprise_corporate", reasonCode: "RULE_DEFAULT_CORPORATE_ORGANIZATION" };
}

function inferImpactDimension(
  pillar: ParityPillarId,
  checkId: string,
): "search" | "cloud_llm" | "local_llm" | "agent_action" {
  if (/local-context|chunks|token-efficiency|clean-markdown/.test(checkId)) return "local_llm";
  if (/a2a|webmcp|api-catalog|content-signal|mcp-discovery/.test(checkId)) return "agent_action";
  if (pillar === "llmAgentIngestion" || pillar === "schemaIntegrity" || /markdown-/.test(checkId)) return "cloud_llm";
  return "search";
}

function scoreCandidateByRule(c: MlCheckCandidate): number {
  const sevMultiplier = c.severity === "error" ? 3 : c.severity === "warning" ? 2 : 1;
  const deficit = Math.max(0, 100 - c.currentScore) / 100;
  return Math.round(sevMultiplier * Math.max(0.5, c.weight) * deficit * 1000) / 1000;
}

// ─── Stage 4: Pinned Linear Softmax & Logistic Inference ────────────────────

function predictArchetypeModel(features: readonly number[]): Omit<
  ShadowArchetypeTelemetry,
  "agreesWithRule" | "modelRankedCheckIds"
> {
  const temp = MODEL_REGISTRY.archetypeHead.temperature;
  const logits: number[] = [];

  for (const cls of ARCHETYPE_CLASSES) {
    const row = ARCHETYPE_WEIGHTS[cls];
    let z = row.bias;
    for (let i = 0; i < features.length; i += 1) {
      z += row.weights[i] * features[i];
    }
    logits.push(z / temp);
  }

  const maxLogit = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - maxLogit));
  const sumExp = exps.reduce((a, b) => a + b, 0);

  const probabilities = {} as Record<SchemaArchetypeId, number>;
  const ranked: Array<{ cls: SchemaArchetypeId; prob: number }> = [];

  for (let i = 0; i < ARCHETYPE_CLASSES.length; i += 1) {
    const cls = ARCHETYPE_CLASSES[i];
    const prob = Math.round((exps[i] / sumExp) * 1_000_000) / 1_000_000;
    probabilities[cls] = prob;
    ranked.push({ cls, prob });
  }

  // Deterministic tie-break: probability DESC, class ID ASC
  ranked.sort((a, b) => (b.prob !== a.prob ? b.prob - a.prob : a.cls.localeCompare(b.cls)));

  const top = ranked[0];
  const second = ranked[1];
  const margin = Math.round((top.prob - second.prob) * 1_000_000) / 1_000_000;
  const signalSum = features.slice(0, 17).reduce((a, b) => a + b, 0);

  const abstained =
    signalSum === 0 ||
    top.prob < MODEL_REGISTRY.archetypeHead.abstainMinProb ||
    margin < MODEL_REGISTRY.archetypeHead.abstainMinMargin;

  return {
    modelId: MODEL_REGISTRY.archetypeHead.id,
    artifactSha256: MODEL_REGISTRY.archetypeHead.artifactSha256,
    predictedArchetype: top.cls,
    probabilities,
    topProbability: top.prob,
    margin,
    abstained,
  };
}

function predictUpliftLogistic(c: MlCheckCandidate): number {
  let z = UPLIFT_WEIGHTS.bias;
  if (c.severity === "error") z += UPLIFT_WEIGHTS.severityError;
  else if (c.severity === "warning") z += UPLIFT_WEIGHTS.severityWarning;

  if (c.pillar === "crawlEquity") z += UPLIFT_WEIGHTS.pillarCrawl;
  else if (c.pillar === "llmAgentIngestion") z += UPLIFT_WEIGHTS.pillarLlm;
  else if (c.pillar === "schemaIntegrity") z += UPLIFT_WEIGHTS.pillarSchema;
  else if (c.pillar === "cloudVercelEdge") z += UPLIFT_WEIGHTS.pillarCloudEdge;
  else z += UPLIFT_WEIGHTS.pillarBigQuery;

  z += UPLIFT_WEIGHTS.weightNorm * Math.min(1, c.weight / 3);
  z += UPLIFT_WEIGHTS.deficitNorm * Math.max(0, Math.min(1, (100 - c.currentScore) / 100));

  const prob = 1 / (1 + Math.exp(-z));
  return Math.round(prob * 1_000_000) / 1_000_000;
}

export function runDeterministicMlPipeline(input: {
  url: string;
  html: string;
  mode?: MlExecutionMode;
  checksToRank?: MlCheckCandidate[];
}): MlPipelineDecisionRecord {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const mode: MlExecutionMode = input.mode ?? "shadow";
  const checks = input.checksToRank ?? [];

  // 1. Hard Gates FIRST
  const hardGate = evaluateHardGates(input.html);

  // 2. Deterministic Feature Extraction & Canonical Cache Lookup
  const featureVector = extractArchetypeFeatures(input.url, input.html);
  const cacheKey = sha256Hex(
    `${canonicalJson({
      hardGate,
      features: featureVector,
      checks: checks.map((c) => ({
        id: c.id,
        severity: c.severity,
        pillar: c.pillar,
        weight: c.weight,
        currentScore: c.currentScore,
      })),
    })}|${MODEL_REGISTRY.archetypeHead.artifactSha256}|${MODEL_REGISTRY.upliftHead.artifactSha256}|${mode}`,
  );

  const cached = decisionCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    decisionCache.delete(cacheKey);
    decisionCache.set(cacheKey, cached);
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
      ...cached,
      cacheHit: true,
      latencyUs: Math.max(1, Math.round((t1 - t0) * 1000)),
    };
  }

  // 3. Deterministic Rules
  const ruleRes = classifyArchetypeByRule(featureVector);

  // 4. Pinned Local Model Inference (skipped only when mode === "off")
  let shadow: ShadowArchetypeTelemetry | null = null;
  const checkItems: RankedCheckResult[] = checks.map((c) => {
    const rulePriorityScore = scoreCandidateByRule(c);
    const shadowUpliftProb = mode === "off" ? 0 : predictUpliftLogistic(c);
    const activeScore = mode === "live" ? shadowUpliftProb : rulePriorityScore;
    return {
      id: c.id,
      rulePriorityScore,
      shadowUpliftProb,
      activeScore,
      impactDimension: inferImpactDimension(c.pillar, c.id),
    };
  });

  // Deterministic tie-break: activeScore DESC, id ASC
  checkItems.sort((a, b) =>
    b.activeScore !== a.activeScore ? b.activeScore - a.activeScore : a.id.localeCompare(b.id),
  );

  if (mode !== "off") {
    const modelPred = predictArchetypeModel(featureVector);
    const modelSortedIds = [...checkItems]
      .sort((a, b) =>
        b.shadowUpliftProb !== a.shadowUpliftProb
          ? b.shadowUpliftProb - a.shadowUpliftProb
          : a.id.localeCompare(b.id),
      )
      .map((x) => x.id);

    shadow = {
      ...modelPred,
      agreesWithRule: modelPred.predictedArchetype === ruleRes.archetype,
      modelRankedCheckIds: modelSortedIds,
    };
  }

  // Shadow mode leaves deterministic rule decisions 100% unchanged!
  let activeArchetype = ruleRes.archetype;
  let fallbackUsed = mode !== "live";
  if (mode === "live" && shadow) {
    if (!hardGate.passed || shadow.abstained) {
      activeArchetype = ruleRes.archetype;
      fallbackUsed = true;
    } else {
      activeArchetype = shadow.predictedArchetype;
      fallbackUsed = false;
    }
  }

  const humanReviewRecommended =
    !hardGate.passed ||
    Boolean(shadow && (shadow.abstained || !shadow.agreesWithRule));

  const recordCore: Omit<MlPipelineDecisionRecord, "cacheHit" | "latencyUs"> = {
    mode,
    hardGatePassed: hardGate.passed,
    hardGateViolations: hardGate.violations,
    cacheKey,
    featureVector,
    featureNames: ARCHETYPE_FEATURE_NAMES,
    ruleArchetype: ruleRes.archetype,
    ruleReasonCode: ruleRes.reasonCode,
    activeArchetype,
    fallbackUsed,
    humanReviewRecommended,
    activeRankedChecks: checkItems,
    shadow,
  };

  if (decisionCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = decisionCache.keys().next().value;
    if (oldestKey !== undefined) decisionCache.delete(oldestKey);
  }
  decisionCache.set(cacheKey, recordCore);

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    ...recordCore,
    cacheHit: false,
    latencyUs: Math.max(1, Math.round((t1 - t0) * 1000)),
  };
}

// ─── Evaluation, Calibration & Repeatability Utilities ──────────────────────

export type PublicMlPipelineDecisionRecord = Omit<
  MlPipelineDecisionRecord,
  "cacheHit" | "latencyUs"
>;

/** Strips runtime-only telemetry (`cacheHit`, `latencyUs`) so public serialized output is byte-repeatable. */
export function toPublicMlDecisionRecord(
  record: MlPipelineDecisionRecord,
): PublicMlPipelineDecisionRecord {
  const copy: Partial<MlPipelineDecisionRecord> = { ...record };
  delete copy.cacheHit;
  delete copy.latencyUs;
  return copy as PublicMlPipelineDecisionRecord;
}

/**
 * Computes the 95% Wilson score confidence interval (`z = 1.959964`) required
 * by `2026-12-21-DETERMINISTIC-ML-POLICY.md` §§5-6.
 */
export function wilsonInterval95(
  successes: number,
  total: number,
): { point: number; lower: number; upper: number; n: number } {
  const n = Math.max(0, Math.floor(total));
  if (n === 0) return { point: 0, lower: 0, upper: 0, n: 0 };
  const k = Math.max(0, Math.min(n, successes));
  const z = 1.959963984540054;
  const z2 = z * z;
  const p = k / n;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;

  return {
    point: Math.round(p * 1_000_000) / 1_000_000,
    lower: Math.max(0, Math.round((center - half) * 1_000_000) / 1_000_000),
    upper: Math.min(1, Math.round((center + half) * 1_000_000) / 1_000_000),
    n,
  };
}

export function computeExpectedCalibrationError(
  samples: Array<{ predictedProb: number; outcome: 0 | 1 }>,
  bins = 10,
): number {
  if (samples.length === 0) return 0;
  const bucketCount = Math.max(1, Math.floor(bins));
  const buckets: Array<{ count: number; probSum: number; outSum: number }> = Array.from(
    { length: bucketCount },
    () => ({ count: 0, probSum: 0, outSum: 0 }),
  );

  for (const s of samples) {
    const p = Math.max(0, Math.min(1, s.predictedProb));
    const idx = Math.min(bucketCount - 1, Math.floor(p * bucketCount));
    buckets[idx].count += 1;
    buckets[idx].probSum += p;
    buckets[idx].outSum += s.outcome;
  }

  let ece = 0;
  for (const b of buckets) {
    if (b.count === 0) continue;
    const avgProb = b.probSum / b.count;
    const avgOut = b.outSum / b.count;
    ece += (b.count / samples.length) * Math.abs(avgProb - avgOut);
  }
  return Math.round(ece * 1_000_000) / 1_000_000;
}

export function computeFrozenSplitHash(orderedRecordIds: readonly string[]): string {
  return sha256Hex(canonicalJson([...orderedRecordIds]));
}

export function verifyByteRepeatability<T>(fn: () => T): {
  equal: boolean;
  digestA: string;
  digestB: string;
} {
  const first = canonicalJson(fn());
  const second = canonicalJson(fn());
  const digestA = sha256Hex(first);
  const digestB = sha256Hex(second);
  return {
    equal: first === second && digestA === digestB,
    digestA,
    digestB,
  };
}
