// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import ClassicAuditTab from "./ClassicAuditTab";
import { auditHtmlOffline } from "../../../api/lib/seo-audit";

const { mutateAsync, auditHtmlAsync, compareAsync } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  auditHtmlAsync: vi.fn(),
  compareAsync: vi.fn(),
}));

vi.mock("@/providers/trpc", () => ({
  trpc: {
    seoAudit: {
      runLive: {
        useMutation: () => ({
          mutateAsync,
          isPending: false,
          error: null,
        }),
      },
      auditHtml: {
        useMutation: () => ({
          mutateAsync: auditHtmlAsync,
          isPending: false,
          error: null,
        }),
      },
      compare: {
        useMutation: () => ({
          mutateAsync: compareAsync,
          isPending: false,
          error: null,
        }),
      },
    },
  },
}));

const report = auditHtmlOffline({
  url: "https://example.com/",
  html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Example Services in Tampa | Example Co</title><meta name="description" content="Example services in Tampa with a clear description for the audit engine and enough characters to pass."></head><body><main><h1>Example services</h1><h2>Details</h2><p>${"Readable content for the classic audit. ".repeat(30)}</p></main></body></html>`,
});

describe("ClassicAuditTab", () => {
  beforeEach(() => {
    mutateAsync.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("runs the classic audit and renders the grade, categories, fixes and checks", async () => {
    mutateAsync.mockResolvedValue(report);
    render(<ClassicAuditTab />);

    fireEvent.change(screen.getByLabelText(/Public Target Website URL/i), {
      target: { value: "https://example.com/" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Run Classic 74-Check Audit/i }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ url: "https://example.com/" }));
    expect(await screen.findByText(/Classic SEO Score/i)).toBeTruthy();
    expect(screen.getAllByText(/On-page SEO/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/All Classic Checks by Category/i)).toBeTruthy();
    expect(screen.getByRole("region", { name: /Classic audit checks/i })).toBeTruthy();
    expect(screen.getByText(/7-Layer Scores/i)).toBeTruthy();
    expect(screen.getByText(/4-Engine Scores \(SEO, AEO, GEO, AIO\)/i)).toBeTruthy();
    expect(screen.getByText(/Score formula/i)).toBeTruthy();
    expect(screen.getAllByText(/Check score/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Layer \d/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(new RegExp(`${report.score}/100`)).length).toBeGreaterThan(0);
    expect(screen.getByText(/PageSpeed checks were skipped/i)).toBeTruthy();
  });

  it("shows the error alert when the classic audit fails", async () => {
    mutateAsync.mockRejectedValue(new Error("Blocked URL."));
    render(<ClassicAuditTab />);

    fireEvent.click(screen.getByRole("button", { name: /Run Classic 74-Check Audit/i }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Blocked URL\./);
  });

  it("supports Offline HTML Paste mode via seoAudit.auditHtml", async () => {
    auditHtmlAsync.mockResolvedValue(report);
    render(<ClassicAuditTab />);

    fireEvent.click(screen.getByRole("button", { name: /Offline HTML Mode/i }));
    fireEvent.change(screen.getByLabelText(/Raw HTML Source/i), {
      target: { value: "<!doctype html><html><body><h1>Offline</h1></body></html>" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Audit Pasted HTML/i }));

    await waitFor(() => expect(auditHtmlAsync).toHaveBeenCalled());
    expect(await screen.findByText(/Classic SEO Score/i)).toBeTruthy();
  });
});
