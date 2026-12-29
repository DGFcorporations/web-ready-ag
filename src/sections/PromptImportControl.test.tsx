import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import PromptImportControl from "./PromptImportControl";

const { previewMutate, importMutate } = vi.hoisted(() => ({
  previewMutate: vi.fn(),
  importMutate: vi.fn(),
}));

vi.mock("@/providers/trpc", () => ({
  trpc: {
    enterprise: {
      previewPromptBatch: {
        useMutation: () => ({ mutateAsync: previewMutate }),
      },
      importPromptBatch: {
        useMutation: () => ({ mutateAsync: importMutate }),
      },
    },
  },
}));

const CSV_CONTENT =
  "prompt,stage,engine,citedBrand,provenance,sentiment\nhello,decision,chatgpt,true,owned,favorable\n";

function previewResult(overrides: Record<string, unknown> = {}) {
  return {
    format: "csv",
    runCount: 1,
    uniquePromptCount: 1,
    enginesCovered: ["chatgpt"],
    benchmark: {
      totalRuns: 1,
      uniquePromptsCount: 1,
      enginesCovered: ["chatgpt"],
      referenceRatePct: 100,
      shareOfModelPct: 100,
      passes25PromptMinimum: false,
      passes5EngineMinimum: false,
      passesSentimentTarget: false,
    },
    ...overrides,
  };
}

describe("PromptImportControl", () => {
  beforeEach(() => {
    previewMutate.mockReset();
    importMutate.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("pastes CSV, checks rows, then saves after a preview", async () => {
    previewMutate.mockResolvedValue(previewResult());
    importMutate.mockResolvedValue({ inserted: 1, benchmark: previewResult().benchmark });

    render(<PromptImportControl />);

    const saveButton = screen.getByRole("button", { name: /Save import/i }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/CSV or JSON content/i), {
      target: { value: CSV_CONTENT },
    });
    fireEvent.click(screen.getByRole("button", { name: /Check rows/i }));

    await waitFor(() => {
      expect(screen.getByText(/Ready to save: 1 rows/i)).toBeTruthy();
    });
    expect(previewMutate).toHaveBeenCalledWith({ content: CSV_CONTENT, format: "auto" });
    expect(screen.getByText(/Engines covered: chatgpt/i)).toBeTruthy();
    expect(screen.getByText(/25-prompt minimum: not met/i)).toBeTruthy();
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/^Domain$/i), {
      target: { value: " example.com " },
    });
    expect(saveButton.disabled).toBe(false);
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText(/Saved 1 prompt runs/i)).toBeTruthy();
    });
    expect(importMutate).toHaveBeenCalledWith({
      domain: "example.com",
      content: CSV_CONTENT,
      format: "auto",
    });
    expect(saveButton.disabled).toBe(true);
  });

  it("shows row errors from the preview and keeps save disabled", async () => {
    previewMutate.mockRejectedValue(
      new Error("Buyer-prompt import failed:\n- row 2: citedBrand must be true/false, yes/no, or 1/0."),
    );

    render(<PromptImportControl />);

    fireEvent.change(screen.getByLabelText(/CSV or JSON content/i), {
      target: { value: CSV_CONTENT },
    });
    fireEvent.click(screen.getByRole("button", { name: /Check rows/i }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("row 2: citedBrand must be true/false");
    expect(alert.textContent).not.toContain("Buyer-prompt import failed:");
    expect(
      (screen.getByRole("button", { name: /Save import/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("loads CSV or JSON from an uploaded file", async () => {
    previewMutate.mockResolvedValue(previewResult());
    render(<PromptImportControl />);

    const fileInput = screen.getByLabelText(/Upload file/i) as HTMLInputElement;
    const file = new File([CSV_CONTENT], "runs.csv", { type: "text/csv" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(
        (screen.getByLabelText(/CSV or JSON content/i) as HTMLTextAreaElement).value,
      ).toBe(CSV_CONTENT);
    });
    expect(screen.getByText(/Loaded file: runs.csv/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Check rows/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ready to save: 1 rows/i)).toBeTruthy();
    });
  });

  it("clears the preview when the pasted content changes", async () => {
    previewMutate.mockResolvedValue(previewResult());
    render(<PromptImportControl />);

    const textarea = screen.getByLabelText(/CSV or JSON content/i);
    fireEvent.change(textarea, { target: { value: CSV_CONTENT } });
    fireEvent.click(screen.getByRole("button", { name: /Check rows/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ready to save: 1 rows/i)).toBeTruthy();
    });

    fireEvent.change(textarea, { target: { value: `${CSV_CONTENT}extra,decision,chatgpt,true,owned,favorable\n` } });
    expect(screen.queryByText(/Ready to save/i)).toBeNull();
  });
});
