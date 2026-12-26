import type {
  AgentReadinessInput,
  AgentReadinessResult,
  AgentsJsonState,
  ApiCatalogState,
  WellKnownFetch,
} from "./types";

/**
 * Centralized identifiers for the evolving agent-readiness specs so any future
 * namespace or RFC profile change touches one place.
 */
export const AGENT_READINESS_SPEC = {
  webmcpCurrentNamespace: "document.modelContext",
  webmcpLegacyNamespace: "navigator.modelContext",
  webmcpRegisterMethod: "registerTool",
  webmcpDeclarativeAttrs: ["toolname", "tooldescription"] as const,
  apiCatalogPath: "/.well-known/api-catalog",
  apiCatalogMediaType: "application/linkset+json",
  apiCatalogProfileUri: "https://www.rfc-editor.org/info/rfc9727",
  apiCatalogLinkRel: "api-catalog",
  agentsJsonPath: "/.well-known/agents.json",
  weights: {
    webmcp: 50,
    apiCatalog: 40,
    apiCatalogLinkHeader: 10,
    agentsJson: 0,
  },
} as const;

const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;
const FORM_TAG_RE = /<form\b[^>]*>/gi;
const SCRIPT_TAG_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const HTML_FALLBACK_BODY_RE = /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i;
const LINK_HEADER_API_CATALOG_RE =
  /;\s*rel\s*=\s*(?:"[^"]*\bapi-catalog\b[^"]*"|'[^']*\bapi-catalog\b[^']*'|api-catalog(?:\s*;|\s*,|\s*$))/i;
