import { Check, Copy } from "lucide-react";
import type { TitanArtifactBundle } from "../../../api/lib/artifact-generator";

export interface GeneratorTabProps {
  domainInput: string;
  brandInput: string;
  nicheInput: string;
  cityInput: string;
  stateInput: string;
  priceInput: string;
  servicesInput: string;
  artifactBundle: TitanArtifactBundle;
  selectedArtifactLayer: number;
  currentArtifact: TitanArtifactBundle["layerArtifacts"][number];
  copiedLayer: number | null;
  onDomainChange: (v: string) => void;
  onBrandChange: (v: string) => void;
  onNicheChange: (v: string) => void;
  onCityChange: (v: string) => void;
  onStateChange: (v: string) => void;
  onPriceChange: (v: string) => void;
  onServicesChange: (v: string) => void;
  onSelectArtifactLayer: (layerNumber: number) => void;
  onGenerateArtifacts: () => void;
  onAuditGeneratedBundle: () => void;
  onCopyArtifact: (layerNum: number, code: string) => void;
}

export default function GeneratorTab({
  domainInput,
  brandInput,
  nicheInput,
  cityInput,
  stateInput,
  priceInput,
  servicesInput,
  artifactBundle,
  selectedArtifactLayer,
  currentArtifact,
  copiedLayer,
  onDomainChange,
  onBrandChange,
  onNicheChange,
  onCityChange,
  onStateChange,
  onPriceChange,
  onServicesChange,
  onSelectArtifactLayer,
  onGenerateArtifacts,
  onAuditGeneratedBundle,
  onCopyArtifact,
}: GeneratorTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 bg-[#141414] border border-[#2A2A2A] p-6 space-y-4">
        <div className="font-mono text-[12px] text-[#C8A45C] uppercase tracking-[0.08em]">
          Target Property Profile
        </div>

        <div>
          <label
            htmlFor="gen-domain-input"
            className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
          >
            Target Domain
          </label>
          <input
            id="gen-domain-input"
            type="text"
            value={domainInput}
            onChange={(e) => onDomainChange(e.target.value)}
            className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[13px]"
          />
        </div>

        <div>
          <label
            htmlFor="gen-brand-input"
            className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
          >
            Brand / Entity Name
          </label>
          <input
            id="gen-brand-input"
            type="text"
            value={brandInput}
            onChange={(e) => onBrandChange(e.target.value)}
            className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 text-[13px]"
          />
        </div>

        <div>
          <label
            htmlFor="gen-niche-input"
            className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
          >
            Primary Niche / Category
          </label>
          <input
            id="gen-niche-input"
            type="text"
            value={nicheInput}
            onChange={(e) => onNicheChange(e.target.value)}
            className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 text-[13px]"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="gen-city-input"
              className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
            >
              Primary City
            </label>
            <input
              id="gen-city-input"
              type="text"
              value={cityInput}
              onChange={(e) => onCityChange(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="gen-state-input"
              className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
            >
              State
            </label>
            <input
              id="gen-state-input"
              type="text"
              value={stateInput}
              onChange={(e) => onStateChange(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="gen-price-input"
              className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
            >
              Starting Price Floor
            </label>
            <input
              id="gen-price-input"
              type="text"
              value={priceInput}
              onChange={(e) => onPriceChange(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 text-[13px]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="gen-services-input"
            className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
          >
            Core Services (Comma-Separated)
          </label>
          <input
            id="gen-services-input"
            type="text"
            value={servicesInput}
            onChange={(e) => onServicesChange(e.target.value)}
            className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 text-[13px]"
          />
        </div>

        <div className="pt-2 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onGenerateArtifacts}
            className="w-full bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] py-3 hover:bg-[#D4BC7E] transition-colors"
          >
            Generate Layer 1–7 Code Bundle
          </button>
          <button
            type="button"
            onClick={onAuditGeneratedBundle}
            className="w-full bg-[#234524] text-white font-semibold text-[13px] py-2.5 hover:bg-[#143114] transition-colors"
          >
            Audit Generated Bundle in Scorecard
          </button>
        </div>
      </div>

      <div className="lg:col-span-7 bg-[#141414] border border-[#2A2A2A] p-6 flex flex-col">
        <div className="flex flex-wrap gap-1.5 mb-4">
          {artifactBundle.layerArtifacts.map((art) => (
            <button
              key={art.layerNumber}
              type="button"
              onClick={() => onSelectArtifactLayer(art.layerNumber)}
              className={`px-3 py-1.5 font-mono text-[11px] border transition-colors ${
                selectedArtifactLayer === art.layerNumber
                  ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                  : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A] hover:text-white"
              }`}
            >
              L{art.layerNumber}: {art.fileName}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#2A2A2A]">
          <div>
            <div className="text-white font-semibold text-[14px]">
              Layer {currentArtifact.layerNumber}: {currentArtifact.title}
            </div>
            <div className="font-mono text-[11px] text-[#8A8A8A]">
              Target File: {currentArtifact.fileName} • Gate: {currentArtifact.verificationGate}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCopyArtifact(currentArtifact.layerNumber, currentArtifact.code)}
            className="px-3 py-1.5 bg-[#0A0A0A] border border-[#2A2A2A] text-[#C8A45C] font-mono text-[11px] flex items-center gap-1.5 hover:border-[#C8A45C]"
          >
            {copiedLayer === currentArtifact.layerNumber ? (
              <>
                <Check size={13} /> Copied
              </>
            ) : (
              <>
                <Copy size={13} /> Copy Code
              </>
            )}
          </button>
        </div>

        <pre className="bg-[#0A0A0A] border border-[#222222] p-4 font-mono text-[12px] text-[#E5E5E5] overflow-x-auto max-h-[420px] leading-relaxed">
          <code>{currentArtifact.code}</code>
        </pre>

        {artifactBundle.agentReadinessArtifacts && (
          <div className="mt-4 pt-4 border-t border-[#2A2A2A] space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C8A45C]">
              WebMCP &amp; Agent-Readiness Artifacts (CSP-Safe External Tooling)
            </div>
            <pre className="bg-[#0A0A0A] border border-[#222222] p-3 font-mono text-[11px] text-[#D1D5DB] overflow-x-auto max-h-[180px]">
              <code>{artifactBundle.agentReadinessArtifacts.formAttributeSnippet}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
