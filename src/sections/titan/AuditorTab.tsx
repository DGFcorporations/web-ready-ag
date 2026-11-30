import { Loader2 } from "lucide-react";
import type { AuditMode, ProbeTelemetry } from "./presets";

export interface AuditorTabProps {
  auditMode: AuditMode;
  liveUrlInput: string;
  rawUrlInput: string;
  rawHtmlInput: string;
  rawRobotsInput: string;
  rawHasLlmsTxt: boolean;
  probeError: string | null;
  probeTelemetry: ProbeTelemetry | null;
  isLiveProbePending: boolean;
  onAuditModeChange: (mode: AuditMode) => void;
  onLiveUrlChange: (url: string) => void;
  onRawUrlChange: (url: string) => void;
  onRawHtmlChange: (html: string) => void;
  onRawRobotsChange: (robots: string) => void;
  onRawHasLlmsTxtChange: (checked: boolean) => void;
  onRunLiveProbe: () => void;
  onRunRawAudit: () => void;
  onLoadWalledGardenPreset: () => void;
  onLoadTitanPreset: () => void;
}

export default function AuditorTab({
  auditMode,
  liveUrlInput,
  rawUrlInput,
  rawHtmlInput,
  rawRobotsInput,
  rawHasLlmsTxt,
  probeError,
  probeTelemetry,
  isLiveProbePending,
  onAuditModeChange,
  onLiveUrlChange,
  onRawUrlChange,
  onRawHtmlChange,
  onRawRobotsChange,
  onRawHasLlmsTxtChange,
  onRunLiveProbe,
  onRunRawAudit,
  onLoadWalledGardenPreset,
  onLoadTitanPreset,
}: AuditorTabProps) {
  return (
    <div className="bg-[#141414] border border-[#2A2A2A] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onAuditModeChange("live")}
            className={`px-4 py-2 font-mono text-[12px] uppercase border transition-colors ${
              auditMode === "live"
                ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A] hover:text-white"
            }`}
          >
            Live URL Probe Mode (SSRF-Guarded)
          </button>
          <button
            type="button"
            onClick={() => onAuditModeChange("raw")}
            className={`px-4 py-2 font-mono text-[12px] uppercase border transition-colors ${
              auditMode === "raw"
                ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A] hover:text-white"
            }`}
          >
            Raw HTML &amp; robots.txt Paste Mode
          </button>
        </div>
      </div>

      {auditMode === "live" ? (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="titan-live-url-input"
              className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-2"
            >
              Public Target Website URL (Probes /, /robots.txt, /llms.txt, and /llms-full.txt)
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="titan-live-url-input"
                type="text"
                value={liveUrlInput}
                onChange={(e) => onLiveUrlChange(e.target.value)}
                placeholder="https://example.com"
                className="flex-1 bg-[#0A0A0A] border border-[#2A2A2A] text-white px-4 py-3 font-mono text-[13px] focus:outline-none focus:border-[#C8A45C]"
              />
              <button
                type="button"
                disabled={isLiveProbePending}
                onClick={onRunLiveProbe}
                className="bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] px-6 py-3 hover:bg-[#D4BC7E] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isLiveProbePending ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Probing Target...
                  </>
                ) : (
                  "Run 7-Layer Live Probe"
                )}
              </button>
            </div>
          </div>

          {probeError && (
            <div className="p-4 bg-[#EF4444]/10 border border-[#EF4444]/40 text-[#EF4444] font-mono text-[12px]">
              Probe Guard Alert: {probeError}
            </div>
          )}

          {probeTelemetry && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="font-mono text-[10px] text-[#8A8A8A] uppercase">HTTP Status</div>
                <div className="font-mono text-[15px] text-white font-bold mt-1">
                  {probeTelemetry.httpStatus ?? "ERR"}
                </div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="font-mono text-[10px] text-[#8A8A8A] uppercase">TTFB Latency</div>
                <div className="font-mono text-[15px] text-white font-bold mt-1">
                  {probeTelemetry.ttfbMs}ms
                </div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="font-mono text-[10px] text-[#8A8A8A] uppercase">WAF Status</div>
                <div className="font-mono text-[15px] text-white font-bold mt-1">
                  {probeTelemetry.wafBlocked
                    ? `BLOCKED (${probeTelemetry.httpStatus ?? 403})`
                    : probeTelemetry.httpStatus === null
                      ? "UNREACHABLE"
                      : "OPEN"}
                </div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="font-mono text-[10px] text-[#8A8A8A] uppercase">/robots.txt</div>
                <div className="font-mono text-[15px] text-white font-bold mt-1">
                  {probeTelemetry.hasRobotsTxt ? "FOUND" : "MISSING"}
                </div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="font-mono text-[10px] text-[#8A8A8A] uppercase">/llms.txt</div>
                <div className="font-mono text-[15px] text-white font-bold mt-1">
                  {probeTelemetry.hasLlmsTxt ? "ACTIVE" : "MISSING"}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onLoadWalledGardenPreset}
              className="px-3 py-1.5 bg-[#0A0A0A] border border-[#2A2A2A] text-[#C8A45C] font-mono text-[11px] hover:border-[#C8A45C]"
            >
              Load Walled-Garden Empty SPA Preset
            </button>
            <button
              type="button"
              onClick={onLoadTitanPreset}
              className="px-3 py-1.5 bg-[#0A0A0A] border border-[#2A2A2A] text-[#22C55E] font-mono text-[11px] hover:border-[#22C55E]"
            >
              Load Titan-Upgraded WebReady-AG Preset
            </button>
          </div>

          <div>
            <label
              htmlFor="titan-raw-url-input"
              className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
            >
              Canonical URL Context
            </label>
            <input
              id="titan-raw-url-input"
              type="text"
              value={rawUrlInput}
              onChange={(e) => onRawUrlChange(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[12px]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="titan-raw-html-input"
                className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
              >
                Raw Server-Rendered HTML Document
              </label>
              <textarea
                id="titan-raw-html-input"
                rows={8}
                value={rawHtmlInput}
                onChange={(e) => onRawHtmlChange(e.target.value)}
                className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white p-3 font-mono text-[12px]"
              />
            </div>
            <div>
              <label
                htmlFor="titan-raw-robots-input"
                className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
              >
                robots.txt Content
              </label>
              <textarea
                id="titan-raw-robots-input"
                rows={8}
                value={rawRobotsInput}
                onChange={(e) => onRawRobotsChange(e.target.value)}
                className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white p-3 font-mono text-[12px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-[#B0B0B0] text-[13px]">
              <input
                type="checkbox"
                checked={rawHasLlmsTxt}
                onChange={(e) => onRawHasLlmsTxtChange(e.target.checked)}
              />
              Domain serves active /llms.txt and /llms-full.txt manifests
            </label>

            <button
              type="button"
              onClick={onRunRawAudit}
              className="bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] px-6 py-2.5 hover:bg-[#D4BC7E] transition-colors"
            >
              Audit HTML Against Titan Standard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
