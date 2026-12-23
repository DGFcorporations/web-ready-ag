/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), tests/scoring.test.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): relative imports.
 */

import { describe, expect, it } from "vitest";
import {
  combinedScore,
  individualCheckScore,
  overallScore,
  recommendations,
  scoreCategories,
  scoreChecks,
  scoreEngines,
  scoreLayers,
} from "./scoring";
import type { CheckResult } from "./types";

const check = (over: Partial<CheckResult>): CheckResult => ({
  id: over.id ?? Math.random().toString(36),
  category: "onpage",
  title: "Check",
  status: "pass",
  weight: 1,
  priority: "medium",
  summary: "",
  ...over,
});

describe("scoreCategories", () => {
  it("weights checks, counts warnings as half and ignores info", () => {
    const [onpage] = scoreCategories([
      check({ status: "pass", weight: 2 }),
      check({ status: "warn", weight: 1 }),
      check({ status: "fail", weight: 1 }),
      check({ status: "info", weight: 5 }),
    ]);
    expect(onpage.score).toBe(63);
    expect(onpage.grade).toBe("C");
    expect(onpage.counts).toEqual({ pass: 1, warn: 1, fail: 1, info: 1 });
  });

  it("gives a category with nothing to score full marks", () => {
    const categories = scoreCategories([]);
    expect(categories.every((c) => c.score === 100)).toBe(true);
  });
});

describe("overallScore", () => {
  it("weighs categories by importance", () => {
    const categories = scoreCategories([check({ status: "fail", category: "onpage" })]);
    // On-page is 30% of the score; every other category is perfect.
    expect(overallScore(categories)).toBe(70);
  });
});

describe("combined layer, engine and individual check scoring", () => {
  it("gives each check its own score", () => {
    expect(["pass", "warn", "fail", "info"].map((s) => individualCheckScore(s as never))).toEqual([
      100, 50, 0, 0,
    ]);
  });

  it("rolls individual checks up into 7 layers and 4 engines", () => {
    const checks = [
      check({ id: "title", category: "onpage", layer: 5, engine: "aeo", status: "pass", weight: 3 }),
      check({ id: "https", category: "security", layer: 1, engine: "aio", status: "fail", weight: 3 }),
    ];
    expect(scoreChecks(checks)).toBe(50);

    const layers = scoreLayers(checks);
    expect(layers).toHaveLength(7);
    expect(layers.find((l) => l.layerNumber === 5)?.score).toBe(100);
    expect(layers.find((l) => l.layerNumber === 1)?.score).toBe(0);

    const engines = scoreEngines(checks);
    expect(engines.map((e) => e.id)).toEqual(["seo", "aeo", "geo", "aio"]);
    expect(engines.find((e) => e.id === "aeo")?.score).toBe(100);
    expect(engines.find((e) => e.id === "aio")?.score).toBe(0);
  });

  it("combines the checks score, layer average and engine average equally", () => {
    const checks = [
      check({ id: "title", category: "onpage", layer: 5, engine: "aeo", status: "pass", weight: 3 }),
      check({ id: "h1", category: "onpage", layer: 5, engine: "aeo", status: "pass", weight: 3 }),
      check({ id: "https", category: "security", layer: 1, engine: "aio", status: "fail", weight: 3 }),
    ];
    const combined = combinedScore(checks);
    // Category-weighted check score: onpage 100 (30%) + security 0 (12%) + empty categories 100.
    expect(combined.breakdown).toEqual({
      checks: 88,
      layers: 50,
      engines: 50,
    });
    expect(combined.score).toBe(63);
    expect(combined.grade).toBe("C");
  });

  it("gives 100 when every individual check is optimized", () => {
    const checks = ["title", "https", "open-graph", "llms-txt"].map((id, i) =>
      check({ id, layer: (i % 7) + 1, engine: (["seo", "aeo", "geo", "aio"] as const)[i] }),
    );
    const combined = combinedScore(checks);
    expect(combined.breakdown).toEqual({ checks: 100, layers: 100, engines: 100 });
    expect(combined.score).toBe(100);
    expect(combined.grade).toBe("A+");
  });
});

describe("recommendations", () => {
  it("lists problems by priority, then failures before warnings", () => {
    const list = recommendations([
      check({ id: "low-fail", priority: "low", status: "fail" }),
      check({ id: "high-warn", priority: "high", status: "warn" }),
      check({ id: "high-fail", priority: "high", status: "fail" }),
      check({ id: "passing", priority: "high", status: "pass" }),
    ]);
    expect(list.map((c) => c.id)).toEqual(["high-fail", "high-warn", "low-fail"]);
  });
});
