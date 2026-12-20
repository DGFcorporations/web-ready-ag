import type { TitanAuditResult } from "../../../api/lib/titan-engine";

export interface EnterpriseAuditTabProps {
  enterpriseAudit: NonNullable<TitanAuditResult["enterpriseAudit"]>;
  agentReadiness?: TitanAuditResult["agentReadiness"];
}

export default function EnterpriseAuditTab({
  enterpriseAudit,
  agentReadiness,
}: EnterpriseAuditTabProps) {
  return (
    <div className="space-y-6 mb-10">
      <div className="bg-[#141414] border border-[#2A2A2A] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-white text-[20px] font-bold">
              Enterprise 4-Layer Search Visibility Diagnostics
            </h3>
            <p className="text-[#8A8A8A] text-[13px] mt-1">
              SEO crawl &amp; hydration parity, AEO answer capsules &amp; connected @graph, GEO density &amp; multi-LLM tracking, and AIO separated bot governance.
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A8A8A]">
              Enterprise Score
            </div>
            <div className="text-[#C8A45C] text-[28px] font-black">
              {enterpriseAudit.overallScore}/100
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            [
              enterpriseAudit.layers.seo,
              enterpriseAudit.layers.aeo,
              enterpriseAudit.layers.geo,
              enterpriseAudit.layers.aio,
            ] as const
          ).map((layer) => (
            <div key={layer.id} className="bg-[#0A0A0A] border border-[#2A2A2A] p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C8A45C]">
                  {layer.id.toUpperCase()}
                </span>
                <span
                  className={`font-mono text-[11px] px-2 py-0.5 border ${
                    layer.passed
                      ? "border-[#234524] bg-[#234524]/30 text-green-300"
                      : "border-red-900 bg-red-950/40 text-red-300"
                  }`}
                >
                  {layer.score}/100
                </span>
              </div>
              <h4 className="text-white font-semibold text-[14px]">{layer.name}</h4>
              <p className="text-[#8A8A8A] text-[12px] mt-1 leading-relaxed">{layer.summary}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-3">
          <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
            SEO Telemetry — Hydration, Redirect &amp; Canonical
          </h4>
          <div className="text-[13px] text-[#D1D5DB] space-y-1.5">
            <div>
              <strong className="text-white">Hydration Parity:</strong>{" "}
              {enterpriseAudit.hydrationParity
                ? `${Math.round(enterpriseAudit.hydrationParity.parityRatio * 100)}% (${enterpriseAudit.hydrationParity.rawWordCount} raw / ${enterpriseAudit.hydrationParity.renderedWordCount} rendered words)`
                : "Pending live SSR vs rendered DOM capture"}
            </div>
            <div>
              <strong className="text-white">Redirect &amp; Canonical Hygiene:</strong>{" "}
              {enterpriseAudit.redirectHygiene.hopCount} redirect hop(s),{" "}
              {enterpriseAudit.redirectHygiene.selfReferencingCanonicalOk
                ? "1-to-1 self-referencing canonical valid"
                : "canonical mismatch or missing"}
              ,{" "}
              {enterpriseAudit.redirectHygiene.usesSitemapIndex
                ? "segmented sitemapindex detected"
                : "unsegmented sitemap"}
            </div>
            <div>
              <strong className="text-white">Crawl Log Telemetry:</strong>{" "}
              {enterpriseAudit.crawlLogs
                ? `${enterpriseAudit.crawlLogs.totalHits} hits (waste ${enterpriseAudit.crawlLogs.crawlWastePercent}%)`
                : "Upload server log lines via Enterprise API to measure crawl-to-citation ratio."}
            </div>
          </div>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-3">
          <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
            AEO &amp; GEO — Capsules, Pronoun-Free RAG &amp; Benchmark
          </h4>
          <div className="text-[13px] text-[#D1D5DB] space-y-1.5">
            <div>
              <strong className="text-white">40–60w Answer Capsules:</strong>{" "}
              {enterpriseAudit.aeoRag.capsulesInRangeCount}/
              {enterpriseAudit.aeoRag.questionHeadingCount} compliant (
              {Math.round(enterpriseAudit.aeoRag.capsuleComplianceRate)}%)
            </div>
            <div>
              <strong className="text-white">Pronoun-Free RAG Chunking:</strong>{" "}
              {Math.round(enterpriseAudit.aeoRag.pronounFreeChunkRate)}% across{" "}
              {enterpriseAudit.aeoRag.ragChunkCount} chunks
            </div>
            <div>
              <strong className="text-white">Connected JSON-LD @graph:</strong>{" "}
              {enterpriseAudit.jsonLdGraph.nodeCount} nodes,{" "}
              {enterpriseAudit.jsonLdGraph.danglingIdRefs.length} dangling @id refs,{" "}
              {enterpriseAudit.jsonLdGraph.hasPersonEeat
                ? "Person E-E-A-T verified"
                : "Missing Person E-E-A-T"}
            </div>
            <div>
              <strong className="text-white">Multi-LLM Benchmark &amp; Freshness:</strong>{" "}
              {enterpriseAudit.geoBenchmark
                ? `${enterpriseAudit.geoBenchmark.referenceRatePct}% reference rate across ${enterpriseAudit.geoBenchmark.enginesCovered.length} engines`
                : `Density ${enterpriseAudit.geoFreshnessDensity.statsPerThousandWords}/1k words; freshness parity ${enterpriseAudit.geoFreshnessDensity.freshnessParityPassed ? "PASS" : "FAIL"}`}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
              AIO Bot Governance — Search Retrieval vs Model Training
            </h4>
            <p className="text-[#8A8A8A] text-[12px] mt-1">
              {enterpriseAudit.botGovernance.allTrainingBotsAllowed
                ? "Model-Training Bots Explicitly Allowed (Zero-Penalty Policy Active)"
                : "Warning: Some model-training bots are blocked or missing explicit Allow: / rules."}
            </p>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 border border-[#2A2A2A] text-white">
            Entity Conflicts: {enterpriseAudit.crossSourceCorroboration.entityConflictCount}
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="AI Bot Governance Matrix"
          className="overflow-x-auto border border-[#2A2A2A] focus-visible:outline-2 focus-visible:outline-[#C8A45C]"
        >
          <table className="w-full text-left border-collapse text-[12px]">
            <thead className="bg-[#0A0A0A] text-[#8A8A8A] font-mono uppercase">
              <tr>
                <th scope="col" className="py-2.5 px-3 border-b border-[#2A2A2A]">Crawler</th>
                <th scope="col" className="py-2.5 px-3 border-b border-[#2A2A2A]">Category</th>
                <th scope="col" className="py-2.5 px-3 border-b border-[#2A2A2A]">Purpose</th>
                <th scope="col" className="py-2.5 px-3 border-b border-[#2A2A2A]">Policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A2A2A] text-[#D1D5DB]">
              {enterpriseAudit.botGovernance.bots.map((bot) => (
                <tr key={bot.bot}>
                  <td className="py-2 px-3 font-mono text-white">{bot.bot}</td>
                  <td className="py-2 px-3 font-mono">
                    {bot.category === "search_retrieval"
                      ? "Search / Citation Retrieval"
                      : "Foundation Model Training"}
                  </td>
                  <td className="py-2 px-3">{bot.purpose}</td>
                  <td className="py-2 px-3 font-mono">
                    {bot.disallowedInRobots ? (
                      <span className="text-red-400">BLOCKED</span>
                    ) : bot.allowedInRobots ? (
                      <span className="text-green-400">ALLOW /</span>
                    ) : (
                      <span className="text-yellow-400">IMPLICIT ALLOW</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {agentReadiness && (
        <div
          aria-label="Agent Readiness"
          className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
                Agent Readiness — WebMCP, RFC 9727 API Catalog &amp; agents.json
              </h4>
              <p className="text-[#8A8A8A] text-[12px] mt-1">
                Separate unweighted diagnostic section. Does not alter Enterprise 4-Layer or 7-Layer scores.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span
                className={`px-2.5 py-1 border uppercase ${
                  agentReadiness.status === "pass"
                    ? "border-[#234524] bg-[#234524]/30 text-green-300"
                    : agentReadiness.status === "partial"
                      ? "border-[#C8A45C] bg-[#C8A45C]/10 text-[#C8A45C]"
                      : agentReadiness.status === "fail"
                        ? "border-red-900 bg-red-950/40 text-red-300"
                        : "border-[#2A2A2A] bg-[#0A0A0A] text-[#8A8A8A]"
                }`}
              >
                {agentReadiness.status}
              </span>
              <span className="px-2.5 py-1 border border-[#2A2A2A] text-white">
                {agentReadiness.score === null ? "N/A" : `${agentReadiness.score}/100`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px] text-[#D1D5DB]">
            <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-4 space-y-1">
              <div className="font-mono text-[11px] uppercase text-[#C8A45C]">
                WebMCP Tools
              </div>
              <div>
                <strong className="text-white">Status:</strong>{" "}
                {agentReadiness.webmcp.applicable ? "Applicable" : "Not applicable"}
              </div>
              <div>
                <strong className="text-white">Forms:</strong>{" "}
                {agentReadiness.webmcp.declarativeTools}/{agentReadiness.webmcp.formsTotal} declarative
              </div>
              <div>
                <strong className="text-white">Imperative:</strong>{" "}
                {agentReadiness.webmcp.imperativeRegistrations} registration(s)
              </div>
            </div>

            <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-4 space-y-1">
              <div className="font-mono text-[11px] uppercase text-[#C8A45C]">
                API Catalog (RFC 9727)
              </div>
              <div>
                <strong className="text-white">State:</strong>{" "}
                {agentReadiness.apiCatalog.state}
              </div>
              <div>
                <strong className="text-white">Entries:</strong>{" "}
                {agentReadiness.apiCatalog.linksetEntries} linkset(s)
              </div>
              <div>
                <strong className="text-white">Link header:</strong>{" "}
                {agentReadiness.apiCatalog.linkHeaderAdvertised ? "Advertised" : "Absent"}
              </div>
            </div>

            <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-4 space-y-1">
              <div className="font-mono text-[11px] uppercase text-[#C8A45C]">
                agents.json
              </div>
              <div>
                <strong className="text-white">State:</strong>{" "}
                {agentReadiness.agentsJson.state}
              </div>
              <div>
                <strong className="text-white">Score weight:</strong>{" "}
                Unweighted (0%)
              </div>
            </div>
          </div>

          {agentReadiness.findings.length > 0 && (
            <ul className="list-disc pl-5 text-[12px] text-[#D1D5DB] space-y-1">
              {agentReadiness.findings.map((finding) => (
                <li key={finding}>{finding}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
