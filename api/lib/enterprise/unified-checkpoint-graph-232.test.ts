import { describe, expect, it } from "vitest";
import type { GeoPromptRunInput, LlmEngineId } from "./types";
import {
  BASE_EVIDENCE_CHECKPOINT_COUNT,
  CHECKPOINT_POINT_VALUES,
  GEO_PROMPT_CHECKPOINT_COUNT,
  LAYER_INTEGRITY_CHECKPOINT_COUNT,
  UNIFIED_CHECKPOINT_COUNT,
  buildUnifiedCheckpointGraph,
  computeRollupScore,
  layerIntegrityStatusForScore,
} from "./unified-checkpoint-graph";

const SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Apex Regenerative Health Clinic | Austin, TX</title>
  <meta name="description" content="Physician-led regenerative medicine, peptide therapy, and longevity protocols in Austin, Texas with transparent clinical pricing." />
  <link rel="canonical" href="https://apex.example.com/" />
</head>
<body>
  <main>
    <h1>Apex Regenerative Health Clinic</h1>
    <p>Comprehensive biomarker evaluation and clinical peptide optimization in Austin, TX.</p>
  </main>
</body>
</html>`;

const PINNED_ENGINES: LlmEngineId[] = [
  "chatgpt",
  "google_aio",
  "google_ai_mode",
  "perplexity",
  "claude",
];

function baseInput() {
  return {
    url: "https://apex.example.com/",
    html: SAMPLE_HTML,
    robotsTxt: "User-agent: *\nAllow: /\n",
    hasLlmsTxt: true,
  };
}

function promptRun(
  prompt: string,
  engine: LlmEngineId,
  overrides: Partial<GeoPromptRunInput> = {},
): GeoPromptRunInput {
  return {
    prompt,
    stage: "decision",
    engine,
    citedBrand: true,
    competitorCitations: 0,
    provenance: "owned",
    sentiment: "favorable",
    ...overrides,
  };
}

function perfectMatrix(promptCount: number): GeoPromptRunInput[] {
  const runs: GeoPromptRunInput[] = [];
  for (let i = 1; i <= promptCount; i++) {
    for (const engine of PINNED_ENGINES) {
      runs.push(promptRun(`buyer prompt ${i}`, engine));
    }
  }
  return runs;
}

describe("Unified 232-Checkpoint Half-Point Rubric", () => {
  it("defines exactly 200 base evidence + 7 layer-integrity + 25 GEO prompt checkpoints", () => {
    expect(BASE_EVIDENCE_CHECKPOINT_COUNT).toBe(200);
    expect(LAYER_INTEGRITY_CHECKPOINT_COUNT).toBe(7);
    expect(GEO_PROMPT_CHECKPOINT_COUNT).toBe(25);
    expect(UNIFIED_CHECKPOINT_COUNT).toBe(232);

    const graph = buildUnifiedCheckpointGraph(baseInput());
    expect(graph.version).toBe("4.0.0");
    expect(graph.totalCheckpoints).toBe(232);
    expect(graph.rows).toHaveLength(232);
    expect(new Set(graph.rows.map((r) => r.checkpoint_id)).size).toBe(232);
    expect(graph.rows.filter((r) => r.suite === "layer_integrity_7")).toHaveLength(7);
    expect(graph.rows.filter((r) => r.suite === "geo_prompt_25")).toHaveLength(25);
    expect(graph.graph.nodeCount).toBe(249);
    expect(graph.scoring).toMatchObject({
      totalCheckpoints: 232,
      baseEvidenceCheckpoints: 200,
      layerIntegrityCheckpoints: 7,
      geoPromptCheckpoints: 25,
      scaleMax: 100,
      pointValues: { pass: 1, warn: 0.5, fail: 0 },
    });
  });

  it("canonicalizes every applicable row to pass=1.0, warn=0.5, fail=0.0 scaled by 100", () => {
    const graph = buildUnifiedCheckpointGraph(baseInput());
    for (const row of graph.rows) {
      if (row.status === "pass" || row.status === "warn" || row.status === "fail") {
        expect(row.pointScore).toBe(CHECKPOINT_POINT_VALUES[row.status]);
        expect(row.score).toBe(row.pointScore! * 100);
        expect([100, 50, 0]).toContain(row.score);
      } else {
        expect(row.pointScore).toBeNull();
        expect(row.score).toBeNull();
      }
    }
    for (const check of graph.mobileReport.checks) {
      expect([100, 50, 0, null]).toContain(check.score);
    }
  });

  it("computes weighted half-point rollups scaled cleanly to a 0-100 overall score", () => {
    const halfCredit = computeRollupScore([
      { status: "pass", pointScore: 1, weight: 1 },
      { status: "warn", pointScore: 0.5, weight: 1 },
      { status: "fail", pointScore: 0, weight: 1 },
      { status: "not_applicable", pointScore: null, weight: 10 },
    ]);
    expect(halfCredit).toMatchObject({
      applicable: 3,
      passed: 1,
      warn: 1,
      fail: 1,
      score: 50,
    });

    const weighted = computeRollupScore([
      { status: "pass", pointScore: 1, weight: 2 },
      { status: "warn", pointScore: 0.5, weight: 1 },
    ]);
    expect(weighted.score).toBe(83); // (2*1 + 1*0.5) / 3 * 100 = 83.33 -> 83
  });

  it("uses deterministic 80/55 thresholds for the seven layer-integrity gates", () => {
    expect(layerIntegrityStatusForScore(100)).toBe("pass");
    expect(layerIntegrityStatusForScore(80)).toBe("pass");
    expect(layerIntegrityStatusForScore(79)).toBe("warn");
    expect(layerIntegrityStatusForScore(55)).toBe("warn");
    expect(layerIntegrityStatusForScore(54)).toBe("fail");
    expect(layerIntegrityStatusForScore(0)).toBe("fail");

    const graph = buildUnifiedCheckpointGraph(baseInput());
    const layerRows = graph.rows.filter((r) => r.suite === "layer_integrity_7");
    expect(layerRows.map((r) => r.checkpoint_id)).toEqual([
      "layer-1-integrity",
      "layer-2-integrity",
      "layer-3-integrity",
      "layer-4-integrity",
      "layer-5-integrity",
      "layer-6-integrity",
      "layer-7-integrity",
    ]);
    for (const row of layerRows) {
      expect(row.measured_value).toMatch(/^base evidence score \d+\/100 across \d+ applicable checkpoints/);
      expect(row.deterministic_goal).toContain("pass at >=80");
      expect(row.deterministic_goal).toContain("half credit at >=55");
    }
  });

  it("marks all 25 GEO prompt slots not_applicable when no measured prompt matrix is supplied", () => {
    const graph = buildUnifiedCheckpointGraph(baseInput());
    const promptRows = graph.rows.filter((r) => r.suite === "geo_prompt_25");
    expect(promptRows).toHaveLength(25);
    expect(promptRows.map((r) => r.checkpoint_id)).toEqual(
      Array.from({ length: 25 }, (_, i) => `geo-prompt-${String(i + 1).padStart(2, "0")}`),
    );
    for (const row of promptRows) {
      expect(row.status).toBe("not_applicable");
      expect(row.pointScore).toBeNull();
      expect(row.score).toBeNull();
      expect(row.measured_value).toContain("not measured");
    }
  });

  it("scores a perfect measured 10-prompt matrix and fails the 15 unexecuted slots deterministically", () => {
    const graph = buildUnifiedCheckpointGraph({
      ...baseInput(),
      geoPromptRuns: perfectMatrix(10),
    });
    const promptRows = graph.rows
      .filter((r) => r.suite === "geo_prompt_25")
      .sort((a, b) => a.checkpoint_id.localeCompare(b.checkpoint_id));

    expect(promptRows.slice(0, 10).every((r) => r.status === "pass")).toBe(true);
    expect(promptRows.slice(0, 10).every((r) => r.pointScore === 1)).toBe(true);
    expect(promptRows.slice(10).every((r) => r.status === "fail")).toBe(true);
    expect(promptRows.slice(10).every((r) => r.pointScore === 0)).toBe(true);
    expect(promptRows[9].measured_value).toContain("5/5 engines measured");
    expect(promptRows[9].measured_value).toContain("5 favorable citations");
  });

  it("distinguishes pass, half-credit consensus, and fail outcomes across measured prompt slots", () => {
    const runs: GeoPromptRunInput[] = [];
    // Slot 1: full 5-engine favorable consensus -> pass.
    for (const engine of PINNED_ENGINES) runs.push(promptRun("consensus prompt", engine));
    // Slot 2: only 4 of the 5 pinned engines measured -> half credit, not pass.
    for (const engine of PINNED_ENGINES.slice(0, 4)) runs.push(promptRun("incomplete coverage prompt", engine));
    // Slot 3: positive evidence exists, but only 2 favorable pinned citations -> half credit.
    runs.push(promptRun("mixed consensus prompt", "chatgpt"));
    runs.push(promptRun("mixed consensus prompt", "google_aio"));
    runs.push(promptRun("mixed consensus prompt", "google_ai_mode", { citedBrand: false, sentiment: "neutral" }));
    runs.push(promptRun("mixed consensus prompt", "perplexity", { citedBrand: false, sentiment: "neutral" }));
    runs.push(promptRun("mixed consensus prompt", "claude", { citedBrand: false, sentiment: "neutral" }));
    // Slot 4: fully measured with no positive citation evidence -> fail.
    for (const engine of PINNED_ENGINES) {
      runs.push(promptRun("no citation prompt", engine, { citedBrand: false, sentiment: "neutral" }));
    }
    // Slot 5: unfavorable citations are negative evidence, not half-credit positive visibility.
    for (const engine of PINNED_ENGINES) {
      runs.push(promptRun("unfavorable citation prompt", engine, { sentiment: "unfavorable" }));
    }

    const graph = buildUnifiedCheckpointGraph({ ...baseInput(), geoPromptRuns: runs });
    const byId = new Map(
      graph.rows
        .filter((r) => r.suite === "geo_prompt_25")
        .map((r) => [r.checkpoint_id, r]),
    );
    expect(byId.get("geo-prompt-01")?.status).toBe("pass");
    expect(byId.get("geo-prompt-01")?.pointScore).toBe(1);
    expect(byId.get("geo-prompt-02")?.status).toBe("warn");
    expect(byId.get("geo-prompt-02")?.pointScore).toBe(0.5);
    expect(byId.get("geo-prompt-03")?.status).toBe("warn");
    expect(byId.get("geo-prompt-03")?.pointScore).toBe(0.5);
    expect(byId.get("geo-prompt-04")?.status).toBe("fail");
    expect(byId.get("geo-prompt-04")?.pointScore).toBe(0);
    expect(byId.get("geo-prompt-05")?.status).toBe("fail");
    expect(byId.get("geo-prompt-05")?.pointScore).toBe(0);
    expect(byId.get("geo-prompt-05")?.measured_value).toContain("5 unfavorable");
    expect(byId.get("geo-prompt-06")?.status).toBe("fail");
  });

  it("groups prompts case-insensitively after whitespace normalization in deterministic first-seen order", () => {
    const runs: GeoPromptRunInput[] = [
      ...PINNED_ENGINES.map((engine) => promptRun("  Best   Clinic Near Me  ", engine)),
      ...PINNED_ENGINES.map((engine) => promptRun("best clinic near me", engine)),
    ];
    const graph = buildUnifiedCheckpointGraph({ ...baseInput(), geoPromptRuns: runs });
    const first = graph.rows.find((r) => r.checkpoint_id === "geo-prompt-01");
    const second = graph.rows.find((r) => r.checkpoint_id === "geo-prompt-02");
    expect(first?.status).toBe("pass");
    expect(first?.measured_value).toContain("Best Clinic Near Me");
    expect(first?.measured_value).toContain("5/5 engines measured");
    expect(second?.status).toBe("fail");
  });

  it("accepts measured prompt telemetry through parityInput and keeps converged benchmark graph nodes synchronized", () => {
    const graph = buildUnifiedCheckpointGraph({
      ...baseInput(),
      parityInput: {
        url: "https://apex.example.com/",
        html: SAMPLE_HTML,
        geoPromptRuns: perfectMatrix(1),
      },
    });
    expect(graph.rows.find((r) => r.checkpoint_id === "geo-prompt-01")?.status).toBe("pass");
    expect(graph.rows.find((r) => r.checkpoint_id === "geo-prompt-02")?.status).toBe("fail");

    const benchRow = graph.rows.find((r) => r.checkpoint_id === "bench-clevelandclinic-delta");
    const benchNode = graph.graph.nodes.find((n) => n.id === "bench-clevelandclinic-delta");
    expect(benchRow).toBeDefined();
    expect(benchNode?.status).toBe(benchRow?.status);
    expect(benchNode?.pointScore).toBe(benchRow?.pointScore);
    expect(benchNode?.score).toBe(benchRow?.score);
  });
});
