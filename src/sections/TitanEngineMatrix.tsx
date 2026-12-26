import { useState } from "react";
import {
  Search,
  Code2,
  Layers,
  ShieldCheck,
  Activity,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  WEB_AG_LAYERS,
  TARGET_ENGINES,
  auditHtmlAgainstTitanStandard,
  buildCanonicalRobotsTxt,
  type TitanAuditResult,
} from "../../api/lib/titan-engine";
import {
  generateTitanLayerArtifacts,
  type TitanArtifactBundle,
} from "../../api/lib/artifact-generator";
import AuditorTab from "./titan/AuditorTab";
import EnterpriseAuditTab from "./titan/EnterpriseAuditTab";
import ClassicAuditTab from "./titan/ClassicAuditTab";
import GeneratorTab from "./titan/GeneratorTab";
import PipelineTab from "./titan/PipelineTab";
import SiteCrawlTab from "./titan/SiteCrawlTab";
import AgentEnrichmentTab from "./titan/AgentEnrichmentTab";
import {
  createDefaultAudit,
  createDefaultBundle,
  DEFAULT_GENERATOR_INPUT,
  getScoreBadgeColor,
  WALLED_GARDEN_PRESET_HTML,
  WALLED_GARDEN_PRESET_ROBOTS,
  type AuditMode,
  type ProbeTelemetry,
  type WorkbenchTab,
} from "./titan/presets";

export interface TitanEngineMatrixProps {
  compact?: boolean;
}

