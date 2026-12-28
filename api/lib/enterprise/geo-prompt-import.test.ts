import { describe, expect, it } from "vitest";
import { evaluateGeoPromptBenchmark } from "./geo-benchmark";
import {
  GEO_PROMPT_IMPORT_MAX_RUNS,
  GeoPromptImportError,
  geoPromptRunsSchema,
  parseGeoPromptImportText,
} from "./geo-prompt-import";
import type { GeoPromptRunInput, LlmEngineId } from "./types";
import { buildUnifiedCheckpointGraph } from "./unified-checkpoint-graph";

const PINNED_ENGINES: LlmEngineId[] = [
  "chatgpt",
  "google_aio",
  "google_ai_mode",
  "perplexity",
  "claude",
];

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

function csvField(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function captureImportError(fn: () => unknown): GeoPromptImportError {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(GeoPromptImportError);
    return err as GeoPromptImportError;
  }
  throw new Error("Expected GeoPromptImportError");
}

function fullMatrixCsv(): string {
  const header = [
    "Prompt",
    "Stage",
    "Engine",
    "cited_brand",
    "Competitor Citations",
    "provenance",
    "sentiment",
    "response_excerpt",
  ].join(",");
  const lines = [header];
  for (let promptIndex = 0; promptIndex < 25; promptIndex += 1) {
    const prompt =
      promptIndex === 0
        ? 'Best "clinic" in Austin, TX?'
        : promptIndex === 1
          ? "Second line prompt\nwith newline"
          : `buyer prompt ${promptIndex + 1}`;
    for (let engineIndex = 0; engineIndex < PINNED_ENGINES.length; engineIndex += 1) {
      const rowIndex = promptIndex * PINNED_ENGINES.length + engineIndex;
      const citedToken = ["true", "TRUE", "yes", "1", "y"][rowIndex % 5];
      const stage = ["awareness", "consideration", "decision"][promptIndex % 3];
      const provenance = ["owned", "earned third party", "earned_third_party"][rowIndex % 3];
      const sentiment = ["favorable", "Favorable", "favorable"][rowIndex % 3];
      lines.push(
        [
          csvField(prompt),
          stage,
          PINNED_ENGINES[engineIndex],
          citedToken,
          rowIndex === 0 ? "2" : "",
          provenance,
          sentiment,
          rowIndex === 0 ? csvField("  Cited in a comparison, with details.  ") : "",
        ].join(","),
      );
    }
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

describe("Buyer-prompt import (CSV/JSON) for the 25 GEO checkpoints", () => {
  it("parses a 25-prompt x 5-engine CSV matrix and scores all 25 GEO checkpoints as pass", () => {
    const parsed = parseGeoPromptImportText(fullMatrixCsv());

    expect(parsed.format).toBe("csv");
    expect(parsed.runs).toHaveLength(125);
    expect(parsed.uniquePromptCount).toBe(25);
    expect(parsed.enginesCovered).toEqual(PINNED_ENGINES);
    expect(parsed.runs[0]).toMatchObject({
      prompt: 'Best "clinic" in Austin, TX?',
      stage: "awareness",
      engine: "chatgpt",
      citedBrand: true,
      competitorCitations: 2,
      provenance: "owned",
      sentiment: "favorable",
      responseExcerpt: "Cited in a comparison, with details.",
    });
    expect(parsed.runs[1].competitorCitations).toBe(0);
    expect(parsed.runs[5].prompt).toBe("Second line prompt with newline");
    expect(parsed.runs.some((run) => run.responseExcerpt !== undefined && run.prompt !== parsed.runs[0].prompt)).toBe(false);

    const bench = evaluateGeoPromptBenchmark(parsed.runs);
    expect(bench.totalRuns).toBe(125);
    expect(bench.uniquePromptsCount).toBe(25);
    expect(bench.referenceRatePct).toBe(100);
    expect(bench.passes25PromptMinimum).toBe(true);
    expect(bench.passes5EngineMinimum).toBe(true);
    expect(bench.passesSentimentTarget).toBe(true);

    const graph = buildUnifiedCheckpointGraph({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
      geoPromptRuns: parsed.runs,
    });
    const promptRows = graph.rows.filter((row) => row.suite === "geo_prompt_25");
    expect(promptRows).toHaveLength(25);
    expect(promptRows.every((row) => row.status === "pass" && row.pointScore === 1)).toBe(true);
    expect(promptRows[0].measured_value).toContain("5/5 engines measured");
  });

  it("parses JSON array and { runs } forms with normalized keys and marks unexecuted slots as fail", () => {
    const rows = PINNED_ENGINES.map((engine) => ({
      prompt: "Best clinic in Austin?",
      stage: "Decision",
      engine:
        engine === "chatgpt"
          ? "ChatGPT"
          : engine === "google_ai_mode"
            ? "Google AI Mode"
            : engine,
      cited_brand: true,
      competitor_citations: 1,
      provenance: "earned third party",
      sentiment: "Favorable",
      response_excerpt: "  Cited near the top.  ",
    }));

    const fromObject = parseGeoPromptImportText(
      `\uFEFF  ${JSON.stringify({ runs: rows })}`,
    );
    expect(fromObject.format).toBe("json");
    expect(fromObject.runs).toHaveLength(5);
    expect(fromObject.uniquePromptCount).toBe(1);
    expect(fromObject.enginesCovered).toEqual(PINNED_ENGINES);
    expect(fromObject.runs[0]).toMatchObject({
      engine: "chatgpt",
      provenance: "earned_third_party",
      sentiment: "favorable",
      competitorCitations: 1,
      responseExcerpt: "Cited near the top.",
    });

    const fromArray = parseGeoPromptImportText(
      JSON.stringify([
        {
          prompt: "Single prompt",
          stage: "consideration",
          engine: "copilot",
          citedBrand: false,
          provenance: "competitor",
          sentiment: "unfavorable",
        },
      ]),
      "json",
    );
    expect(fromArray.runs).toHaveLength(1);
    expect(fromArray.runs[0].competitorCitations).toBe(0);
    expect(fromArray.runs[0].responseExcerpt).toBeUndefined();
    expect(fromArray.enginesCovered).toEqual(["copilot"]);

    const graph = buildUnifiedCheckpointGraph({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
      geoPromptRuns: fromObject.runs,
    });
    expect(graph.rows.find((row) => row.checkpoint_id === "geo-prompt-01")?.status).toBe("pass");
    expect(graph.rows.find((row) => row.checkpoint_id === "geo-prompt-02")?.status).toBe("fail");
    expect(graph.rows.find((row) => row.checkpoint_id === "geo-prompt-02")?.measured_value).toContain(
      "1/25 unique prompts supplied",
    );
  });

  it("counts whitespace-only prompt variants once in the importer, benchmark, and graph", () => {
    const csv = [
      "prompt,stage,engine,citedBrand,provenance,sentiment",
      "best   clinic in austin,decision,chatgpt,true,owned,favorable",
      '"best clinic in austin",decision,perplexity,true,owned,favorable',
    ].join("\n");
    const parsed = parseGeoPromptImportText(csv);
    expect(parsed.runs.map((run) => run.prompt)).toEqual([
      "best clinic in austin",
      "best clinic in austin",
    ]);
    expect(parsed.uniquePromptCount).toBe(1);

    const directRuns: GeoPromptRunInput[] = [
      {
        prompt: "best  clinic in austin",
        stage: "decision",
        engine: "chatgpt",
        citedBrand: true,
        competitorCitations: 0,
        provenance: "owned",
        sentiment: "favorable",
      },
      {
        prompt: " best clinic in austin ",
        stage: "decision",
        engine: "perplexity",
        citedBrand: true,
        competitorCitations: 0,
        provenance: "owned",
        sentiment: "favorable",
      },
    ];
    expect(evaluateGeoPromptBenchmark(directRuns).uniquePromptsCount).toBe(1);

    const schemaRuns = geoPromptRunsSchema.parse([
      { ...directRuns[0], prompt: "  best   clinic\n in austin  " },
    ]);
    expect(schemaRuns[0].prompt).toBe("best clinic in austin");

    const graph = buildUnifiedCheckpointGraph({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
      geoPromptRuns: directRuns,
    });
    const firstRow = graph.rows.find((row) => row.checkpoint_id === "geo-prompt-01");
    const secondRow = graph.rows.find((row) => row.checkpoint_id === "geo-prompt-02");
    expect(firstRow?.measured_value).toContain("2/5 engines measured");
    expect(secondRow?.measured_value).toContain("1/25 unique prompts supplied");
  });

  it("rejects missing headers, bad values, bad JSON, and malformed CSV with row-specific issues", () => {
    expect(captureImportError(() => parseGeoPromptImportText("")).issues[0]).toBe(
      "Import is empty.",
    );

    const missingHeaders = captureImportError(() =>
      parseGeoPromptImportText("prompt,stage,engine\nhello,decision,chatgpt\n"),
    );
    expect(missingHeaders.issues.join("\n")).toContain('missing required column "citedBrand"');
    expect(missingHeaders.issues.join("\n")).toContain('missing required column "provenance"');
    expect(missingHeaders.issues.join("\n")).toContain('missing required column "sentiment"');

    const badJson = captureImportError(() =>
      parseGeoPromptImportText('{"foo": []}', "json"),
    );
    expect(badJson.issues[0]).toContain('"runs" array');

    const badValues = captureImportError(() =>
      parseGeoPromptImportText(
        JSON.stringify([
          {
            prompt: "",
            stage: "research",
            engine: "bing",
            citedBrand: "maybe",
            competitorCitations: -1,
            provenance: "paid",
            sentiment: "angry",
            responseExcerpt: 123,
          },
        ]),
        "json",
      ),
    );
    const badValueText = badValues.issues.join("\n");
    expect(badValueText).toContain("item 1: prompt is required.");
    expect(badValueText).toContain("item 1: stage must be one of awareness, consideration, decision");
    expect(badValueText).toContain("item 1: engine must be one of chatgpt");
    expect(badValueText).toContain("item 1: citedBrand must be true/false");
    expect(badValueText).toContain("item 1: competitorCitations must be a whole number");
    expect(badValueText).toContain("item 1: provenance must be one of owned");
    expect(badValueText).toContain("item 1: sentiment must be one of favorable");
    expect(badValueText).toContain("item 1: responseExcerpt must be text.");

    const unterminated = captureImportError(() =>
      parseGeoPromptImportText(
        'prompt,stage,engine,citedBrand,provenance,sentiment\n"unclosed,decision,chatgpt,true,owned,favorable\n',
      ),
    );
    expect(unterminated.issues[0]).toContain("is not closed");

    const trailingQuoteGarbage = captureImportError(() =>
      parseGeoPromptImportText(
        'prompt,stage,engine,citedBrand,provenance,sentiment\n"hello"x,decision,chatgpt,true,owned,favorable\n',
      ),
    );
    expect(trailingQuoteGarbage.issues[0]).toContain(
      "unexpected characters after the closing quote",
    );

    const extraColumns = captureImportError(() =>
      parseGeoPromptImportText(
        "prompt,stage,engine,citedBrand,provenance,sentiment\nhello,decision,chatgpt,true,owned,favorable,unexpected\n",
      ),
    );
    expect(extraColumns.issues.join("\n")).toContain("row 2: has 7 columns; expected 6");

    const badRow = captureImportError(() =>
      parseGeoPromptImportText(
        "prompt,stage,engine,citedBrand,provenance,sentiment\nhello,decision,chatgpt,maybe,owned,favorable\n",
      ),
    );
    expect(badRow.issues.join("\n")).toContain("row 2: citedBrand must be true/false");

    const longPrompt = captureImportError(() =>
      parseGeoPromptImportText(
        JSON.stringify([
          {
            prompt: "x".repeat(501),
            stage: "decision",
            engine: "chatgpt",
            citedBrand: true,
            provenance: "owned",
            sentiment: "favorable",
          },
        ]),
      ),
    );
    expect(longPrompt.issues.join("\n")).toContain("prompt must be at most 500 characters");

    const longExcerpt = captureImportError(() =>
      parseGeoPromptImportText(
        JSON.stringify([
          {
            prompt: "valid prompt",
            stage: "decision",
            engine: "chatgpt",
            citedBrand: true,
            provenance: "owned",
            sentiment: "favorable",
            responseExcerpt: "x".repeat(2001),
          },
        ]),
      ),
    );
    expect(longExcerpt.issues.join("\n")).toContain("responseExcerpt must be at most 2000 characters");

    const tooManyCitations = captureImportError(() =>
      parseGeoPromptImportText(
        JSON.stringify({
          runs: [
            {
              prompt: "valid prompt",
              stage: "decision",
              engine: "chatgpt",
              citedBrand: true,
              competitorCitations: 101,
              provenance: "owned",
              sentiment: "favorable",
            },
          ],
        }),
      ),
    );
    expect(tooManyCitations.issues.join("\n")).toContain("competitorCitations must be a whole number");

    const emptyRuns = captureImportError(() => parseGeoPromptImportText('{"runs":[]}'));
    expect(emptyRuns.issues[0]).toBe("Import contains no prompt runs.");

    const badItem = captureImportError(() => parseGeoPromptImportText("[1]"));
    expect(badItem.issues[0]).toBe("item 1: must be an object.");

    const explicitWrongFormat = captureImportError(() =>
      parseGeoPromptImportText(
        "prompt,stage,engine,citedBrand,provenance,sentiment\nhello,decision,chatgpt,true,owned,favorable\n",
        "json",
      ),
    );
    expect(explicitWrongFormat.issues[0]).toContain("Invalid JSON");
  });

  it("caps imports at 500 runs and rejects duplicate CSV headers", () => {
    const header = "prompt,stage,engine,citedBrand,provenance,sentiment";
    const rows = Array.from(
      { length: GEO_PROMPT_IMPORT_MAX_RUNS + 1 },
      (_, index) => `prompt ${index},decision,chatgpt,true,owned,favorable`,
    );
    const tooMany = captureImportError(() =>
      parseGeoPromptImportText([header, ...rows].join("\n")),
    );
    expect(tooMany.issues.join("\n")).toContain(
      `maximum is ${GEO_PROMPT_IMPORT_MAX_RUNS}`,
    );

    const duplicateHeader = captureImportError(() =>
      parseGeoPromptImportText(
        "prompt,prompt,stage,engine,citedBrand,provenance,sentiment\nhello,world,decision,chatgpt,true,owned,favorable\n",
      ),
    );
    expect(duplicateHeader.issues.join("\n")).toContain("header: duplicate column for prompt.");
  });
});
