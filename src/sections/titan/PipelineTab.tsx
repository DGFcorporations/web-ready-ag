import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import type { TitanAuditResult, WEB_AG_LAYERS } from "../../../api/lib/titan-engine";
import { getScoreBadgeColor } from "./presets";

export interface PipelineTabProps {
  layers: TitanAuditResult["layers"];
  selectedLayerNumber: number;
  firstFailingLayerNum: number | null;
  activeLayerSpec: (typeof WEB_AG_LAYERS)[number];
  activeLayerAudit: TitanAuditResult["layers"][number];
  onSelectLayer: (layerNumber: number) => void;
  onViewLayerArtifact: (layerNumber: number) => void;
}

export default function PipelineTab({
  layers,
  selectedLayerNumber,
  firstFailingLayerNum,
  activeLayerSpec,
  activeLayerAudit,
  onSelectLayer,
  onViewLayerArtifact,
}: PipelineTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-2.5">
        {layers.map((layer) => {
          const isSelected = layer.layerNumber === selectedLayerNumber;
          const isLockedByEarlierFailure =
            firstFailingLayerNum !== null && layer.layerNumber > firstFailingLayerNum;

          return (
            <button
              key={layer.layerNumber}
              type="button"
              onClick={() => onSelectLayer(layer.layerNumber)}
              className={`w-full text-left p-4 border transition-colors flex items-center justify-between gap-3 ${
                isSelected
                  ? "bg-[#1A1A1A] border-[#C8A45C]"
                  : "bg-[#121212] border-[#242424] hover:border-[#3A3A3A]"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#C8A45C] uppercase">
                    Layer {layer.layerNumber}
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8A8A]">
                    ({layer.skillId})
                  </span>
                </div>
                <div className="text-white font-semibold text-[14px] mt-1 truncate">
                  {layer.name}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isLockedByEarlierFailure ? (
                  <span className="font-mono text-[11px] text-[#8A8A8A] flex items-center gap-1 px-2 py-1 bg-[#1A1A1A] border border-[#2A2A2A]">
                    <Lock size={12} /> Queued
                  </span>
                ) : layer.passed ? (
                  <span className="font-mono text-[12px] text-[#22C55E] flex items-center gap-1">
                    <CheckCircle2 size={14} /> {layer.score}%
                  </span>
                ) : (
                  <span className="font-mono text-[12px] text-[#EF4444] flex items-center gap-1">
                    <AlertTriangle size={14} /> {layer.score}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-7 bg-[#141414] border border-[#2A2A2A] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#2A2A2A]">
          <div>
            <span className="font-mono text-[11px] text-[#C8A45C] uppercase tracking-[0.08em]">
              Layer {activeLayerSpec.layerNumber} • {activeLayerSpec.skillId}
            </span>
            <h3 className="text-white text-[20px] font-bold mt-1">{activeLayerSpec.name}</h3>
          </div>
          <span
            className={`font-mono text-[14px] font-bold px-3 py-1 border ${getScoreBadgeColor(
              activeLayerAudit.score,
            )}`}
          >
            {activeLayerAudit.score}/100 ({activeLayerAudit.passed ? "PASS" : "REMEDIATE"})
          </span>
        </div>

        <div className="mt-4 space-y-3 text-[14px]">
          <div>
            <span className="font-mono text-[11px] text-[#8A8A8A] uppercase">
              Reverse-Engineered Titan Pattern:
            </span>
            <div className="text-white font-medium mt-0.5">{activeLayerSpec.titanPattern}</div>
          </div>
          <div>
            <span className="font-mono text-[11px] text-[#8A8A8A] uppercase">
              Mechanism &amp; Objective:
            </span>
            <p className="text-[#B0B0B0] mt-0.5 leading-relaxed">{activeLayerSpec.description}</p>
          </div>
          <div>
            <span className="font-mono text-[11px] text-[#8A8A8A] uppercase">
              Verification Gate Command:
            </span>
            <code className="block mt-1 bg-[#0A0A0A] border border-[#2A2A2A] px-3 py-2 font-mono text-[12px] text-[#C8A45C]">
              {activeLayerSpec.verificationGate}
            </code>
          </div>
        </div>

        <div className="mt-6">
          <div className="font-mono text-[11px] text-[#8A8A8A] uppercase tracking-[0.08em] mb-3">
            Deterministic Layer {activeLayerSpec.layerNumber} Verification Checks
          </div>
          <div className="space-y-2">
            {activeLayerAudit.checks.map((chk, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 p-3 bg-[#0A0A0A] border border-[#222222]"
              >
                <span className="text-white text-[13px]">{chk.label}</span>
                {chk.passed ? (
                  <span className="font-mono text-[11px] text-[#22C55E] flex items-center gap-1 shrink-0">
                    <CheckCircle2 size={13} /> PASS
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-[#EF4444] flex items-center gap-1 shrink-0">
                    <AlertTriangle size={13} /> FAIL
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onViewLayerArtifact(activeLayerSpec.layerNumber)}
            className="bg-[#C8A45C] text-[#0A0A0A] text-[13px] font-semibold px-5 py-2.5 hover:bg-[#D4BC7E] transition-colors"
          >
            View Layer {activeLayerSpec.layerNumber} Drop-In Code Artifact
          </button>
        </div>
      </div>
    </div>
  );
}
