import { useState } from "react";
import { Check, Copy, Cpu, Download, Printer } from "lucide-react";
import {
  ENTERPRISE_PARITY_CHECK_COUNT,
  MODEL_REGISTRY,
  UNIFIED_CHECKPOINT_COUNT,
  enrichSiteForAgents,
  generatePerSiteSql,
  renderClientReportHtml,
  type AgentEnrichmentPackage,
  type EnterpriseParityCheck,
} from "../../../api/lib/enterprise";

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

const DEFAULT_SAMPLE_URL = "https://austinlongevity.example.com/";
const DEFAULT_SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Austin Longevity & Peptide Clinic</title>
  <meta name="description" content="Physician-led peptide therapy and hormone optimization in Austin, TX starting at $275/mo.">
</head>
<body>
  <div id="root">
    <main>
      <h1>Austin Longevity & Peptide Clinic</h1>
      <p>Austin Longevity & Peptide Clinic delivers physician-supervised regenerative medicine, peptide protocols, and hormone optimization in Austin, TX starting at $275/mo.</p>
      <h2>What is peptide therapy and how does it work?</h2>
      <p>Peptide therapy at Austin Longevity & Peptide Clinic uses bio-identical signaling amino-acid chains prescribed after comprehensive blood biomarker panels in Austin, TX, with transparent monthly memberships starting at $275/mo and zero hidden clinic fees.</p>
      <form action="/book" method="post">
        <label>Email <input type="email" name="email" /></label>
        <button type="submit">Book Consultation</button>
      </form>
    </main>
  </div>