const HTML_API_LINK_RE =
  /<link\b[^>]*\brel\s*=\s*["'][^"']*\b(?:api-catalog|service-desc)\b/i;
const HTML_API_HINT_RE =
  /(?:openapi\.(?:json|ya?ml)|swagger\.json|\/\.well-known\/api-catalog)/i;
const HAS_CURRENT_WEBMCP_RE = /\bdocument\.modelContext\b/;
const HAS_LEGACY_WEBMCP_RE = /\bnavigator\.modelContext\b/;
const REGISTER_TOOL_CALL_RE = /\.registerTool\s*\(/g;

function hasNonEmptyHtmlAttr(openTag: string, attrName: string): boolean {
  const re = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  );
  const match = openTag.match(re);
  if (!match) return false;
  const val = (match[1] ?? match[2] ?? match[3] ?? "").trim();
  return val.length > 0;
}

function getHeaderCaseInsensitive(
  headers: Record<string, string> | undefined,
  targetName: string,
): string | undefined {
  if (!headers) return undefined;
  const lower = targetName.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

function isHtmlFallback(body: string, contentType: string | null): boolean {
  if (contentType && /\btext\/html\b/i.test(contentType)) return true;
  return HTML_FALLBACK_BODY_RE.test(body);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUnreachableStatus(status: number | null): status is null {
  return status === null || status >= 500 || status === 408 || status === 429;
}

function classifyApiCatalog(fetchRes: WellKnownFetch | null): {
  state: ApiCatalogState;
  linksetEntries: number;
} {
  if (fetchRes === null) return { state: "not_fetched", linksetEntries: 0 };
  if (isUnreachableStatus(fetchRes.status)) {
    return { state: "unreachable", linksetEntries: 0 };
  }
  if (fetchRes.status < 200 || fetchRes.status >= 300) {
    return { state: "absent", linksetEntries: 0 };
  }
  if (isHtmlFallback(fetchRes.body, fetchRes.contentType)) {
    return { state: "absent", linksetEntries: 0 };
  }
  if (fetchRes.truncated) {
    return { state: "invalid", linksetEntries: 0 };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fetchRes.body);
  } catch {
    return { state: "invalid", linksetEntries: 0 };
  }
  if (!isPlainObject(parsed) || !Array.isArray(parsed.linkset) || parsed.linkset.length === 0) {
    return { state: "invalid", linksetEntries: 0 };
  }
  const allHaveAnchor = parsed.linkset.every(
    (entry) =>
      isPlainObject(entry) &&
      typeof entry.anchor === "string" &&
      entry.anchor.trim().length > 0,
  );
  if (!allHaveAnchor) {
    return { state: "invalid", linksetEntries: 0 };
  }
  return { state: "valid", linksetEntries: parsed.linkset.length };
}

function classifyAgentsJson(fetchRes: WellKnownFetch | null): AgentsJsonState {
  if (fetchRes === null) return "not_fetched";
  if (isUnreachableStatus(fetchRes.status)) return "unreachable";
  if (fetchRes.status < 200 || fetchRes.status >= 300) return "absent";
  if (isHtmlFallback(fetchRes.body, fetchRes.contentType)) return "absent";
  if (fetchRes.truncated) return "invalid";
  let parsed: unknown;
  try {
    parsed = JSON.parse(fetchRes.body);
  } catch {
    return "invalid";
  }
  return isPlainObject(parsed) ? "present" : "invalid";
}

function isJsScriptType(attrs: string): boolean {
  const match = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (!match) return true;
  const scriptType = (match[1] ?? match[2] ?? match[3] ?? "").trim().toLowerCase();
  if (scriptType === "application/ld+json" || scriptType === "application/json") {
    return false;
  }
  return true;
}

/**
 * Pure, zero-I/O evaluator for the Agent-Readiness layer (WebMCP, RFC 9727
 * API catalog, and unweighted agents.json presence).
 */
export function auditAgentReadiness(
  input: AgentReadinessInput,
): AgentReadinessResult {
  const htmlNoComments = (input.html ?? "").replace(HTML_COMMENT_RE, "");
  const findings: string[] = [];

  // 1. WebMCP detection
  const formTags = htmlNoComments.match(FORM_TAG_RE) ?? [];
  const formsTotal = formTags.length;
  let declarativeTools = 0;
  for (const tag of formTags) {
    if (
      hasNonEmptyHtmlAttr(tag, AGENT_READINESS_SPEC.webmcpDeclarativeAttrs[0]) &&
      hasNonEmptyHtmlAttr(tag, AGENT_READINESS_SPEC.webmcpDeclarativeAttrs[1])
    ) {
      declarativeTools += 1;
    }
  }

  let externalScriptsUninspected = 0;
  const inlineScriptChunks: string[] = [];
  for (const match of htmlNoComments.matchAll(SCRIPT_TAG_RE)) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";
    if (/\bsrc\s*=/i.test(attrs)) {
      externalScriptsUninspected += 1;
    } else if (isJsScriptType(attrs)) {
      inlineScriptChunks.push(body);
    }
  }
  const inlineScripts = inlineScriptChunks.join("\n");
  const hasCurrent = HAS_CURRENT_WEBMCP_RE.test(inlineScripts);
  const hasLegacy = HAS_LEGACY_WEBMCP_RE.test(inlineScripts);
  const legacyNavigatorApi = hasLegacy && !hasCurrent;
  const imperativeRegistrations =
    hasCurrent || hasLegacy
      ? (inlineScripts.match(REGISTER_TOOL_CALL_RE) ?? []).length
      : 0;

  const webmcpApplicable =
    formsTotal > 0 || declarativeTools > 0 || imperativeRegistrations > 0;

  // 2. API catalog (RFC 9727) & Link header
  const linkHeader = getHeaderCaseInsensitive(input.pageHeaders, "link") ?? "";
  const linkHeaderAdvertised = LINK_HEADER_API_CATALOG_RE.test(linkHeader);
  const htmlDeclaresApi =
    HTML_API_LINK_RE.test(htmlNoComments) || HTML_API_HINT_RE.test(htmlNoComments);
  const { state: apiCatalogState, linksetEntries } = classifyApiCatalog(
    input.apiCatalog,
  );
  const contentType = input.apiCatalog?.contentType ?? null;
  const mediaTypeOk =
    apiCatalogState === "valid" &&
    Boolean(contentType && /application\/linkset\+json/i.test(contentType));
  const profileOk =
    apiCatalogState === "valid" &&
    Boolean(
      contentType &&
        /https:\/\/www\.rfc-editor\.org\/info\/rfc9727/i.test(contentType),
    );
  const apiCatalogApplicable =
    Boolean(input.declaresPublicApi) ||
    htmlDeclaresApi ||
    linkHeaderAdvertised ||
    apiCatalogState === "valid" ||
    apiCatalogState === "invalid";

  // 3. agents.json (strictly unweighted)
  const agentsJsonState = classifyAgentsJson(input.agentsJson);

  // 4. Weighted scoring over applicable checks only
  let totalWeight = 0;
  let earnedWeight = 0;

  if (webmcpApplicable) {
    totalWeight += AGENT_READINESS_SPEC.weights.webmcp;
    if (imperativeRegistrations > 0) {
      earnedWeight += AGENT_READINESS_SPEC.weights.webmcp;
    } else if (declarativeTools > 0) {
      if (formsTotal > 0 && declarativeTools < formsTotal) {
        earnedWeight += Math.round(
          AGENT_READINESS_SPEC.weights.webmcp * (declarativeTools / formsTotal),
        );
        findings.push(
          `Only ${declarativeTools}/${formsTotal} forms declare WebMCP toolname and tooldescription attributes.`,
        );
      } else {
        earnedWeight += AGENT_READINESS_SPEC.weights.webmcp;
      }
    } else {
      findings.push(
        "Page has interactive form(s) without WebMCP toolname/tooldescription attributes or document.modelContext.registerTool() registrations.",
      );
    }

    if (legacyNavigatorApi) {
      findings.push(
        "Legacy navigator.modelContext detected; migrate to document.modelContext.",
      );
    }
    if (
      externalScriptsUninspected > 0 &&
      declarativeTools === 0 &&
      imperativeRegistrations === 0
    ) {
      findings.push(
        `${externalScriptsUninspected} external script(s) were not statically inspected for WebMCP registrations.`,
      );
    }
  }

  if (apiCatalogApplicable) {
    if (apiCatalogState === "unreachable") {
      findings.push(
        "API catalog at /.well-known/api-catalog could not be measured (unreachable).",
      );
    } else if (apiCatalogState !== "not_fetched") {
      totalWeight += AGENT_READINESS_SPEC.weights.apiCatalog;
      if (apiCatalogState === "valid") {
        earnedWeight += mediaTypeOk ? AGENT_READINESS_SPEC.weights.apiCatalog : 30;
        if (!mediaTypeOk) {
          findings.push(
            "API catalog is valid linkset JSON but Content-Type is not application/linkset+json.",
          );
        }
        if (!profileOk) {
          findings.push(
            "API catalog Content-Type omits RFC 9727 profile parameter.",
          );
        }
      } else if (apiCatalogState === "invalid") {
        findings.push(
          "/.well-known/api-catalog returned invalid or truncated RFC 9727 linkset JSON.",
        );
      } else {
        findings.push(
          "Public API detected but /.well-known/api-catalog is missing.",
        );
      }
    }

    if (input.pageHeaders !== undefined || apiCatalogState !== "not_fetched") {
      totalWeight += AGENT_READINESS_SPEC.weights.apiCatalogLinkHeader;
      if (linkHeaderAdvertised) {
        earnedWeight += AGENT_READINESS_SPEC.weights.apiCatalogLinkHeader;
      } else {
        findings.push(
          'Response headers omit Link: </.well-known/api-catalog>; rel="api-catalog".',
        );
      }
    }
  }

  const score =
    totalWeight === 0
      ? null
      : Math.max(0, Math.min(100, Math.round((earnedWeight / totalWeight) * 100)));
  const status =
    score === null
      ? "not_applicable"
      : score >= 80
        ? "pass"
        : score >= 40
          ? "partial"
          : "fail";

  return {
    status,
    score,
    webmcp: {
      applicable: webmcpApplicable,
      formsTotal,
      declarativeTools,
      imperativeRegistrations,
      legacyNavigatorApi,
      externalScriptsUninspected,
    },
    apiCatalog: {
      applicable: apiCatalogApplicable,
      state: apiCatalogState,
      linksetEntries,
      mediaTypeOk,
      profileOk,
      linkHeaderAdvertised,
    },
    agentsJson: {
      state: agentsJsonState,
      weighted: false,
    },
    findings,
  };
}
