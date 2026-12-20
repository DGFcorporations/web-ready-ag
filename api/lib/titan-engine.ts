import {
  INFOBOX_BYTE_BUDGET,
  findWikidataQids,
  hasBlockingRobotsMeta,
  hasContentNoSnippet,
  hasPromptInjection,
  hasScholarlyQidBinding,
  infoboxByteOffset,
} from "./titan-guards";
import type { HumanGradeAuditResult } from "./human-audit-types";
import { auditHumanGradePage } from "./human-auditor";
import {
  auditAgentReadiness,
  buildEnterpriseRobotsTxt,
  evaluateEnterprise4Layers,
  type AgentReadinessResult,
  type BotHttpProbeResult,
  type CanonicalEntityProfile,
  type CrawlLogEntry,
  type Enterprise4LayerReport,
  type ExternalEntitySnapshot,
  type GeoPromptRunInput,
  type RedirectHop,
  type WellKnownFetch,
} from "./enterprise";

export interface WebAgLayerSpec {
  layerNumber: number;
  skillId: string;
  name: string;
  titanPattern: string;
  description: string;
  verificationGate: string;
}

export interface TargetEngineSpec {
  id: "google" | "perplexity" | "openai" | "braveClaude";
  name: string;
  crawlers: string[];
  primarySignal: string;
  titanBenchmark: string;
}

export interface LayerAuditResult {
  layerNumber: number;
  skillId: string;
  name: string;
  score: number;
  passed: boolean;
  checks: { label: string; passed: boolean }[];
  remediation: string[];
}

export interface TitanAuditInput {
  url: string;
  html: string;
  renderedHtml?: string;
  robotsTxt?: string;
  hasLlmsTxt?: boolean;
  hasLlmsFullTxt?: boolean;
  ttfbMs?: number;
  reachable?: boolean;
  httpStatus?: number | null;
  wafBlocked?: boolean;
  probeError?: string;
  cspHeader?: string;
  sitemapXml?: string;
  knownSitemapUrls?: string[];
  additionalPages?: Array<{ url: string; html: string }>;
  humanAuditResult?: HumanGradeAuditResult;
  redirectChain?: RedirectHop[];
  botProbes?: BotHttpProbeResult[];
  crawlLogs?: string | CrawlLogEntry[];
  geoPromptRuns?: GeoPromptRunInput[];
  canonicalEntity?: CanonicalEntityProfile;
  externalSources?: ExternalEntitySnapshot[];
  thirdPartyCitations90d?: number;
  favorableSentimentPct?: number;
  lcpMs?: number;
  inpMs?: number;
  cls?: number;
  pageHeaders?: Record<string, string>;
  apiCatalog?: WellKnownFetch | null;
  agentsJson?: WellKnownFetch | null;
  declaresPublicApi?: boolean;
}

export interface TitanAuditResult {
  url: string;
  overallScore: number;
  engineScores: {
    google: number;
    perplexity: number;
    openai: number;
    braveClaude: number;
  };
  layers: LayerAuditResult[];
  nextSingleLayerToExecute: {
    layerNumber: number;
    skillId: string;
    name: string;
    mode: "REMEDIATE" | "SENTINEL_LOOP";
    actions: string[];
  };
  humanGradeAudit?: HumanGradeAuditResult;
  enterpriseAudit?: Enterprise4LayerReport;
  agentReadiness?: AgentReadinessResult;
}

