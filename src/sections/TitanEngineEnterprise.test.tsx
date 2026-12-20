import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import TitanEngineMatrix from "./TitanEngineMatrix";
import EnterpriseAuditTab from "./titan/EnterpriseAuditTab";
import { auditHtmlAgainstTitanStandard } from "../../api/lib/titan-engine";

vi.mock("@/providers/trpc", () => ({
  trpc: {
    titan: {
      auditLiveUrl: {
        useMutation: () => ({
          mutateAsync: vi.fn(),
          isPending: false,
          error: null,
        }),
      },
    },
  },
}));

describe("TitanEngineMatrix Enterprise 4-Layer Tab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders 4-Layer Enterprise Audit mode button and full SEO/AEO/GEO/AIO diagnostics", () => {
    render(
      <MemoryRouter>
        <TitanEngineMatrix />
      </MemoryRouter>,
    );

    const enterpriseTab = screen.getByRole("button", {
      name: /4-Layer Enterprise Audit/i,
    });
    expect(enterpriseTab.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(enterpriseTab);
    expect(enterpriseTab.getAttribute("aria-pressed")).toBe("true");

    expect(
      screen.getByText(/Enterprise 4-Layer Search Visibility Diagnostics/i),
    ).toBeTruthy();
    expect(screen.getByText(/Hydration Parity:/i)).toBeTruthy();
    expect(screen.getByText(/Redirect & Canonical Hygiene:/i)).toBeTruthy();
    expect(screen.getByText(/40–60w Answer Capsules:/i)).toBeTruthy();
    expect(screen.getByText(/Pronoun-Free RAG Chunking:/i)).toBeTruthy();

    const region = screen.getByRole("region", {
      name: /AI Bot Governance Matrix/i,
    });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(screen.getByText("OAI-SearchBot")).toBeTruthy();
    expect(screen.getByText("GPTBot")).toBeTruthy();
    expect(screen.getByText("Google-Extended")).toBeTruthy();
    expect(screen.getByText("CCBot")).toBeTruthy();
    expect(
      screen.getByText(/Model-Training Bots Explicitly Allowed/i),
    ).toBeTruthy();
  });

  it("renders Agent Readiness card across not_applicable, partial, and pass states and omits it when absent", () => {
    const baseEnterprise = auditHtmlAgainstTitanStandard({
      url: "https://example.com/",
      html: "<html><body><h1>Hi</h1></body></html>",
    }).enterpriseAudit!;

    const { rerender } = render(
      <EnterpriseAuditTab enterpriseAudit={baseEnterprise} />,
    );
    expect(screen.queryByLabelText("Agent Readiness")).toBeNull();

    rerender(
      <EnterpriseAuditTab
        enterpriseAudit={baseEnterprise}
        agentReadiness={{
          status: "not_applicable",
          score: null,
          webmcp: {
            applicable: false,
            formsTotal: 0,
            declarativeTools: 0,
            imperativeRegistrations: 0,
            legacyNavigatorApi: false,
            externalScriptsUninspected: 0,
          },
          apiCatalog: {
            applicable: false,
            state: "absent",
            linksetEntries: 0,
            mediaTypeOk: false,
            profileOk: false,
            linkHeaderAdvertised: false,
          },
          agentsJson: { state: "absent", weighted: false },
          findings: [],
        }}
      />,
    );
    expect(screen.getByLabelText("Agent Readiness")).toBeTruthy();
    expect(screen.getByText("not_applicable")).toBeTruthy();
    expect(screen.getByText("N/A")).toBeTruthy();
    expect(screen.getByText(/Unweighted \(0%\)/i)).toBeTruthy();

    rerender(
      <EnterpriseAuditTab
        enterpriseAudit={baseEnterprise}
        agentReadiness={{
          status: "partial",
          score: 50,
          webmcp: {
            applicable: true,
            formsTotal: 2,
            declarativeTools: 1,
            imperativeRegistrations: 0,
            legacyNavigatorApi: false,
            externalScriptsUninspected: 0,
          },
          apiCatalog: {
            applicable: false,
            state: "not_fetched",
            linksetEntries: 0,
            mediaTypeOk: false,
            profileOk: false,
            linkHeaderAdvertised: false,
          },
          agentsJson: { state: "not_fetched", weighted: false },
          findings: ["Only 1/2 forms declare WebMCP toolname and tooldescription attributes."],
        }}
      />,
    );
    expect(screen.getByText("partial")).toBeTruthy();
    expect(screen.getByText("50/100")).toBeTruthy();
    expect(screen.getByText(/Only 1\/2 forms/i)).toBeTruthy();

    rerender(
      <EnterpriseAuditTab
        enterpriseAudit={baseEnterprise}
        agentReadiness={{
          status: "pass",
          score: 100,
          webmcp: {
            applicable: true,
            formsTotal: 1,
            declarativeTools: 1,
            imperativeRegistrations: 1,
            legacyNavigatorApi: false,
            externalScriptsUninspected: 0,
          },
          apiCatalog: {
            applicable: true,
            state: "valid",
            linksetEntries: 2,
            mediaTypeOk: true,
            profileOk: true,
            linkHeaderAdvertised: true,
          },
          agentsJson: { state: "present", weighted: false },
          findings: [],
        }}
      />,
    );
    expect(screen.getByText("pass")).toBeTruthy();
    expect(screen.getByLabelText("Agent Readiness").textContent).toContain("100/100");
    expect(screen.getByText(/2 linkset\(s\)/i)).toBeTruthy();
  });
});
