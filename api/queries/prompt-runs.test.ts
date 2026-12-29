import { beforeEach, describe, expect, it, vi } from "vitest";

const { rowsState } = vi.hoisted(() => ({
  rowsState: { rows: [] as unknown[] },
}));

vi.mock("./connection", () => ({
  resolveDatabaseUrl: () => "mysql://test",
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: () => ({
            limit: () => Promise.resolve(rowsState.rows),
          }),
        }),
      }),
    }),
  }),
}));

import { loadPromptRunsForDomain, normalizePromptRunDomain } from "./prompt-runs";

function storedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    domain: "example.com",
    promptText: "best clinic in austin",
    stage: "decision",
    engine: "chatgpt",
    citedBrand: true,
    competitorCitations: 1,
    provenance: "owned",
    sentiment: "favorable",
    responseExcerpt: "Cited near the top.",
    measuredAt: new Date(),
    createdAt: new Date(),
    ...overrides,
  };
}

describe("loadPromptRunsForDomain", () => {
  beforeEach(() => {
    rowsState.rows = [];
  });

  it("normalizes domain inputs to a bare lowercase host", () => {
    expect(normalizePromptRunDomain("https://WWW.Example.com/path?q=1")).toBe("example.com");
    expect(normalizePromptRunDomain("example.com")).toBe("example.com");
    expect(normalizePromptRunDomain(" example.com. ")).toBe("example.com");
    expect(normalizePromptRunDomain("")).toBe("");
  });

  it("loads stored rows as prompt runs and skips invalid rows", async () => {
    rowsState.rows = [
      storedRow(),
      storedRow({ id: 2, promptText: "bad engine", engine: "bing" }),
      storedRow({ id: 3, engine: "perplexity", responseExcerpt: null }),
    ];

    const runs = await loadPromptRunsForDomain("https://www.Example.com/");
    expect(runs).toHaveLength(2);
    expect(runs?.[0]).toMatchObject({
      prompt: "best clinic in austin",
      stage: "decision",
      engine: "chatgpt",
      citedBrand: true,
      competitorCitations: 1,
      provenance: "owned",
      sentiment: "favorable",
      responseExcerpt: "Cited near the top.",
    });
    expect(runs?.[1].engine).toBe("perplexity");
    expect(runs?.[1].responseExcerpt).toBeUndefined();
  });

  it("returns undefined when the domain has no stored runs", async () => {
    rowsState.rows = [];
    expect(await loadPromptRunsForDomain("example.com")).toBeUndefined();
    expect(await loadPromptRunsForDomain("")).toBeUndefined();
  });
});