export const WEB_AG_LAYERS: WebAgLayerSpec[] = [
  {
    layerNumber: 1,
    skillId: "web-ag-edge-vitals",
    name: "Edge Speed, 12-Bot AI Allowlist & Parameter Crawl Fence",
    titanPattern: "Cleveland Clinic (297ms SSR + ?q= Fence) & Wikipedia (Zero-JS HTML)",
    description:
      "Pre-rendered semantic HTML inside #root (<150ms TTFB, 0.00 CLS), 12-bot AI search allowlist, and query-parameter crawl fence.",
    verificationGate: "npm test && npm run check && npx lighthouse <URL> --preset=mobile",
  },
  {
    layerNumber: 2,
    skillId: "web-ag-entity-graph",
    name: "Wikidata Q-ID Graph & Definition-in-Headline",
    titanPattern: "Wikipedia (sameAs/mainEntity Wikidata Q-ID) & Cleveland Clinic (Definition Headline)",
    description:
      "Interconnected JSON-LD @graph binding entities to Wikidata Q-IDs, 1-sentence factual definition in headline, and primary authority citations.",
    verificationGate: "npm test && npm run check",
  },
  {
    layerNumber: 3,
    skillId: "web-ag-programmatic-matrix",
    name: "Programmatic Matrix & IA Link Mesh",
    titanPattern: "Zocdoc, G2 & Zapier Combinatorial Taxonomy",
    description:
      "Combinatorial /{service}/{location} routes, self-referencing canonicals, BreadcrumbList JSON-LD, and zero-orphan internal link mesh.",
    verificationGate: "npm test && npm run build",
  },
  {
    layerNumber: 4,
    skillId: "web-ag-data-floor",
    name: "Proprietary Data Floor & Institutional Citations",
    titanPattern: "G2, Wise & NIH Primary Evidence Standard",
    description:
      "Transparent first-party pricing/feature matrices and primary institutional citations capturing the walled-garden vacuum.",
    verificationGate: "npm test && npm run check",
  },
  {
    layerNumber: 5,
    skillId: "web-ag-geo-extraction",
    name: "Top-of-DOM Infobox, H3 Question Fan-Out & llms.txt",
    titanPattern: "Wikipedia (<table class='entity-infobox'>) & Cleveland Clinic (5-Pillar x 10-H3 Fan-Out)",
    description:
      "Top-of-DOM key-value summary table in the first 5KB of HTML, literal question H3 subheadings, and /llms.txt + /llms-full.txt corpora.",
    verificationGate: "curl -sL <URL>/llms.txt && npm test",
  },
  {
    layerNumber: 6,
    skillId: "web-ag-consensus-engine",
    name: "Dual-Track Omnichannel Consensus",
    titanPattern: "Reddit/YouTube (Track A) + NIH/Brave Open Corpus (Track B)",
    description:
      "Dual-track Share of Model (SoM) expansion across community hubs (Google/Perplexity/OpenAI) and open technical corpora (Brave/Claude).",
    verificationGate: "npm test && npm run check",
  },
  {
    layerNumber: 7,
    skillId: "web-ag-sentinel-audit",
    name: "4-Engine Sentinel Pulse & Readiness Scorer",
    titanPattern: "Continuous 4-Engine Verification (Google, Perplexity, OpenAI, Brave/Claude)",
    description:
      "Deterministic readiness scoring across all 7 layers and 4 retrieval engines with automated single-layer drift remediation.",
    verificationGate: "npm test && npm run check",
  },
];

export const TARGET_ENGINES: TargetEngineSpec[] = [
  {
    id: "google",
    name: "Google Core & AI Overviews (Gemini)",
    crawlers: ["Googlebot", "Google-Extended"],
    primarySignal: "Core Web Vitals 100, PageRank Link Mesh, Wikidata @graph, Question H3 Fan-Out",
    titanBenchmark: "Wikipedia (#1), Reddit (#2), YouTube (#3), Amazon (#4), Cleveland Clinic (#5)",
  },
  {
    id: "perplexity",
    name: "Perplexity AI (Sonar)",
    crawlers: ["PerplexityBot", "Perplexity-User"],
    primarySignal: "Sub-200ms Zero-JS HTML, Top-of-DOM Infobox Table, Direct Factual Lead",
    titanBenchmark: "Reddit (#1), YouTube (#2), Wikipedia (#3), GitHub (#4), Cleveland Clinic/G2 (#5)",
  },
  {
    id: "openai",
    name: "OpenAI (ChatGPT Search)",
    crawlers: ["OAI-SearchBot", "ChatGPT-User", "GPTBot", "Bingbot"],
    primarySignal: "OAI-SearchBot Access, Wikidata Entity Co-Occurrence, Comparison Matrices, /llms.txt",
    titanBenchmark: "Wikipedia (#1), Reddit (#2), Forbes/Reuters (#3), G2/Clutch (#4), Official Docs (#5)",
  },
  {
    id: "braveClaude",
    name: "Brave Search & Claude (Anthropic)",
    crawlers: ["BraveBot", "Claude-SearchBot", "Claude-User", "ClaudeBot", "anthropic-ai"],
    primarySignal: "86.7% Brave Search Overlap, Primary Institutional Citations, Open /llms-full.txt Corpus",
    titanBenchmark: "NIH/PubMed (#1), Wikipedia (#2), Reuters/NYT (#3), GitHub/ArXiv (#4), First-Party Sites (#5)",
  },
];

