import { useState } from "react";
import { Link, useParams } from "react-router";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";

type RemediationFilter = "all" | "open" | "in_progress" | "verified";

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function gradeBadgeColor(score: number): string {
  if (score >= 95) return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  if (score >= 90) return "bg-green-500/20 text-green-300 border-green-500/40";
  if (score >= 80) return "bg-amber-500/20 text-amber-300 border-amber-500/40";
  return "bg-red-500/20 text-red-300 border-red-500/40";
}

export default function ClientPortal() {
  const { token } = useParams<{ token?: string }>();
  const isSharedMode = Boolean(token);
  const { user, isLoading: authLoading } = useAuth();
  const [selectedDomainId, setSelectedDomainId] = useState<number | null>(null);
  const [remediationFilter, setRemediationFilter] = useState<RemediationFilter>("all");
  const [rescanMessage, setRescanMessage] = useState<string | null>(null);

  const utils = trpc.useUtils();

  const { data: myDomains, isLoading: domainsLoading } = trpc.clientPortal.myDomains.useQuery(
    undefined,
    { enabled: !isSharedMode && Boolean(user) },
  );

  const activeDomainId = selectedDomainId ?? myDomains?.[0]?.id ?? null;

  const { data: authedOverview, isLoading: overviewLoading } =
    trpc.clientPortal.domainOverview.useQuery(
      { clientDomainId: activeDomainId ?? 0 },
      { enabled: !isSharedMode && Boolean(user) && Boolean(activeDomainId) },
    );

  const {
    data: sharedOverview,
    isLoading: sharedLoading,
    error: sharedError,
  } = trpc.clientPortal.getSharedPortal.useQuery(
    { token: token ?? "" },
    { enabled: isSharedMode && Boolean(token) },
  );

  const updateStatusMutation = trpc.clientPortal.updateRemediationStatus.useMutation({
    onSuccess: async () => {
      if (activeDomainId) {
        await utils.clientPortal.domainOverview.invalidate({ clientDomainId: activeDomainId });
      }
    },
  });

  const rescanMutation = trpc.clientPortal.requestRescan.useMutation({
    onSuccess: async (res) => {
      setRescanMessage(`Live 200-point re-scan completed: ${res.overallScore}/100 (${res.grade}).`);
      if (activeDomainId) {
        await utils.clientPortal.domainOverview.invalidate({ clientDomainId: activeDomainId });
      }
    },
    onError: (err) => {
      setRescanMessage(err.message);
    },
  });

  async function handleDownload(kind: "html" | "sql" | "print") {
    if (isSharedMode && sharedOverview?.latestSnapshot) {
      const { reportHtml, perSiteSql } = sharedOverview.latestSnapshot;
      if (kind === "html") triggerDownload("client-report.html", reportHtml, "text/html;charset=utf-8");
      if (kind === "sql") triggerDownload("site-audit-results.sql", perSiteSql, "application/sql;charset=utf-8");
      if (kind === "print") window.print();
      return;
    }
    if (!activeDomainId) return;
    const data = await utils.clientPortal.downloadReport.fetch({ clientDomainId: activeDomainId });
    if (kind === "html") triggerDownload("client-report.html", data.reportHtml, "text/html;charset=utf-8");
    if (kind === "sql") triggerDownload("site-audit-results.sql", data.perSiteSql, "application/sql;charset=utf-8");
    if (kind === "print") window.print();
  }

  const loading = isSharedMode
    ? sharedLoading
    : authLoading || domainsLoading || (Boolean(activeDomainId) && overviewLoading);

  if (loading) {
    return (
      <div className="bg-[#0A0A0A] min-h-screen flex items-center justify-center">
        <SEO title="Client Visibility Portal | WEB-READY/AG" description="Private 200-point client scorecard." noindex />
        <Loader2 size={32} className="text-[#C8A45C] animate-spin" />
      </div>
    );
  }

  if (!isSharedMode && !user) {
    return (
      <div className="bg-[#0A0A0A] min-h-screen">
        <SEO title="Client Visibility Portal | WEB-READY/AG" description="Private 200-point client scorecard." noindex />
        <Navigation />
        <main className="pt-32 pb-24 px-6 text-center max-w-xl mx-auto">
          <ShieldCheck size={36} className="text-[#C8A45C] mx-auto mb-4" />
          <h1 className="text-white text-2xl font-bold mb-3">Private Client Visibility Portal</h1>
          <p className="text-[#A3A3A3] text-sm mb-6">
            Sign in with your client account or open your confidential share link to inspect your 200-point AI &amp; search scorecard.
          </p>
          <Link
            to="/login"
            className="inline-block bg-[#C8A45C] text-[#0A0A0A] px-8 py-3 font-semibold hover:bg-[#D4BC7E] transition-colors"
          >
            Sign In
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  if (isSharedMode && (sharedError || !sharedOverview)) {
    return (
      <div className="bg-[#0A0A0A] min-h-screen">
        <SEO title="Portal Link Unavailable | WEB-READY/AG" description="Private client link unavailable." noindex />
        <Navigation />
        <main className="pt-32 pb-24 px-6 text-center max-w-xl mx-auto">
          <h1 className="text-white text-2xl font-bold mb-3">Portal Link Unavailable</h1>
          <p className="text-[#A3A3A3] text-sm">
            {sharedError?.message || "This confidential client link is invalid or has been revoked."}
          </p>
        </main>
        <Footer />
      </div>
    );
  }

  const domain = isSharedMode ? sharedOverview!.domain : authedOverview?.domain;
  const latest = isSharedMode ? sharedOverview!.latestSnapshot : authedOverview?.latestSnapshot;
  const trend = isSharedMode ? sharedOverview!.trend : authedOverview?.trend ?? [];
  const remediationItems = isSharedMode
    ? sharedOverview!.remediationItems
    : authedOverview?.remediationItems ?? [];

  const filteredItems = remediationItems.filter((item) =>
    remediationFilter === "all" ? true : item.status === remediationFilter,
  );

  return (
    <div className="bg-[#0A0A0A] min-h-screen text-white">
      <SEO
        title={`${domain?.displayName ?? "Client"} Visibility Portal | WEB-READY/AG`}
        description="Private 200-point WebReady-AG client visibility scorecard and remediation tracker."
        noindex
      />
      <Navigation />

      <main className="pt-28 pb-24 px-6 lg:px-10 max-w-[1280px] mx-auto space-y-8">
        {/* Header & Domain Controls */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2A2A2A] pb-6">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C8A45C]">
              Confidential 200-Point Client Scorecard
            </span>
            <h1 className="text-3xl font-bold mt-1">
              {domain?.displayName ?? "No Assigned Domains Yet"}
            </h1>
            {domain?.domain && (
              <a
                href={domain.domain}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-[#A3A3A3] hover:text-[#C8A45C] mt-1"
              >
                {domain.domain} <ExternalLink size={13} />
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isSharedMode && myDomains && myDomains.length > 1 && (
              <select
                aria-label="Select client domain"
                value={activeDomainId ?? ""}
                onChange={(e) => setSelectedDomainId(Number(e.target.value))}
                className="bg-[#141414] border border-[#2A2A2A] text-white text-xs font-mono px-3 py-2"
              >
                {myDomains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.displayName}
                  </option>
                ))}
              </select>
            )}
            {!isSharedMode && activeDomainId && (
              <button
                type="button"
                disabled={rescanMutation.isPending}
                onClick={() => rescanMutation.mutate({ clientDomainId: activeDomainId })}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#C8A45C] text-[#0A0A0A] text-xs font-mono font-semibold hover:bg-[#D4BC7E] disabled:opacity-50"
              >
                <RefreshCw size={13} className={rescanMutation.isPending ? "animate-spin" : ""} />
                Run Live Re-Scan
              </button>
            )}
            {latest && (
              <>
                <button
                  type="button"
                  onClick={() => void handleDownload("html")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#2A2A2A] bg-[#141414] text-xs font-mono hover:border-[#C8A45C]"
                >
                  <Download size={13} /> HTML Report
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload("print")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#2A2A2A] bg-[#141414] text-xs font-mono hover:border-[#C8A45C]"
                >
                  <Printer size={13} /> Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload("sql")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#2A2A2A] bg-[#141414] text-xs font-mono hover:border-[#C8A45C]"
                >
                  <Download size={13} /> Per-Site SQL
                </button>
              </>
            )}
          </div>
        </div>

        {rescanMessage && (
          <div className="bg-[#141414] border border-[#C8A45C]/40 px-4 py-3 text-sm text-[#E5E5E5]">
            {rescanMessage}
          </div>
        )}

        {!latest ? (
          <div className="bg-[#141414] border border-[#2A2A2A] p-10 text-center">
            <p className="text-[#A3A3A3] text-sm">
              No saved 200-point audit snapshots yet for this domain. Run a live re-scan above to generate your baseline scorecard.
            </p>
          </div>
        ) : (
          <>
            {/* Score Hero + 4 Engines + Mobile */}
            <section className="grid grid-cols-1 md:grid-cols-6 gap-4" aria-label="Score summary">
              <div className="md:col-span-2 bg-[#141414] border border-[#2A2A2A] p-5 flex flex-col justify-between">
                <div className="text-xs font-mono uppercase text-[#8A8A8A]">200-Point Unified Score</div>
                <div className="flex items-baseline gap-3 mt-2">
                  <span className="text-4xl font-black">{latest.overallScore}/100</span>
                  <span className={`px-2.5 py-0.5 text-sm font-bold border ${gradeBadgeColor(latest.overallScore)}`}>
                    {latest.grade}
                  </span>
                </div>
                <div className="text-xs text-[#A3A3A3] mt-3">
                  {latest.passCount} pass · {latest.warnCount} warn · {latest.failCount} fail · {latest.missingCount} missing
                </div>
              </div>

              {(
                [
                  { label: "SEO Engine", val: latest.seoScore },
                  { label: "AEO Engine", val: latest.aeoScore },
                  { label: "GEO Engine", val: latest.geoScore },
                  { label: "AIO Engine", val: latest.aioScore },
                ] as const
              ).map((e) => (
                <div key={e.label} className="bg-[#141414] border border-[#2A2A2A] p-5">
                  <div className="text-xs font-mono uppercase text-[#8A8A8A]">{e.label}</div>
                  <div className="text-2xl font-bold mt-2">{e.val}/100</div>
                  <div className="w-full h-1.5 bg-[#2A2A2A] mt-3">
                    <div className="h-full bg-[#C8A45C]" style={{ width: `${Math.min(100, e.val)}%` }} />
                  </div>
                </div>
              ))}
            </section>

            {/* Score Trend Across Saved Audits */}
            {trend.length > 0 && (
              <section className="bg-[#141414] border border-[#2A2A2A] p-6" aria-label="Score history">
                <div className="flex items-center gap-2 mb-4">
                  <TrendingUp size={16} className="text-[#C8A45C]" />
                  <h2 className="font-semibold text-base">Audit Score Progression ({trend.length} snapshot{trend.length === 1 ? "" : "s"})</h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {trend.map((pt) => (
                    <div key={pt.id} className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                      <div className="text-lg font-bold">
                        {pt.overallScore}/100 <span className="text-xs text-[#C8A45C]">({pt.grade})</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#8A8A8A] mt-1">
                        Mobile {pt.mobileScore} · Parity {pt.parityScore}
                      </div>
                      <div className="text-[11px] text-[#737373] mt-1">
                        {new Date(pt.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 7-Layer Breakdown & Global Benchmarks */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="bg-[#141414] border border-[#2A2A2A] p-6">
                <h2 className="font-semibold text-base mb-4">7-Layer Hardening Breakdown</h2>
                <div className="space-y-2.5">
                  {latest.summary.layers.map((layer) => (
                    <div key={layer.layerId} className="flex items-center justify-between text-xs border-b border-[#222] pb-2">
                      <span className="text-[#D4D4D4]">
                        L{layer.layerId} · {layer.name}
                      </span>
                      <span className="font-mono font-semibold text-white">
                        {layer.score}/100 ({layer.grade})
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-[#141414] border border-[#2A2A2A] p-6">
                <h2 className="font-semibold text-base mb-4">Global AI-Ready Benchmark Deltas</h2>
                <div className="space-y-2.5">
                  {latest.summary.benchmarkDeltas.map((b) => (
                    <div key={b.id} className="flex items-center justify-between text-xs border-b border-[#222] pb-2">
                      <span className="text-[#D4D4D4]">{b.name} ({b.benchmarkScore}/100)</span>
                      <span className={`font-mono font-bold ${b.scoreDelta >= 0 ? "text-emerald-400" : "text-amber-400"}`}>
                        {b.scoreDelta >= 0 ? `+${b.scoreDelta}` : b.scoreDelta} pts
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Interactive Remediation Tracker */}
            <section className="bg-[#141414] border border-[#2A2A2A] p-6" aria-label="Remediation tracker">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#C8A45C]" />
                  <h2 className="font-semibold text-base">
                    Prioritized Remediation Checklist ({filteredItems.length})
                  </h2>
                </div>
                <div className="flex gap-1.5">
                  {(["all", "open", "in_progress", "verified"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRemediationFilter(st)}
                      className={
                        remediationFilter === st
                          ? "px-2.5 py-1 text-xs font-mono bg-[#C8A45C] text-[#0A0A0A] font-semibold"
                          : "px-2.5 py-1 text-xs font-mono border border-[#2A2A2A] text-[#A3A3A3] hover:text-white"
                      }
                    >
                      {st.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <p className="text-xs text-[#8A8A8A]">No remediation items match this filter.</p>
              ) : (
                <div className="space-y-3">
                  {filteredItems.map((item) => (
                    <div key={item.id} className="bg-[#0A0A0A] border border-[#2A2A2A] p-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="max-w-3xl">
                        <div className="flex items-center gap-2 text-xs font-mono">
                          <span className="text-[#C8A45C]">L{item.layerId} · {item.engine.toUpperCase()}</span>
                          <span className="text-[#8A8A8A] uppercase">[{item.priority}]</span>
                          <span className="text-white font-semibold">{item.title}</span>
                        </div>
                        <p className="text-xs text-[#A3A3A3] mt-1.5">{item.remediation}</p>
                      </div>
                      {!isSharedMode ? (
                        <select
                          aria-label={`Status for ${item.checkpointId}`}
                          value={item.status}
                          onChange={(e) =>
                            updateStatusMutation.mutate({
                              itemId: item.id,
                              status: e.target.value as "open" | "in_progress" | "verified" | "wont_fix",
                            })
                          }
                          className="bg-[#141414] border border-[#2A2A2A] text-xs font-mono text-white px-2.5 py-1.5"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="verified">Verified</option>
                          <option value="wont_fix">Won&apos;t Fix</option>
                        </select>
                      ) : (
                        <span className="px-2 py-1 text-[11px] font-mono uppercase border border-[#2A2A2A] text-[#A3A3A3]">
                          {item.status.replace("_", " ")}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
