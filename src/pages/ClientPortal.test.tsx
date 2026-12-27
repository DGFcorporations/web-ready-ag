import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

const mockSharedPortal = {
  domain: {
    domain: "https://example.com/",
    displayName: "Palm Coast Med Spa",
    brandAccent: "#C8A45C",
  },
  latestSnapshot: {
    id: 10,
    overallScore: 95,
    grade: "A+",
    parityScore: 97,
    mobileScore: 99,
    seoScore: 96,
    aeoScore: 95,
    geoScore: 94,
    aioScore: 95,
    passCount: 162,
    warnCount: 4,
    failCount: 0,
    missingCount: 0,
    graphSha256: "a".repeat(64),
    createdAt: new Date("2026-12-27T12:00:00Z"),
    reportHtml: "<!DOCTYPE html><html><body>Report</body></html>",
    perSiteSql: "INSERT INTO wra_site_audits VALUES ();",
    summary: {
      totalCheckpoints: 200,
      overallScore: 95,
      grade: "A+",
      parityScore: 97,
      mobileScore: 99,
      mobileParityRatio: 1,
      engines: {
        seo: { score: 96, grade: "A+" },
        aeo: { score: 95, grade: "A+" },
        geo: { score: 94, grade: "A" },
        aio: { score: 95, grade: "A+" },
      },
      layers: [
        { layerId: 1, name: "Edge speed, bot allowlist and crawl fence", score: 97, grade: "A+", passed: 48, warn: 1, fail: 0 },
      ],
      benchmarkDeltas: [
        { id: "cleveland-clinic", name: "Cleveland Clinic", role: "anchor", benchmarkScore: 95, clientScore: 95, scoreDelta: 0 },
      ],
      statusCounts: { pass: 162, warn: 4, fail: 0, missing: 0 },
    },
  },
  trend: [
    {
      id: 9,
      overallScore: 84,
      grade: "B+",
      parityScore: 86,
      mobileScore: 90,
      seoScore: 85,
      aeoScore: 84,
      geoScore: 82,
      aioScore: 83,
      passCount: 140,
      warnCount: 12,
      failCount: 6,
      missingCount: 4,
      graphSha256: "b".repeat(64),
      createdAt: new Date("2026-12-20T12:00:00Z"),
    },
    {
      id: 10,
      overallScore: 95,
      grade: "A+",
      parityScore: 97,
      mobileScore: 99,
      seoScore: 96,
      aeoScore: 95,
      geoScore: 94,
      aioScore: 95,
      passCount: 162,
      warnCount: 4,
      failCount: 0,
      missingCount: 0,
      graphSha256: "a".repeat(64),
      createdAt: new Date("2026-12-27T12:00:00Z"),
    },
  ],
  remediationItems: [
    {
      id: 1,
      checkpointId: "classic-og-image",
      layerId: 6,
      engine: "geo",
      priority: "high",
      status: "open" as const,
      title: "classic-og-image (MISSING_ON_SITE)",
      remediation: "Publish 1200x630 OpenGraph image.",
      artifactTarget: "og-image.png",
    },
    {
      id: 2,
      checkpointId: "ai-jsonld-block-depth",
      layerId: 2,
      engine: "aeo",
      priority: "medium",
      status: "verified" as const,
      title: "ai-jsonld-block-depth (PASS)",
      remediation: "Emit 3 connected JSON-LD blocks.",
      artifactTarget: "entity-graph.jsonld",
    },
  ],
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

vi.mock("@/components/Navigation", () => ({
  default: () => <nav data-testid="nav" />,
}));

vi.mock("@/components/Footer", () => ({
  default: () => <footer data-testid="footer" />,
}));

vi.mock("@/providers/trpc", () => ({
  trpc: {
    useUtils: () => ({
      clientPortal: {
        domainOverview: { invalidate: vi.fn() },
        downloadReport: { fetch: vi.fn() },
      },
    }),
    clientPortal: {
      myDomains: { useQuery: () => ({ data: undefined, isLoading: false }) },
      domainOverview: { useQuery: () => ({ data: undefined, isLoading: false }) },
      getSharedPortal: {
        useQuery: () => ({ data: mockSharedPortal, isLoading: false, error: null }),
      },
      updateRemediationStatus: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      requestRescan: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
    },
  },
}));

import ClientPortal from "./ClientPortal";

describe("ClientPortal", () => {
  it("renders confidential shared token portal with 200-point score, trend, filterable checklist, and noindex meta", () => {
    render(
      <MemoryRouter initialEntries={["/portal/secret-token-1234567890"]}>
        <Routes>
          <Route path="/portal/:token" element={<ClientPortal />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Palm Coast Med Spa")).toBeTruthy();
    expect(screen.getAllByText(/95\/100/).length).toBeGreaterThan(0);
    expect(screen.getByText("Audit Score Progression (2 snapshots)")).toBeTruthy();
    expect(screen.getByText(/classic-og-image/)).toBeTruthy();
    expect(screen.getByText(/ai-jsonld-block-depth/)).toBeTruthy();

    // Filter to verified only
    fireEvent.click(screen.getByRole("button", { name: "verified" }));
    expect(screen.queryByText(/classic-og-image/)).toBeNull();
    expect(screen.getByText(/ai-jsonld-block-depth/)).toBeTruthy();

    // Enforce noindex meta tag
    const robotsMeta = document.querySelector('meta[name="robots"]');
    expect(robotsMeta?.getAttribute("content")).toBe("noindex, nofollow");
  });
});