export function buildCanonicalRobotsTxt(baseUrl = "https://web-ready.ag"): string {
  const cleanOrigin = baseUrl.replace(/\/+$/, "");
  return `${buildEnterpriseRobotsTxt(cleanOrigin).trimEnd()}
LLMs: ${cleanOrigin}/llms.txt
LLMs-Full: ${cleanOrigin}/llms-full.txt
`;
}

interface RobotsGroup {
  agents: string[];
  rules: { type: "allow" | "disallow"; path: string }[];
}

function parseRobotsGroups(robotsTxt: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let currentGroup: RobotsGroup | null = null;
  let seenRuleInCurrentGroup = false;

  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === "user-agent") {
      if (!currentGroup || seenRuleInCurrentGroup) {
        currentGroup = { agents: [], rules: [] };
        groups.push(currentGroup);
        seenRuleInCurrentGroup = false;
      }
      if (value) {
        currentGroup.agents.push(value.toLowerCase());
      }
    } else if (directive === "allow" || directive === "disallow") {
      if (!currentGroup) continue;
      seenRuleInCurrentGroup = true;
      currentGroup.rules.push({ type: directive, path: value });
    }
  }

  return groups;
}

/**
 * Evaluates whether a given bot user-agent is disallowed from crawling "/"
 * according to RFC 9309 (supports grouped User-agent headers and "*" fallback).
 */
export function isBotDisallowed(robotsTxt: string, botName: string): boolean {
  if (!robotsTxt) return false;
  const groups = parseRobotsGroups(robotsTxt);
  const target = botName.toLowerCase();

  const specificGroups = groups.filter((g) => g.agents.includes(target));
  const applicableGroups =
    specificGroups.length > 0
      ? specificGroups
      : groups.filter((g) => g.agents.includes("*"));

  if (applicableGroups.length === 0) return false;

  const rules = applicableGroups.flatMap((g) => g.rules);
  const hasRootAllow = rules.some((r) => r.type === "allow" && r.path === "/");
  if (hasRootAllow) return false;

  return rules.some((r) => r.type === "disallow" && r.path === "/");
}