</body>
</html>`;

type ArtifactKey = keyof AgentEnrichmentPackage["artifacts"];

const ARTIFACT_TABS: Array<{ key: ArtifactKey; label: string; targetPath: string }> = [
  { key: "cleanContentMd", label: "Clean Agent Markdown", targetPath: "clean-content.md" },
  { key: "agentRunbookMd", label: "200-Checkpoint Runbook", targetPath: "agent-runbook.md" },
  { key: "agentCheckpointsCsv", label: "16-Column Agent CSV", targetPath: "agent-checkpoints.csv" },
  { key: "checkpointGraphJson", label: "Unified DAG JSON", targetPath: "checkpoint-graph.json" },
  { key: "requiredFindingsJson", label: "Required Findings JSON", targetPath: "required-findings.json" },
  { key: "requiredFindingsMd", label: "Required Findings Table", targetPath: "required-findings.md" },
  { key: "jsonLdGraph", label: "OWL @graph JSON-LD", targetPath: "schema/entity-graph.jsonld" },
  { key: "llmsChunksJsonl", label: "llms-chunks.jsonl (Local LLM)", targetPath: "public/llms-chunks.jsonl" },
  { key: "agentCardJson", label: "A2A agent.json", targetPath: "public/.well-known/agent.json" },
  { key: "llmsTxt", label: "llms.txt", targetPath: "public/llms.txt" },
  { key: "cleanMarkdown", label: "Negotiated Markdown", targetPath: "Accept: text/markdown" },
  { key: "robotsTxt", label: "Zero-Penalty robots.txt", targetPath: "public/robots.txt" },
  { key: "edgeMiddlewareTs", label: "Edge Fast-Path Middleware", targetPath: "api/middleware/agent-fast-path.ts" },
  { key: "bigquerySqlPack", label: "BigQuery GSC+CrUX+GA4 SQL", targetPath: "warehouse/bigquery-seo.sql" },
  { key: "webmcpToolsJs", label: "CSP-Safe WebMCP Tools", targetPath: "public/webmcp-tools.js" },
];

const CHECK_BADGE: Record<EnterpriseParityCheck["status"], string> = {
  pass: "text-[#22C55E] border-[#22C55E]/40 bg-[#22C55E]/10",
  warn: "text-[#C8A45C] border-[#C8A45C]/40 bg-[#C8A45C]/10",
  fail: "text-[#EF4444] border-[#EF4444]/40 bg-[#EF4444]/10",
  not_applicable: "text-[#8A8A8A] border-[#2A2A2A] bg-[#0A0A0A]",
};

export default function AgentEnrichmentTab() {
  const [targetUrl, setTargetUrl] = useState<string>(DEFAULT_SAMPLE_URL);
  const [rawHtml, setRawHtml] = useState<string>(DEFAULT_SAMPLE_HTML);
  const [contextWindow, setContextWindow] = useState<4096 | 8192 | 32768>(8192);
  const [pkg, setPkg] = useState<AgentEnrichmentPackage>(() =>
    enrichSiteForAgents({
      url: DEFAULT_SAMPLE_URL,
      html: DEFAULT_SAMPLE_HTML,
      targetLocalContextTokens: 8192,
    }),
  );
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactKey>("jsonLdGraph");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "pass" | "warn" | "fail" | "not_applicable">("all");

  const handleRunEnrichment = () => {
    const next = enrichSiteForAgents({
      url: targetUrl.trim() || DEFAULT_SAMPLE_URL,
      html: rawHtml,
      targetLocalContextTokens: contextWindow,
    });
    setPkg(next);
  };

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const activeArtifactMeta =
    ARTIFACT_TABS.find((a) => a.key === selectedArtifact) ?? ARTIFACT_TABS[0];
  const activeArtifactCode = pkg.artifacts[activeArtifactMeta.key];
  const upliftDelta = pkg.parityAfterPreview.overallScore - pkg.parityBefore.overallScore;

  return (
    <div className="space-y-6 mb-10">
      <div className="bg-[#141414] border border-[#2A2A2A] p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-white text-[20px] font-bold">
              BigQuery, Semrush, Ahrefs, Vercel/Cloud &amp; LLM Parity ({ENTERPRISE_PARITY_CHECK_COUNT} Checks · {UNIFIED_CHECKPOINT_COUNT} Unified Checkpoints)
            </h3>
            <p className="text-[#8A8A8A] text-[13px] mt-1">
              Unifies {UNIFIED_CHECKPOINT_COUNT} deterministic checkpoints (74 classic + 33 Titan + {ENTERPRISE_PARITY_CHECK_COUNT} enterprise parity + 12 mobile + 28 AI/global benchmark) into a cycle-free {pkg.unifiedGraphBefore.graph.nodeCount}-node DAG with live global benchmarks, interactive HTML/PDF/SQL export, and pinned shadow ML.
            </p>
          </div>
          <div className="flex items-center gap-4 font-mono">
            <div className="bg-[#0A0A0A] border border-[#2A2A2A] px-3 py-2 text-right">
              <div className="text-[10px] uppercase text-[#8A8A8A]">Raw Input Parity</div>
              <div className="text-white text-[18px] font-bold">
                {pkg.parityBefore.overallScore}/100 ({pkg.parityBefore.grade})
              </div>
            </div>
            <div className="bg-[#0A0A0A] border border-[#234524] px-3 py-2 text-right">
              <div className="text-[10px] uppercase text-green-300">Enriched Preview</div>
              <div className="text-[#22C55E] text-[18px] font-bold">
                {pkg.parityAfterPreview.overallScore}/100 ({pkg.parityAfterPreview.grade})
                {upliftDelta > 0 ? ` (+${upliftDelta})` : ""}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-3">
            <label
              htmlFor="enrich-url-input"
              className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
            >
              Target Canonical URL
            </label>
            <input
              id="enrich-url-input"
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="enrich-context-select"
              className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
            >
              Local LLM Target Window
            </label>
            <select
              id="enrich-context-select"
              value={contextWindow}
              onChange={(e) => setContextWindow(Number(e.target.value) as 4096 | 8192 | 32768)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[13px]"
            >
              <option value={4096}>4,096 tokens (7B Edge)</option>
              <option value={8192}>8,192 tokens (Local RAG)</option>
              <option value={32768}>32,768 tokens (Workstation)</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="enrich-html-textarea"
            className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
          >
            Source HTML to Audit &amp; Enrich
          </label>
          <textarea
            id="enrich-html-textarea"
            rows={5}
            value={rawHtml}
            onChange={(e) => setRawHtml(e.target.value)}
            className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-[#E5E5E5] p-3 font-mono text-[12px]"
          />
        </div>

        <button
          type="button"
          onClick={handleRunEnrichment}
          className="bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] px-5 py-2.5 hover:bg-[#D4BC7E] transition-colors flex items-center gap-2"
        >
          <Cpu size={15} /> Run {UNIFIED_CHECKPOINT_COUNT}-Checkpoint Unified Graph &amp; Deterministic ML Enrichment
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Object.values(pkg.parityBefore.pillars).map((pillar) => {
          const afterPillar = pkg.parityAfterPreview.pillars[pillar.id];
          return (
            <div key={pillar.id} className="bg-[#141414] border border-[#2A2A2A] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#C8A45C]">
                {pillar.id}
              </div>
              <div className="text-white text-[13px] font-semibold mt-1">{pillar.name}</div>
              <div className="font-mono text-[12px] text-[#D1D5DB] mt-2">
                Before: <span className="text-white font-bold">{pillar.score}/100</span> → After:{" "}
                <span className="text-[#22C55E] font-bold">{afterPillar.score}/100</span>
              </div>
              <div className="font-mono text-[10px] text-[#8A8A8A] mt-1">
                {pillar.passedChecks} pass · {pillar.warnChecks} warn · {pillar.failedChecks} fail (
                {pillar.applicableChecks} active)
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-2">
          <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
            Deterministic ML Shadow Telemetry
          </h4>
          <div className="font-mono text-[12px] text-[#D1D5DB] space-y-1">
            <div>
              <strong className="text-white">Mode:</strong> {pkg.archetype.mode} (100% rule-decided;
              $0.00 LLM cost)
            </div>
            <div>
              <strong className="text-white">Models:</strong> {MODEL_REGISTRY.archetypeHead.id} (sha256{" "}
              {MODEL_REGISTRY.archetypeHead.artifactSha256.slice(0, 12)}) &amp;{" "}
              {MODEL_REGISTRY.upliftHead.id}
            </div>
            <div>
              <strong className="text-white">Active Rule Archetype:</strong>{" "}
              {pkg.archetype.activeArchetype} ({pkg.archetype.ruleReasonCode})
            </div>
            {pkg.archetype.shadow && (
              <div>
                <strong className="text-white">Shadow Model Prediction:</strong>{" "}
                {pkg.archetype.shadow.predictedArchetype} (p=
                {Math.round(pkg.archetype.shadow.topProbability * 100)}%, margin=
                {Math.round(pkg.archetype.shadow.margin * 100)}%, agrees=
                {String(pkg.archetype.shadow.agreesWithRule)})
              </div>
            )}
            <div>
              <strong className="text-white">Hard Gates &amp; Cache:</strong>{" "}
              {pkg.archetype.hardGatePassed ? "PASS" : "BLOCKED"} · cacheHit=
              {String(pkg.archetype.cacheHit)} · latency={pkg.archetype.latencyUs}µs
            </div>
          </div>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-2">
          <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
            Zero-Hallucination Required Fact Slots ({pkg.missingRequiredFactSlots.length})
          </h4>
          {pkg.missingRequiredFactSlots.length === 0 ? (
            <p className="text-[#8A8A8A] text-[12px]">
              All Google Rich-Result required entity properties were found directly in the DOM.
            </p>
          ) : (
            <ul className="space-y-1.5 text-[12px]">
              {pkg.missingRequiredFactSlots.map((slot) => (
                <li
                  key={`${slot.schemaType}.${slot.property}`}
                  className="bg-[#0A0A0A] border border-[#2A2A2A] p-2.5"
                >
                  <span className="font-mono text-[#C8A45C]">
                    {slot.schemaType}.{slot.property}
                  </span>{" "}
                  — <span className="text-[#D1D5DB]">{slot.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
            Unified {pkg.unifiedGraphBefore.totalCheckpoints}-Checkpoint Graph ({pkg.unifiedGraphBefore.graph.nodeCount} Nodes · Cycle-Free DAG) — 4 Engines &amp; 6 Industry Benchmarks
          </h4>
          <span className="font-mono text-[11px] text-[#22C55E]">
            Preview Unified Score: {pkg.unifiedGraphAfterPreview.overallScore}/100 ({pkg.unifiedGraphAfterPreview.grade}) · Clean MD Savings: {pkg.cleanMarkdownExtracted.metrics.tokenSavingsPct}%
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(["seo", "aeo", "geo", "aio"] as const).map((eng) => {
            const cur = pkg.unifiedGraphBefore.engineBenchmarks[eng];
            const aft = pkg.unifiedGraphAfterPreview.engineBenchmarks[eng];
            return (
              <div key={eng} className="bg-[#0A0A0A] border border-[#2A2A2A] p-3 font-mono">
                <div className="text-[11px] uppercase text-[#C8A45C] font-bold">{cur.name} Engine</div>
                <div className="text-white text-[18px] font-bold mt-1">
                  {cur.score} ({cur.grade}) → <span className="text-[#22C55E]">{aft.score} ({aft.grade})</span>
                </div>
                <div className="text-[10px] text-[#8A8A8A]">
                  {cur.totalCheckpoints} checkpoints · target {cur.benchmarkTarget}
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
          {Object.values(pkg.unifiedGraphBefore.industryBenchmarks).map((bm) => {
            const bmAfter = pkg.unifiedGraphAfterPreview.industryBenchmarks[bm.benchmark];
            return (
              <div key={bm.benchmark} className="bg-[#0A0A0A] border border-[#222222] p-2.5 font-mono">
                <div className="text-[10px] uppercase text-[#8A8A8A]">{bm.benchmark}</div>
                <div className="text-white text-[14px] font-bold mt-0.5">
                  {bm.score} → <span className="text-[#22C55E]">{bmAfter.score}</span>
                </div>
                <div className="text-[10px] text-[#6B7280]">{bm.totalCheckpoints} checks</div>
              </div>
            );
          })}
        </div>
        <div className="border-t border-[#2A2A2A] pt-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C8A45C]">
              Global AI-Ready Benchmarks (Cleveland Clinic + Top 3) · Mobile Score {pkg.unifiedGraphBefore.mobileReport.score}/100
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => triggerDownload("client-report.html", renderClientReportHtml(pkg), "text/html;charset=utf-8")}
                className="px-2.5 py-1 bg-[#0A0A0A] border border-[#2A2A2A] text-[#C8A45C] font-mono text-[11px] flex items-center gap-1 hover:border-[#C8A45C]"
              >
                <Download size={12} /> HTML Report
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-2.5 py-1 bg-[#0A0A0A] border border-[#2A2A2A] text-[#C8A45C] font-mono text-[11px] flex items-center gap-1 hover:border-[#C8A45C]"
              >
                <Printer size={12} /> Print / PDF
              </button>
              <button
                type="button"
                onClick={() => triggerDownload("site-audit-results.sql", generatePerSiteSql(pkg), "application/sql;charset=utf-8")}
                className="px-2.5 py-1 bg-[#0A0A0A] border border-[#2A2A2A] text-[#C8A45C] font-mono text-[11px] flex items-center gap-1 hover:border-[#C8A45C]"
              >
                <Download size={12} /> Per-Site SQL
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {pkg.unifiedGraphBefore.benchmarkDeltas.map((b) => (
              <div key={b.id} className="bg-[#0A0A0A] border border-[#222222] p-2.5 font-mono">
                <div className="text-[11px] text-white font-semibold">{b.name}</div>
                <div className="text-[10px] text-[#8A8A8A]">
                  Ref {b.benchmarkScore}/100 · Site {b.clientScore}/100
                </div>
                <div className={`text-[12px] font-bold mt-0.5 ${b.scoreDelta >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"}`}>
                  Delta {b.scoreDelta > 0 ? `+${b.scoreDelta}` : b.scoreDelta}
                </div>
                <div className="text-[9px] text-[#8A8A8A] mt-1">
                  SEO {b.seoDelta > 0 ? `+${b.seoDelta}` : b.seoDelta} · AEO {b.aeoDelta > 0 ? `+${b.aeoDelta}` : b.aeoDelta} · GEO {b.geoDelta > 0 ? `+${b.geoDelta}` : b.geoDelta} · AIO {b.aioDelta > 0 ? `+${b.aioDelta}` : b.aioDelta}
                </div>
                <details className="text-[9px] text-[#8A8A8A] mt-1">
                  <summary className="cursor-pointer text-[#C8A45C]">7-layer deltas</summary>
                  <ul className="mt-1 space-y-0.5">
                    {b.layerDeltas.map((ld) => (
                      <li key={ld.layerId}>
                        L{ld.layerId}: site {ld.clientScore ?? "not measured"} · benchmark {ld.benchmarkScore ?? "not measured"} · delta {ld.delta ?? "not measured"}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
            Drop-In Agent Backend Enrichment Bundle ({ARTIFACT_TABS.length} Interactive Views · 18 Files)
          </h4>
          <button
            type="button"
            onClick={() => handleCopy(activeArtifactMeta.key, activeArtifactCode)}
            className="px-3 py-1.5 bg-[#0A0A0A] border border-[#2A2A2A] text-[#C8A45C] font-mono text-[11px] flex items-center gap-1.5 hover:border-[#C8A45C]"
          >
            {copiedKey === activeArtifactMeta.key ? (
              <>
                <Check size={13} /> Copied
              </>
            ) : (
              <>
                <Copy size={13} /> Copy {activeArtifactMeta.targetPath}
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ARTIFACT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedArtifact(tab.key)}
              className={`px-3 py-1.5 font-mono text-[11px] border transition-colors ${
                selectedArtifact === tab.key
                  ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                  : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <pre className="bg-[#0A0A0A] border border-[#222222] p-4 font-mono text-[12px] text-[#E5E5E5] overflow-x-auto max-h-[380px] leading-relaxed">
          <code>{activeArtifactCode}</code>
        </pre>
      </div>

      <div
        role="region"
        aria-label={`Enterprise Parity ${ENTERPRISE_PARITY_CHECK_COUNT} Checks`}
        className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "pass", "warn", "fail", "not_applicable"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 font-mono text-[11px] uppercase border transition-colors ${
                statusFilter === st
                  ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                  : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A] hover:text-white"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
          All {ENTERPRISE_PARITY_CHECK_COUNT} Enterprise Parity Checks (Raw Input Diagnostic)
        </h4>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {pkg.parityBefore.checks
            .filter((chk) => statusFilter === "all" || chk.status === statusFilter)
            .map((chk) => (
            <li key={chk.id} className="bg-[#0A0A0A] border border-[#2A2A2A] p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-white text-[12px] font-semibold">{chk.title}</span>
                <span
                  className={`font-mono text-[10px] uppercase px-2 py-0.5 border shrink-0 ${CHECK_BADGE[chk.status]}`}
                >
                  {chk.status}
                </span>
              </div>
              <div className="font-mono text-[10px] text-[#8A8A8A]">
                {chk.benchmarkSource.toUpperCase()} · {chk.pillar} · weight {chk.weight}
              </div>
              <p className="text-[#B0B0B0] text-[11px]">{chk.summary}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
