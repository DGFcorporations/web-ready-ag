import { describe, expect, it } from "vitest";
import { auditHtmlOffline } from "../seo-audit";
import { auditHtmlAgainstTitanStandard } from "../titan-engine";
import {
  AGENT_CHECKPOINT_COLUMNS,
  UNIFIED_CHECKPOINT_COUNT,
  buildUnifiedCheckpointGraph,
  serializeCheckpointsCsv,
  serializeCheckpointsMarkdown,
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
    <h2>Clinical Protocols</h2>
    <table><thead><tr><th>Protocol</th><th>Rate</th></tr></thead><tbody><tr><td>Longevity Panel</td><td>$295</td></tr></tbody></table>
  </main>
</body>
</html>`;

describe("Unified 200-Checkpoint & DAG System (unified-checkpoint-graph)", () => {
  it("unifies 74 classic + 33 Titan + 53 Enterprise Parity + 12 Mobile + 28 AI/Benchmark = 200 unique checkpoints into a cycle-free 217-node DAG", () => {
    const classicReport = auditHtmlOffline({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
    });
    const titan = auditHtmlAgainstTitanStandard({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
    });

    const graphReport = buildUnifiedCheckpointGraph({
      url: "https://apex.example.com/",
      html: SAMPLE_HTML,
      classicReport,
      titanLayers: titan.layers,
      robotsTxt: "User-agent: *\nAllow: /\n",
      hasLlmsTxt: true,
    });

    expect(UNIFIED_CHECKPOINT_COUNT).toBe(200);
    expect(graphReport.totalCheckpoints).toBe(200);
    expect(graphReport.rows).toHaveLength(200);
    expect(new Set(graphReport.rows.map((r) => r.checkpoint_id)).size).toBe(200);
    expect(graphReport.cycleFree).toBe(true);
    expect(graphReport.graph.nodeCount).toBe(217); // 200 checkpoints + 7 layers + 4 engines + 6 benchmarks
    expect(graphReport.columns).toHaveLength(16);
    expect(graphReport.columns).toEqual(AGENT_CHECKPOINT_COLUMNS);
    expect(graphReport.mobileReport.checks).toHaveLength(12);
    expect(graphReport.benchmarkDeltas).toHaveLength(4);

    // Every step_order must respect prerequisite topological ordering
    const orderById = new Map(graphReport.rows.map((r) => [r.checkpoint_id, r.step_order]));
    for (const row of graphReport.rows) {
      for (const dep of row.depends_on) {
        expect(orderById.get(dep)!).toBeLessThan(row.step_order);
      }
    }

    // All 4 engines (SEO, AEO, GEO, AIO), 7 layers, and 6 industry benchmarks present
    expect(Object.keys(graphReport.engineBenchmarks).sort()).toEqual(["aeo", "aio", "geo", "seo"]);
    expect(graphReport.layerBenchmarks).toHaveLength(7);
    expect(Object.keys(graphReport.industryBenchmarks).sort()).toEqual([
      "Ahrefs",
      "BigQuery",
      "OpenSEO",
      "Semrush",
      "Vercel/Cloud",
      "WebReady-AG",
    ]);
  });

  it("is byte-for-byte deterministic and serializes exact 16-column CSV and Agent Markdown Runbook", () => {
    const r1 = buildUnifiedCheckpointGraph({ url: "https://apex.example.com/", html: SAMPLE_HTML });
    const r2 = buildUnifiedCheckpointGraph({ url: "https://apex.example.com/", html: SAMPLE_HTML });

    expect(r1.graphFingerprintSha256).toBe(r2.graphFingerprintSha256);

    const csv = serializeCheckpointsCsv(r1);
    const csvLines = csv.trim().split("\n");
    expect(csvLines).toHaveLength(201); // 1 header + 200 checkpoint rows
    expect(csvLines[0]).toBe(AGENT_CHECKPOINT_COLUMNS.join(","));

    const md = serializeCheckpointsMarkdown(r1);
    expect(md).toContain("Unified 200-Checkpoint Agent Execution Runbook");
    expect(md).toContain("4-Engine Benchmark Alignment (SEO / AEO / GEO / AIO)");
    expect(md).toContain("step_order | checkpoint_id | suite");
    expect(md).toContain("vercel-edge-cache-status");
    expect(md).toContain("agent-clean-markdown-extractability");
  });
});