export function auditHtmlAgainstTitanStandard(input: TitanAuditInput): TitanAuditResult {
  const reachable = input.reachable ?? true;
  const wafBlocked = input.wafBlocked ?? false;
  const html = reachable ? input.html || "" : "";
  const robots = input.robotsTxt || "";
  const ttfbMs = input.ttfbMs ?? 80;
  const hasLlmsTxt = input.hasLlmsTxt ?? true;
  const hasLlmsFullTxt = input.hasLlmsFullTxt ?? true;

  const humanGradeAudit =
    input.humanAuditResult ||
    (reachable && html.length > 50
      ? auditHumanGradePage({
          url: input.url,
          html,
          cspHeader: input.cspHeader,
          sitemapXml: input.sitemapXml,
          additionalPages: input.additionalPages,
        })
      : undefined);

  // --- Layer 1: Edge Speed, 12-Bot AI Allowlist & Parameter Crawl Fence ---
  const nonEmptyRoot =
    reachable && !/<div\s+id=["']root["']\s*>\s*<\/div>/i.test(html) && html.length > 200;
  const oaiAllowed =
    reachable &&
    !wafBlocked &&
    !isBotDisallowed(robots, "OAI-SearchBot") &&
    !isBotDisallowed(robots, "GPTBot");
  const perplexityAllowed =
    reachable && !wafBlocked && !isBotDisallowed(robots, "PerplexityBot");
  const claudeBraveAllowed =
    reachable &&
    !wafBlocked &&
    !isBotDisallowed(robots, "Claude-SearchBot") &&
    !isBotDisallowed(robots, "ClaudeBot") &&
    !isBotDisallowed(robots, "BraveBot");
  const hasParamFence = /Disallow:\s*\/\*\?q=\*/i.test(robots);
  const fastTtfb = reachable && ttfbMs <= 300;
  const indexable = reachable && !hasBlockingRobotsMeta(html) && !hasContentNoSnippet(html);
  const mobileTbtCheckPassed = humanGradeAudit ? humanGradeAudit.mobileVitals.passed : true;

  const l1Checks = [
    { label: "Pre-rendered non-empty #root HTML shell (0.00 CLS)", passed: nonEmptyRoot },
    { label: "OpenAI (OAI-SearchBot & GPTBot) allowed in robots.txt", passed: oaiAllowed },
    { label: "Perplexity (PerplexityBot) allowed in robots.txt", passed: perplexityAllowed },
    { label: "BraveBot & Claude-SearchBot allowed in robots.txt", passed: claudeBraveAllowed },
    { label: "Cleveland Clinic query-parameter crawl fence (Disallow: /*?q=*)", passed: hasParamFence },
    { label: "Sub-300ms edge TTFB latency", passed: fastTtfb },
    {
      label: "Page is indexable and snippet-eligible (no noindex / nosnippet / max-snippet:0)",
      passed: indexable,
    },
    {
      label: "Mobile lab emulation & Total Blocking Time (TBT <= 200ms on 390px, no unthrottled canvas loops)",
      passed: reachable && mobileTbtCheckPassed,
    },
  ];

  // --- Layer 2: Wikidata Q-ID Graph & Definition-in-Headline ---
  const hasJsonLd = /application\/ld\+json/i.test(html);
  const hasWikidataQid = findWikidataQids(html).length > 0;
  const hasHeadlineDefinition = /"headline"\s*:\s*"[^"]{20,}"/i.test(html);
  const hasPrimaryCitations = /"citation"\s*:\s*\[/i.test(html);
  const noScholarlyQid = !hasScholarlyQidBinding(html);

  const l2Checks = [
    { label: "Server-injected JSON-LD schema blocks in <head>", passed: hasJsonLd },
    { label: "Wikipedia Wikidata Q-ID triangulation (wikidata.org/entity/Q...)", passed: hasWikidataQid },
    { label: "Cleveland Clinic 1-sentence factual definition in JSON-LD headline", passed: hasHeadlineDefinition },
    { label: "Primary institutional/technical citation[] array in JSON-LD", passed: hasPrimaryCitations },
    {
      label: "No scholarly-article Q-ID (Q13442814 / Q18918145 / Q7318358) bound in JSON-LD",
      passed: noScholarlyQid,
    },
  ];

  // --- Layer 3: Programmatic Matrix & IA Link Mesh ---
  const hasCanonical =
    /<link\b(?=[^>]*\brel=["']canonical["'])(?=[^>]*\bhref=["']https?:\/\/[^"']+["'])[^>]*>/i.test(
      html,
    );
  const hasTitleAndDesc =
    /<title(?:\s[^>]*)?>[^<]{5,}<\/title>/i.test(html) &&
    /<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/i.test(html);
  const hasOrgOrLocalSchema = /"@type"\s*:\s*"(Organization|LocalBusiness|WebSite)"/i.test(html);
  const linkGraphPassed = humanGradeAudit ? humanGradeAudit.linkGraph.passed : true;

  const l3Checks = [
    { label: "Self-referencing canonical URL tag present", passed: hasCanonical },
    { label: "Unique <title> and <meta name='description'> injected", passed: hasTitleAndDesc },
    { label: "Hub-and-spoke Organization / LocalBusiness / WebSite schema linkage", passed: hasOrgOrLocalSchema },
    {
      label: "Internal link graph & zero orphan pages (sitemap routes have inbound links, click depth <= 3)",
      passed: reachable && linkGraphPassed,
    },
  ];

  // --- Layer 4: Proprietary Data Floor & Institutional Citations ---
  const hasStructuredFacts = /class=["'][^"']*entity-infobox[^"']*["']/i.test(html) || /<table/i.test(html);
  const hasSummaryLead = /class=["'][^"']*ag-summary-lead[^"']*["']/i.test(html);

  const l4Checks = [
    { label: "Structured empirical table present in pre-rendered DOM", passed: hasStructuredFacts },
    { label: "Un-hedged factual summary lead present above the fold", passed: hasSummaryLead },
    { label: "Primary authority citations attached to page metadata", passed: hasPrimaryCitations },
  ];

  // --- Layer 5: Top-of-DOM Infobox, H3 Question Fan-Out & llms.txt ---
  const infoboxOffset = infoboxByteOffset(html);
  const hasInfoboxTable = infoboxOffset !== -1;
  const infoboxWithinBudget = infoboxOffset !== -1 && infoboxOffset <= INFOBOX_BYTE_BUDGET;
  const hasQuestionH3s = /<h3(?:\s[^>]*)?>[\s\S]*?\?\s*(?:<[^>]+>\s*)*<\/h3>/i.test(html);
  const hasH2Pillars = /<h2(?:\s[^>]*)?>[\s\S]+?<\/h2>/i.test(html);
  const contrastCheckPassed = humanGradeAudit
    ? humanGradeAudit.contrast.passed && !humanGradeAudit.contrast.themeBleedDetected
    : true;

  const l5Checks = [
    { label: "Wikipedia Top-of-DOM <table class='entity-infobox'> in HTML", passed: hasInfoboxTable },
    {
      label: "Entity infobox starts within the first 15KB of HTML (Top-of-DOM byte budget)",
      passed: infoboxWithinBudget,
    },
    { label: "Cleveland Clinic H2 pillar headings in DOM", passed: hasH2Pillars },
    { label: "Literal natural-language Question H3 fan-out headers (?)", passed: hasQuestionH3s },
    { label: "Active /llms.txt machine-readable Markdown manifest", passed: hasLlmsTxt },
    {
      label: "Computed WCAG AA contrast compliant (minimum 4.5:1 text, 3.0:1 badges, no theme bleed)",
      passed: reachable && contrastCheckPassed,
    },
  ];

  // --- Layer 6: Dual-Track Omnichannel Consensus ---
  const hasSameAs = /"sameAs"\s*:/i.test(html);
  const hasTargetEnginesRow = /Google,\s*Perplexity,\s*OpenAI,\s*Brave/i.test(html);

  const l6Checks = [
    { label: "JSON-LD sameAs cross-entity consensus bindings", passed: hasSameAs },
    { label: "Open /llms-full.txt corpus for Brave Search & Claude ingestion", passed: hasLlmsFullTxt },
    { label: "Multi-engine target declaration in Top-of-DOM Infobox", passed: hasTargetEnginesRow },
  ];

  // --- Layer 7: 4-Engine Sentinel Pulse ---
  const allLayers = [l1Checks, l2Checks, l3Checks, l4Checks, l5Checks, l6Checks];
  const prelimPassCount = allLayers.flat().filter((c) => c.passed).length;
  const prelimTotal = allLayers.flat().length;
  const sentinelHealthy = reachable && prelimPassCount / prelimTotal >= 0.85;
  const allEnginesUnblocked =
    reachable && !wafBlocked && oaiAllowed && perplexityAllowed && claudeBraveAllowed;
  const runtimeClean = humanGradeAudit ? humanGradeAudit.clientRuntime.passed : true;

  const l7Checks = [
    { label: "Cross-layer readiness threshold >= 85%", passed: sentinelHealthy },
    {
      label: "All 4 retrieval engines (Google, Perplexity, OpenAI, Brave/Claude) unblocked",
      passed: allEnginesUnblocked,
    },
    {
      label: "No hidden LLM prompt-injection / cloaking patterns in HTML",
      passed: reachable && !hasPromptInjection(html),
    },
    {
      label: "Clean client-side runtime (zero console exceptions, zero CSP violations, no dead/unconfigured chatbot widgets)",
      passed: reachable && runtimeClean,
    },
  ];

  const rawCheckGroups = [l1Checks, l2Checks, l3Checks, l4Checks, l5Checks, l6Checks, l7Checks];

  const layers: LayerAuditResult[] = WEB_AG_LAYERS.map((spec, idx) => {
    const checks = rawCheckGroups[idx];
    const passedCount = checks.filter((c) => c.passed).length;
    let score = Math.round((passedCount / checks.length) * 100);
    if (idx === 0 && !mobileTbtCheckPassed) {
      score = Math.min(score, 45);
    }
    if (idx === 2 && !linkGraphPassed) {
      score = Math.min(score, 45);
    }
    if (idx === 4 && !contrastCheckPassed) {
      score = Math.min(score, 45);
    }
    if (idx === 6 && !runtimeClean) {
      score = Math.min(score, 45);
    }
    const passed =
      score >= 80 &&
      (idx !== 0 || (reachable && mobileTbtCheckPassed)) &&
      (idx !== 2 || linkGraphPassed) &&
      (idx !== 4 || contrastCheckPassed) &&
      (idx !== 6 || runtimeClean);
    const remediation = checks
      .filter((c) => !c.passed)
      .map((c) => `[${spec.skillId}] Fix failed check: ${c.label}`);

    return {
      layerNumber: spec.layerNumber,
      skillId: spec.skillId,
      name: spec.name,
      score,
      passed,
      checks,
      remediation,
    };
  });

  if (!reachable) {
    const statusLabel = input.httpStatus
      ? `HTTP ${input.httpStatus}${wafBlocked ? " (WAF / Bot Challenge Block)" : ""}`
      : input.probeError || "Network Unreachable";
    const wafMessage = `[web-ag-edge-vitals] Live probe failed with ${statusLabel} — AI search crawlers (PerplexityBot, OAI-SearchBot, BraveBot, Googlebot) cannot extract this page.`;
    layers[0].passed = false;
    layers[0].score = Math.min(layers[0].score, 20);
    layers[0].remediation = [wafMessage, ...layers[0].remediation];
  }

  const overallScore = Math.round(
    layers.reduce((acc, l) => acc + l.score, 0) / layers.length,
  );

  // Compute 4-Engine Specific Scores
  const l1 = layers[0].score;
  const l2 = layers[1].score;
  const l3 = layers[2].score;
  const l4 = layers[3].score;
  const l5 = layers[4].score;
  const l6 = layers[5].score;

  const engineScores = {
    google: reachable
      ? Math.round(l1 * 0.25 + l2 * 0.25 + l3 * 0.25 + l5 * 0.25)
      : Math.min(15, Math.round(l1 * 0.25)),
    perplexity: perplexityAllowed
      ? Math.round(l1 * 0.3 + l4 * 0.25 + l5 * 0.35 + l6 * 0.1)
      : Math.min(25, Math.round(l5 * 0.25)),
    openai: oaiAllowed
      ? Math.round(l1 * 0.25 + l2 * 0.25 + l5 * 0.3 + l6 * 0.2)
      : Math.min(25, Math.round(l2 * 0.25)),
    braveClaude: claudeBraveAllowed
      ? Math.round(l1 * 0.2 + l2 * 0.3 + l4 * 0.25 + l5 * 0.15 + l6 * 0.1)
      : Math.min(20, Math.round(l4 * 0.2)),
  };

  const firstFailing = layers.find((l) => !l.passed);
  const nextSingleLayerToExecute = firstFailing
    ? {
        layerNumber: firstFailing.layerNumber,
        skillId: firstFailing.skillId,
        name: firstFailing.name,
        mode: "REMEDIATE" as const,
        actions: firstFailing.remediation,
      }
    : {
        layerNumber: 7,
        skillId: "web-ag-sentinel-audit",
        name: "4-Engine Sentinel Pulse & Readiness Scorer",
        mode: "SENTINEL_LOOP" as const,
        actions: [
          "All 7 layers passed verification (>= 95/100). Maintain continuous weekly Sentinel Loop across Google, Perplexity, OpenAI, and Brave Search.",
        ],
      };

  const enterpriseAudit = evaluateEnterprise4Layers({
    url: input.url,
    html,
    renderedHtml: input.renderedHtml,
    robotsTxt: robots,
    sitemapXml: input.sitemapXml,
    knownSitemapUrls: input.knownSitemapUrls,
    redirectChain: input.redirectChain,
    botProbes: input.botProbes,
    crawlLogs: input.crawlLogs,
    geoPromptRuns: input.geoPromptRuns,
    canonicalEntity: input.canonicalEntity,
    externalSources: input.externalSources,
    thirdPartyCitations90d: input.thirdPartyCitations90d,
    favorableSentimentPct: input.favorableSentimentPct,
    lcpMs: input.lcpMs ?? humanGradeAudit?.mobileVitals.lcpMs,
    inpMs: input.inpMs ?? humanGradeAudit?.mobileVitals.inpMs,
    cls: input.cls ?? humanGradeAudit?.mobileVitals.cls,
  });

  const hasAgentReadinessInput =
    input.pageHeaders !== undefined ||
    input.apiCatalog !== undefined ||
    input.agentsJson !== undefined ||
    input.declaresPublicApi !== undefined;

  const baseResult: TitanAuditResult = {
    url: input.url,
    overallScore,
    engineScores,
    layers,
    nextSingleLayerToExecute,
    humanGradeAudit,
    enterpriseAudit,
  };

  if (hasAgentReadinessInput) {
    baseResult.agentReadiness = auditAgentReadiness({
      html,
      pageHeaders: input.pageHeaders,
      apiCatalog: input.apiCatalog ?? null,
      agentsJson: input.agentsJson ?? null,
      declaresPublicApi: input.declaresPublicApi,
    });
  }

  return baseResult;
}
