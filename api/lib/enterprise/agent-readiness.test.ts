import { describe, it, expect } from "vitest";
import {
  AGENT_READINESS_SPEC,
  auditAgentReadiness,
} from "./agent-readiness";

const VALID_CATALOG = JSON.stringify({
  linkset: [
    {
      anchor: "https://example.com/api/v1",
      "service-desc": [
        {
          href: "https://example.com/openapi.json",
          type: "application/openapi+json",
        },
      ],
    },
  ],
});

const RFC9727_CONTENT_TYPE =
  'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

describe("auditAgentReadiness", () => {
  it("exposes centralized spec constants and zero weight for agents.json", () => {
    expect(AGENT_READINESS_SPEC.webmcpCurrentNamespace).toBe("document.modelContext");
    expect(AGENT_READINESS_SPEC.webmcpLegacyNamespace).toBe("navigator.modelContext");
    expect(AGENT_READINESS_SPEC.apiCatalogPath).toBe("/.well-known/api-catalog");
    expect(AGENT_READINESS_SPEC.weights).toEqual({
      webmcp: 50,
      apiCatalog: 40,
      apiCatalogLinkHeader: 10,
      agentsJson: 0,
    });
  });

  it("returns score null and status not_applicable when no checks apply", () => {
    const result = auditAgentReadiness({
      html: "<!doctype html><html><body><h1>Hello</h1><p>Static page.</p></body></html>",
      pageHeaders: {},
      apiCatalog: {
        status: 404,
        contentType: "text/plain",
        body: "Not Found",
        truncated: false,
      },
      agentsJson: {
        status: 404,
        contentType: "text/plain",
        body: "Not Found",
        truncated: false,
      },
    });

    expect(result.status).toBe("not_applicable");
    expect(result.score).toBeNull();
    expect(result.webmcp.applicable).toBe(false);
    expect(result.apiCatalog.applicable).toBe(false);
    expect(result.apiCatalog.state).toBe("absent");
    expect(result.agentsJson).toEqual({ state: "absent", weighted: false });
    expect(result.findings).toEqual([]);
  });

  it("classifies SPA HTML soft-404 responses on well-known paths as absent", () => {
    const spaHtml = "<!doctype html><html><body><div id=\"root\"></div></body></html>";
    const result = auditAgentReadiness({
      html: "<html><body><p>No forms</p></body></html>",
      pageHeaders: {},
      apiCatalog: {
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: spaHtml,
        truncated: false,
      },
      agentsJson: {
        status: 200,
        contentType: "application/json",
        body: spaHtml,
        truncated: false,
      },
    });

    expect(result.apiCatalog.state).toBe("absent");
    expect(result.agentsJson.state).toBe("absent");
    expect(result.score).toBeNull();
    expect(result.status).toBe("not_applicable");
  });

  it("scores 100/pass for valid WebMCP, valid RFC 9727 api-catalog, and Link header", () => {
    const html = `
      <html><body>
        <form action="/book" toolname="bookAppointment" tooldescription="Book a consultation">
          <input name="email" />
        </form>
        <script>
          document.modelContext.registerTool({ name: "bookAppointment", description: "Book" });
        </script>
      </body></html>
    `;
    const result = auditAgentReadiness({
      html,
      pageHeaders: {
        Link: '</.well-known/api-catalog>; rel="api-catalog"',
      },
      apiCatalog: {
        status: 200,
        contentType: RFC9727_CONTENT_TYPE,
        body: VALID_CATALOG,
        truncated: false,
      },
      agentsJson: {
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ name: "Example Agent Manifest" }),
        truncated: false,
      },
    });

    expect(result.status).toBe("pass");
    expect(result.score).toBe(100);
    expect(result.webmcp.formsTotal).toBe(1);
    expect(result.webmcp.declarativeTools).toBe(1);
    expect(result.webmcp.imperativeRegistrations).toBe(1);
    expect(result.webmcp.legacyNavigatorApi).toBe(false);
    expect(result.apiCatalog.state).toBe("valid");
    expect(result.apiCatalog.linksetEntries).toBe(1);
    expect(result.apiCatalog.mediaTypeOk).toBe(true);
    expect(result.apiCatalog.profileOk).toBe(true);
    expect(result.apiCatalog.linkHeaderAdvertised).toBe(true);
    expect(result.agentsJson).toEqual({ state: "present", weighted: false });
    expect(result.findings).toEqual([]);
  });

  it("gives partial score and finding when only 1 of 2 forms declares WebMCP attributes", () => {
    const html = `
      <html><body>
        <form action="/search" toolname="searchSite" tooldescription="Search pages"></form>
        <form action="/contact"></form>
      </body></html>
    `;
    const result = auditAgentReadiness({
      html,
      apiCatalog: null,
      agentsJson: null,
    });

    expect(result.webmcp.applicable).toBe(true);
    expect(result.webmcp.formsTotal).toBe(2);
    expect(result.webmcp.declarativeTools).toBe(1);
    expect(result.score).toBe(50);
    expect(result.status).toBe("partial");
    expect(result.findings.some((f) => f.includes("1/2 forms"))).toBe(true);
  });

  it("flags legacy navigator.modelContext only when document.modelContext is absent", () => {
    const legacyHtml = `
      <html><body>
        <form action="/a"></form>
        <script>navigator.modelContext.registerTool({ name: "legacyTool" });</script>
      </body></html>
    `;
    const legacyRes = auditAgentReadiness({
      html: legacyHtml,
      apiCatalog: null,
      agentsJson: null,
    });
    expect(legacyRes.webmcp.legacyNavigatorApi).toBe(true);
    expect(legacyRes.webmcp.imperativeRegistrations).toBe(1);
    expect(legacyRes.findings.some((f) => f.includes("navigator.modelContext"))).toBe(true);

    const dualHtml = `
      <html><body>
        <form action="/a"></form>
        <script>
          const mc = document.modelContext ?? navigator.modelContext;
          if (mc) mc.registerTool({ name: "modernTool" });
        </script>
      </body></html>
    `;
    const dualRes = auditAgentReadiness({
      html: dualHtml,
      apiCatalog: null,
      agentsJson: null,
    });
    expect(dualRes.webmcp.legacyNavigatorApi).toBe(false);
    expect(dualRes.webmcp.imperativeRegistrations).toBe(1);
  });

  it("counts external script tags as uninspected without inspecting JSON-LD scripts", () => {
    const html = `
      <html><body>
        <form action="/contact"></form>
        <script src="/assets/app.js"></script>
        <script src="/assets/tools.js" defer></script>
        <script type="application/ld+json">{"@type":"Organization"}</script>
      </body></html>
    `;
    const result = auditAgentReadiness({
      html,
      apiCatalog: null,
      agentsJson: null,
    });

    expect(result.webmcp.externalScriptsUninspected).toBe(2);
    expect(result.findings.some((f) => f.includes("2 external script(s)"))).toBe(true);
  });

  it("marks malformed JSON and truncated well-known bodies as invalid", () => {
    const malformed = auditAgentReadiness({
      html: "<html><body></body></html>",
      declaresPublicApi: true,
      pageHeaders: {},
      apiCatalog: {
        status: 200,
        contentType: "application/linkset+json",
        body: "{not valid json",
        truncated: false,
      },
      agentsJson: {
        status: 200,
        contentType: "application/json",
        body: "[]",
        truncated: false,
      },
    });
    expect(malformed.apiCatalog.state).toBe("invalid");
    expect(malformed.agentsJson.state).toBe("invalid");
    expect(malformed.score).toBe(0);
    expect(malformed.status).toBe("fail");

    const truncated = auditAgentReadiness({
      html: "<html><body></body></html>",
      declaresPublicApi: true,
      pageHeaders: {},
      apiCatalog: {
        status: 200,
        contentType: RFC9727_CONTENT_TYPE,
        body: VALID_CATALOG,
        truncated: true,
      },
      agentsJson: null,
    });
    expect(truncated.apiCatalog.state).toBe("invalid");
  });

  it("excludes unreachable api-catalog from score penalty and emits finding", () => {
    const result = auditAgentReadiness({
      html: '<form action="/go" toolname="go" tooldescription="Go"></form>',
      declaresPublicApi: true,
      pageHeaders: { Link: '</.well-known/api-catalog>; rel="api-catalog"' },
      apiCatalog: {
        status: null,
        contentType: null,
        body: "",
        truncated: false,
        error: "timeout",
      },
      agentsJson: {
        status: 503,
        contentType: "text/plain",
        body: "Unavailable",
        truncated: false,
      },
    });

    expect(result.apiCatalog.state).toBe("unreachable");
    expect(result.agentsJson.state).toBe("unreachable");
    expect(result.score).toBe(100);
    expect(result.status).toBe("pass");
    expect(result.findings.some((f) => f.includes("unreachable"))).toBe(true);
  });

  it("keeps agents.json strictly unweighted across present, absent, and invalid states", () => {
    const base = {
      html: '<form action="/search" toolname="search" tooldescription="Search"></form>',
      apiCatalog: null,
    };
    const rPresent = auditAgentReadiness({
      ...base,
      agentsJson: { status: 200, contentType: "application/json", body: '{"a":1}', truncated: false },
    });
    const rAbsent = auditAgentReadiness({
      ...base,
      agentsJson: { status: 404, contentType: "text/plain", body: "No", truncated: false },
    });
    const rInvalid = auditAgentReadiness({
      ...base,
      agentsJson: { status: 200, contentType: "application/json", body: "{broken", truncated: false },
    });

    expect(rPresent.agentsJson).toEqual({ state: "present", weighted: false });
    expect(rAbsent.agentsJson).toEqual({ state: "absent", weighted: false });
    expect(rInvalid.agentsJson).toEqual({ state: "invalid", weighted: false });
    expect(rPresent.score).toBe(100);
    expect(rAbsent.score).toBe(100);
    expect(rInvalid.score).toBe(100);
  });
});
