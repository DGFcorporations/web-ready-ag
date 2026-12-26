import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import TitanEngineMatrix from "./TitanEngineMatrix";
import EnterpriseAuditTab from "./titan/EnterpriseAuditTab";
import SiteCrawlTab from "./titan/SiteCrawlTab";
import { auditHtmlAgainstTitanStandard } from "../../api/lib/titan-engine";
import type { MultiSiteCrawlReport } from "../../api/lib/site-crawler";

const mockCrawlSitesMutate = vi.fn();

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
    enterprise: {
      crawlSites: {
        useMutation: () => ({
          mutateAsync: mockCrawlSitesMutate,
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

  afterEach(() => {
    cleanup();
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

  it("renders Multi-Site Crawl tab in TitanEngineMatrix and displays single-site, multi-site, and truncated/blocked crawl states", async () => {
    render(
      <MemoryRouter>
        <TitanEngineMatrix />
      </MemoryRouter>,
    );

    const crawlTabBtn = screen.getByRole("button", { name: /Multi-Site Crawl/i });
    expect(crawlTabBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(crawlTabBtn);
    expect(crawlTabBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText(/Target URLs/i)).toBeTruthy();

    const robotsCheckbox = screen.getByLabelText(/Respect robots\.txt/i) as HTMLInputElement;
    expect(robotsCheckbox.checked).toBe(true);

    const baseAudit = auditHtmlAgainstTitanStandard({
      url: "https://clinic-a.example.com/",
      html: "<html><body><h1>Clinic A</h1></body></html>",
    });

    const sampleReport: MultiSiteCrawlReport = {
      startedAt: "2026-12-22T21:00:00.000Z",
      durationMs: 420,
      sitesRequested: 3,
      sitesCompleted: 2,
      sitesFailed: 1,
      sites: [
        {
          origin: "https://clinic-a.example.com",
          entryUrl: "https://clinic-a.example.com/",
          status: "complete",
          startedAt: "2026-12-22T21:00:00.000Z",
          durationMs: 180,
          pagesCrawled: 4,
          requestsMade: 10,
          childSitemapsExpanded: 1,
          pages: [],
          linkGraph: {
            totalPagesDiscovered: 4,
            internalLinksCount: 6,
            orphanPages: ["/orphan-offer"],
            deepPages: [],
            inDegreeMap: {},
            homepageClickDepth: {},
            maxClickDepth: 2,
            sitemapReconciled: true,
            passed: false,
            nodes: {},
          },
          brokenInternalLinks: [
            { sourcePath: "/", targetPath: "/dead-link", status: 404, error: "HTTP 404" },
          ],
          duplicateTitles: [{ title: "Same Title", paths: ["/a", "/b"] }],
          canonicalMismatches: [
            { path: "/about", declaredCanonical: null, reason: 'Missing <link rel="canonical"> tag.' },
          ],
          redirectChains: [
            { path: "/old", hops: 1, finalUrl: "https://clinic-a.example.com/new", redirectedOffOrigin: false },
          ],
          siteAudit: baseAudit,
        },
        {
          origin: "https://clinic-b.example.com",
          entryUrl: "https://clinic-b.example.com/",
          status: "partial",
          truncatedReason: "rate_limited",
          startedAt: "2026-12-22T21:00:00.000Z",
          durationMs: 120,
          pagesCrawled: 2,
          requestsMade: 9,
          childSitemapsExpanded: 0,
          pages: [],
          linkGraph: {
            totalPagesDiscovered: 2,
            internalLinksCount: 2,
            orphanPages: [],
            deepPages: [],
            inDegreeMap: {},
            homepageClickDepth: {},
            maxClickDepth: 1,
            sitemapReconciled: true,
            passed: true,
            nodes: {},
          },
          brokenInternalLinks: [],
          duplicateTitles: [],
          canonicalMismatches: [],
          redirectChains: [],
          siteAudit: baseAudit,
        },
        {
          origin: "https://blocked.example.com",
          entryUrl: "https://blocked.example.com/",
          status: "blocked",
          startedAt: "2026-12-22T21:00:00.000Z",
          durationMs: 90,
          pagesCrawled: 1,
          requestsMade: 7,
          childSitemapsExpanded: 0,
          pages: [],
          linkGraph: {
            totalPagesDiscovered: 1,
            internalLinksCount: 0,
            orphanPages: [],
            deepPages: [],
            inDegreeMap: {},
            homepageClickDepth: {},
            maxClickDepth: 0,
            sitemapReconciled: false,
            passed: true,
            nodes: {},
          },
          brokenInternalLinks: [],
          duplicateTitles: [],
          canonicalMismatches: [],
          redirectChains: [],
          siteAudit: baseAudit,
        },
      ],
      comparison: [
        {
          origin: "https://clinic-a.example.com",
          status: "complete",
          overallScore: 92,
          enterpriseScore: 88,
          agentReadinessScore: 100,
          pagesCrawled: 4,
          orphanCount: 1,
          brokenLinksCount: 1,
          redirectChainsCount: 1,
          avgTtfbMs: 45,
        },
        {
          origin: "https://clinic-b.example.com",
          status: "partial",
          overallScore: 76,
          enterpriseScore: 70,
          agentReadinessScore: null,
          pagesCrawled: 2,
          orphanCount: 0,
          brokenLinksCount: 0,
          redirectChainsCount: 0,
          avgTtfbMs: 110,
        },
        {
          origin: "https://blocked.example.com",
          status: "blocked",
          overallScore: 20,
          enterpriseScore: 25,
          agentReadinessScore: null,
          pagesCrawled: 1,
          orphanCount: 0,
          brokenLinksCount: 0,
          redirectChainsCount: 0,
          avgTtfbMs: 65,
        },
      ],
    };

    const { rerender } = render(<SiteCrawlTab initialReport={sampleReport} />);
    const tableRegion = screen.getByRole("region", { name: /Multi-Site Crawl Comparison Matrix/i });
    expect(tableRegion.getAttribute("tabindex")).toBe("0");
    expect(screen.getAllByText("https://clinic-a.example.com").length).toBeGreaterThan(0);
    expect(screen.getByText(/rate_limited/i)).toBeTruthy();
    expect(screen.getAllByText("blocked").length).toBeGreaterThan(0);
    expect(screen.getByText(/\/dead-link/i)).toBeTruthy();
    expect(screen.getByText(/Same Title/i)).toBeTruthy();

    // Error state on non-admin / rejected mutation
    mockCrawlSitesMutate.mockRejectedValueOnce(new Error("Insufficient permissions"));
    rerender(<SiteCrawlTab />);
    const textarea = screen.getAllByLabelText(/Target URLs/i)[0];
    fireEvent.change(textarea, { target: { value: "https://clinic-a.example.com\nhttps://clinic-b.example.com" } });
    const submitBtn = screen.getAllByRole("button", { name: /Run Multi-Site Crawl/i })[0];
    fireEvent.click(submitBtn);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("renders Enterprise Parity & ML tab (53 parity checks, 200-checkpoint DAG, deterministic ML shadow telemetry, and agent backend enrichment bundle) plus Generator WebMCP artifacts", () => {
    render(
      <MemoryRouter>
        <TitanEngineMatrix />
      </MemoryRouter>,
    );

    const parityTab = screen.getByRole("button", { name: /Enterprise Parity & ML/i });
    expect(parityTab.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(parityTab);
    expect(parityTab.getAttribute("aria-pressed")).toBe("true");

    expect(
      screen.getByText(/BigQuery, Semrush, Ahrefs, Vercel\/Cloud & LLM Parity/i),
    ).toBeTruthy();
    expect(screen.getByText(/Unified 200-Checkpoint Graph/i)).toBeTruthy();
    expect(screen.getByText(/Deterministic ML Shadow Telemetry/i)).toBeTruthy();
    expect(screen.getByText(/archetype-linear-v1/i)).toBeTruthy();
    expect(screen.getAllByText(/llms-chunks\.jsonl/i).length).toBeGreaterThan(0);

    const genTab = screen.getByRole("button", { name: /Layer 1–7 Code Generator/i });
    fireEvent.click(genTab);
    expect(screen.getByText(/WebMCP & Agent-Readiness Artifacts/i)).toBeTruthy();
  });
});
