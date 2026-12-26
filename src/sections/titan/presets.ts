import {
  auditHtmlAgainstTitanStandard,
  type TitanAuditResult,
} from "../../../api/lib/titan-engine";
import {
  generateTitanLayerArtifacts,
  type TitanArtifactBundle,
} from "../../../api/lib/artifact-generator";

export type WorkbenchTab =
  | "pipeline"
  | "auditor"
  | "generator"
  | "enterprise"
  | "classic"
  | "crawl"
  | "enrichment";
export type AuditMode = "live" | "raw";

export interface ProbeTelemetry {
  httpStatus: number | null;
  ttfbMs: number;
  wafBlocked: boolean;
  hasRobotsTxt: boolean;
  hasLlmsTxt: boolean;
}

export const DEFAULT_GENERATOR_INPUT = {
  domain: "https://web-ready.ag",
  brandName: "WEB-READY/AG",
  niche: "7-Layer AI & Search Dominance Platform",
  city: "Miami",
  state: "FL",
  servicesText: "Agent-Grade SEO & AEO, Wikidata Entity Graph, Top-of-DOM GEO Infobox",
  startingPrice: "$497/mo",
};

export const WALLED_GARDEN_PRESET_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Legacy Walled-Garden SPA</title>
</head>
<body>
  <div id="root"></div>
</body>
</html>`;

export const WALLED_GARDEN_PRESET_ROBOTS = `User-agent: OAI-SearchBot
Disallow: /

User-agent: GPTBot
Disallow: /

User-agent: PerplexityBot
Disallow: /

User-agent: Claude-SearchBot
Disallow: /

User-agent: BraveBot
Disallow: /
`;

export function createDefaultBundle(): TitanArtifactBundle {
  return generateTitanLayerArtifacts({
    domain: DEFAULT_GENERATOR_INPUT.domain,
    brandName: DEFAULT_GENERATOR_INPUT.brandName,
    niche: DEFAULT_GENERATOR_INPUT.niche,
    city: DEFAULT_GENERATOR_INPUT.city,
    state: DEFAULT_GENERATOR_INPUT.state,
    services: DEFAULT_GENERATOR_INPUT.servicesText.split(",").map((s) => s.trim()),
    startingPrice: DEFAULT_GENERATOR_INPUT.startingPrice,
  });
}

export function createDefaultAudit(bundle: TitanArtifactBundle): TitanAuditResult {
  return auditHtmlAgainstTitanStandard({
    url: bundle.normalizedDomain,
    html: bundle.fullHtmlPreview,
    robotsTxt: bundle.robotsTxt,
    hasLlmsTxt: true,
    hasLlmsFullTxt: true,
    ttfbMs: 38,
  });
}

export function getScoreBadgeColor(score: number): string {
  if (score >= 85) return "text-[#22C55E] border-[#22C55E]/40 bg-[#22C55E]/10";
  if (score >= 60) return "text-[#C8A45C] border-[#C8A45C]/40 bg-[#C8A45C]/10";
  return "text-[#EF4444] border-[#EF4444]/40 bg-[#EF4444]/10";
}