export default function TitanEngineMatrix({ compact = false }: TitanEngineMatrixProps) {
  const [initialBundle] = useState<TitanArtifactBundle>(() => createDefaultBundle());
  const [auditResult, setAuditResult] = useState<TitanAuditResult>(() =>
    createDefaultAudit(initialBundle),
  );
  const [artifactBundle, setArtifactBundle] = useState<TitanArtifactBundle>(initialBundle);

  const [activeTab, setActiveTab] = useState<WorkbenchTab>("pipeline");
  const [selectedLayerNumber, setSelectedLayerNumber] = useState<number>(1);
  const [selectedArtifactLayer, setSelectedArtifactLayer] = useState<number>(1);
  const [copiedLayer, setCopiedLayer] = useState<number | null>(null);

  const [auditMode, setAuditMode] = useState<AuditMode>("live");
  const [liveUrlInput, setLiveUrlInput] = useState<string>(
    "https://en.wikipedia.org/wiki/Search_engine_optimization",
  );
  const [rawUrlInput, setRawUrlInput] = useState<string>("https://web-ready.ag/");
  const [rawHtmlInput, setRawHtmlInput] = useState<string>(() => initialBundle.fullHtmlPreview);
  const [rawRobotsInput, setRawRobotsInput] = useState<string>(() =>
    buildCanonicalRobotsTxt("https://web-ready.ag"),
  );
  const [rawHasLlmsTxt, setRawHasLlmsTxt] = useState<boolean>(true);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeTelemetry, setProbeTelemetry] = useState<ProbeTelemetry | null>(null);

  const [domainInput, setDomainInput] = useState<string>(DEFAULT_GENERATOR_INPUT.domain);
  const [brandInput, setBrandInput] = useState<string>(DEFAULT_GENERATOR_INPUT.brandName);
  const [nicheInput, setNicheInput] = useState<string>(DEFAULT_GENERATOR_INPUT.niche);
  const [cityInput, setCityInput] = useState<string>(DEFAULT_GENERATOR_INPUT.city);
  const [stateInput, setStateInput] = useState<string>(DEFAULT_GENERATOR_INPUT.state);
  const [servicesInput, setServicesInput] = useState<string>(DEFAULT_GENERATOR_INPUT.servicesText);
  const [priceInput, setPriceInput] = useState<string>(DEFAULT_GENERATOR_INPUT.startingPrice);

  const liveProbeMutation = trpc.titan.auditLiveUrl.useMutation();

  const handleRunLiveProbe = async () => {
    setProbeError(null);
    try {
      const outcome = await liveProbeMutation.mutateAsync({ url: liveUrlInput });
      setProbeTelemetry({
        httpStatus: outcome.probe.httpStatus,
        ttfbMs: outcome.probe.ttfbMs,
        wafBlocked: outcome.probe.wafBlocked,
        hasRobotsTxt: outcome.probe.hasRobotsTxt,
        hasLlmsTxt: outcome.probe.hasLlmsTxt,
      });
      setAuditResult(outcome.audit);
      setSelectedLayerNumber(outcome.audit.nextSingleLayerToExecute.layerNumber);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Live URL probe failed.";
      setProbeError(message);
    }
  };

  const handleRunRawAudit = () => {
    setProbeError(null);
    setProbeTelemetry(null);
    const result = auditHtmlAgainstTitanStandard({
      url: rawUrlInput || "https://example.com/",
      html: rawHtmlInput,
      robotsTxt: rawRobotsInput,
      hasLlmsTxt: rawHasLlmsTxt,
      hasLlmsFullTxt: rawHasLlmsTxt,
      ttfbMs: 85,
    });
    setAuditResult(result);
    setSelectedLayerNumber(result.nextSingleLayerToExecute.layerNumber);
  };

  const handleLoadWalledGardenPreset = () => {
    setRawUrlInput("https://walled-garden-incumbent.example.com/");
    setRawHtmlInput(WALLED_GARDEN_PRESET_HTML);
    setRawRobotsInput(WALLED_GARDEN_PRESET_ROBOTS);
    setRawHasLlmsTxt(false);
  };

  const handleLoadTitanPreset = () => {
    setRawUrlInput(artifactBundle.normalizedDomain);
    setRawHtmlInput(artifactBundle.fullHtmlPreview);
    setRawRobotsInput(artifactBundle.robotsTxt);
    setRawHasLlmsTxt(true);
  };

  const buildCurrentBundle = (): TitanArtifactBundle => {
    const services = servicesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return generateTitanLayerArtifacts({
      domain: domainInput,
      brandName: brandInput,
      niche: nicheInput,
      city: cityInput,
      state: stateInput,
      services,
      startingPrice: priceInput,
    });
  };

  const handleGenerateArtifacts = () => {
    setArtifactBundle(buildCurrentBundle());
  };

  const handleAuditGeneratedBundle = () => {
    const freshBundle = buildCurrentBundle();
    setArtifactBundle(freshBundle);
    const previewAudit = auditHtmlAgainstTitanStandard({
      url: freshBundle.normalizedDomain,
      html: freshBundle.fullHtmlPreview,
      robotsTxt: freshBundle.robotsTxt,
      hasLlmsTxt: true,
      hasLlmsFullTxt: true,
      ttfbMs: 42,
    });
    setAuditResult(previewAudit);
    setSelectedLayerNumber(previewAudit.nextSingleLayerToExecute.layerNumber);
    setActiveTab("pipeline");
  };

  const handleCopyArtifact = async (layerNum: number, code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      // Clipboard API may be unavailable in headless/test environments
    }
    setCopiedLayer(layerNum);
    setTimeout(() => setCopiedLayer(null), 2000);
  };

  const activeLayerSpec =
    WEB_AG_LAYERS.find((l) => l.layerNumber === selectedLayerNumber) || WEB_AG_LAYERS[0];
  const activeLayerAudit =
    auditResult.layers.find((l) => l.layerNumber === selectedLayerNumber) || auditResult.layers[0];
  const currentArtifact =
    artifactBundle.layerArtifacts.find((a) => a.layerNumber === selectedArtifactLayer) ||
    artifactBundle.layerArtifacts[0];

  const firstFailingLayerNum =
    auditResult.layers.find((l) => !l.passed)?.layerNumber ?? null;

  return (
    <section
      id="titan-workbench"
      aria-label="WebReady-AG 7-Layer Multi-Engine Dominance Workbench"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto none auto 920px",
      }}
      className={`bg-[#0A0A0A] border-t border-[#1A1A1A] ${
        compact ? "py-10 px-4 lg:px-6" : "py-24 px-6 lg:px-10"
      }`}
    >
      <div className="max-w-[1280px] mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10">
          <div>
            <span className="font-mono text-[12px] text-[#C8A45C] uppercase tracking-[0.1em] inline-flex items-center gap-2">
              <ShieldCheck size={14} /> 7-Layer Single-Layer Execution Engine (Titan-Upgraded)
            </span>
            <h2 className="text-white text-[28px] md:text-[40px] font-bold mt-3 leading-tight">
              4-Engine #1 Rank Dominance Workbench
            </h2>
            <p className="text-[#8A8A8A] text-[15px] md:text-[16px] mt-2 max-w-[760px]">
              Engineered from live wire reverse-engineering of Wikipedia, Cleveland Clinic, NIH, G2, and Reddit.
              Audits any website and generates drop-in Layer 1–7 code artifacts to dominate Google, Perplexity, OpenAI Search, and Brave Search (Claude).
            </p>
          </div>

          <div className="bg-[#141414] border border-[#2A2A2A] p-4 flex items-center gap-5 shrink-0">
            <div>
              <div className="font-mono text-[11px] text-[#8A8A8A] uppercase tracking-[0.08em]">
                Audited Target
              </div>
              <div className="text-white font-mono text-[13px] truncate max-w-[240px]">
                {auditResult.url}
              </div>
              <div className="font-mono text-[11px] text-[#C8A45C] mt-1">
                Mode: {auditResult.nextSingleLayerToExecute.mode}
              </div>
            </div>
            <div
              className={`px-4 py-2 border font-mono text-[24px] font-bold ${getScoreBadgeColor(
                auditResult.overallScore,
              )}`}
            >
              {auditResult.overallScore}
              <span className="text-[12px] font-normal">/100</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {TARGET_ENGINES.map((engine) => {
            const score = auditResult.engineScores[engine.id];
            return (
              <div
                key={engine.id}
                className="bg-[#141414] border border-[#2A2A2A] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-white font-semibold text-[15px]">{engine.name}</span>
                    <span
                      className={`font-mono text-[14px] font-bold px-2.5 py-0.5 border ${getScoreBadgeColor(
                        score,
                      )}`}
                    >
                      {score}/100
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#C8A45C] mb-2">
                    Crawlers: {engine.crawlers.slice(0, 3).join(", ")}
                  </div>
                  <p className="text-[#8A8A8A] text-[12px] leading-relaxed">
                    {engine.primarySignal}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#222222] font-mono text-[11px] text-[#666666]">
                  Titans: {engine.titanBenchmark}
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] p-4 mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <Activity size={18} className="text-[#C8A45C] mt-0.5 shrink-0" />
            <div>
              <div className="text-white text-[14px] font-semibold">
                {auditResult.nextSingleLayerToExecute.mode === "REMEDIATE"
                  ? `Active Single-Layer Remediation: Layer ${auditResult.nextSingleLayerToExecute.layerNumber} (${auditResult.nextSingleLayerToExecute.skillId})`
                  : `All 7 Layers Verified (>= 80/100 Gate) — Active Mode: SENTINEL_LOOP`}
              </div>
              <div className="text-[#8A8A8A] text-[13px] mt-0.5">
                {auditResult.nextSingleLayerToExecute.actions[0]}
              </div>
            </div>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] px-3 py-1.5 bg-[#1A1A1A] border border-[#2A2A2A] text-[#C8A45C] shrink-0">
            Single-Layer Lock: &gt;= 80/100 Required to Advance
          </span>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-[#2A2A2A] mb-8">
          <button
            type="button"
            onClick={() => setActiveTab("pipeline")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === "pipeline"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <Layers size={14} /> 7-Layer Single-Layer Pipeline
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("auditor")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === "auditor"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <Search size={14} /> Live URL &amp; HTML Auditor
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("generator")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === "generator"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <Code2 size={14} /> Layer 1–7 Code Generator
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "enterprise"}
            onClick={() => setActiveTab("enterprise")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#C8A45C] focus-visible:outline-offset-2 ${
              activeTab === "enterprise"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <span className="text-[#C8A45C]" aria-hidden="true">4L</span> 4-Layer Enterprise Audit
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "classic"}
            onClick={() => setActiveTab("classic")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#C8A45C] focus-visible:outline-offset-2 ${
              activeTab === "classic"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <span className="text-[#C8A45C]" aria-hidden="true">74</span> Classic 74-Check Audit
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "crawl"}
            onClick={() => setActiveTab("crawl")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#C8A45C] focus-visible:outline-offset-2 ${
              activeTab === "crawl"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <span className="text-[#C8A45C]" aria-hidden="true">MS</span> Multi-Site Crawl
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "enrichment"}
            onClick={() => setActiveTab("enrichment")}
            className={`px-5 py-3 font-mono text-[12px] uppercase tracking-[0.08em] flex items-center gap-2 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#C8A45C] focus-visible:outline-offset-2 ${
              activeTab === "enrichment"
                ? "border-[#C8A45C] text-white bg-[#141414]"
                : "border-transparent text-[#8A8A8A] hover:text-white"
            }`}
          >
            <span className="text-[#C8A45C]" aria-hidden="true">ML</span> Enterprise Parity &amp; ML
          </button>
        </div>

          {activeTab === "enterprise" && auditResult.enterpriseAudit && (
            <EnterpriseAuditTab
              enterpriseAudit={auditResult.enterpriseAudit}
              agentReadiness={auditResult.agentReadiness}
            />
          )}

          {activeTab === "classic" && <ClassicAuditTab />}

          {activeTab === "crawl" && <SiteCrawlTab />}

          {activeTab === "enrichment" && <AgentEnrichmentTab />}

          {activeTab === "pipeline" && (
            <PipelineTab
              layers={auditResult.layers}
              selectedLayerNumber={selectedLayerNumber}
              firstFailingLayerNum={firstFailingLayerNum}
              activeLayerSpec={activeLayerSpec}
              activeLayerAudit={activeLayerAudit}
              onSelectLayer={setSelectedLayerNumber}
              onViewLayerArtifact={(layerNumber) => {
                setSelectedArtifactLayer(layerNumber);
                setActiveTab("generator");
              }}
            />
          )}

          {activeTab === "auditor" && (
            <AuditorTab
              auditMode={auditMode}
              liveUrlInput={liveUrlInput}
              rawUrlInput={rawUrlInput}
              rawHtmlInput={rawHtmlInput}
              rawRobotsInput={rawRobotsInput}
              rawHasLlmsTxt={rawHasLlmsTxt}
              probeError={probeError}
              probeTelemetry={probeTelemetry}
              isLiveProbePending={liveProbeMutation.isPending}
              onAuditModeChange={setAuditMode}
              onLiveUrlChange={setLiveUrlInput}
              onRawUrlChange={setRawUrlInput}
              onRawHtmlChange={setRawHtmlInput}
              onRawRobotsChange={setRawRobotsInput}
              onRawHasLlmsTxtChange={setRawHasLlmsTxt}
              onRunLiveProbe={handleRunLiveProbe}
              onRunRawAudit={handleRunRawAudit}
              onLoadWalledGardenPreset={handleLoadWalledGardenPreset}
              onLoadTitanPreset={handleLoadTitanPreset}
            />
          )}

          {activeTab === "generator" && (
            <GeneratorTab
              domainInput={domainInput}
              brandInput={brandInput}
              nicheInput={nicheInput}
              cityInput={cityInput}
              stateInput={stateInput}
              priceInput={priceInput}
              servicesInput={servicesInput}
              artifactBundle={artifactBundle}
              selectedArtifactLayer={selectedArtifactLayer}
              currentArtifact={currentArtifact}
              copiedLayer={copiedLayer}
              onDomainChange={setDomainInput}
              onBrandChange={setBrandInput}
              onNicheChange={setNicheInput}
              onCityChange={setCityInput}
              onStateChange={setStateInput}
              onPriceChange={setPriceInput}
              onServicesChange={setServicesInput}
              onSelectArtifactLayer={setSelectedArtifactLayer}
              onGenerateArtifacts={handleGenerateArtifacts}
              onAuditGeneratedBundle={handleAuditGeneratedBundle}
              onCopyArtifact={handleCopyArtifact}
            />
          )}
      </div>
    </section>
  );
}
