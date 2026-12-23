import { useState } from "react";
import { Loader2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type {
  AuditReport,
  CategoryResult,
  CheckResult,
  DimensionScoreResult,
} from "../../../api/lib/seo-audit/types";
import type { compareReports } from "../../../api/lib/seo-audit/compare";

type ReportComparison = ReturnType<typeof compareReports>;
import {
  CATEGORIES,
  PRIORITY_LABEL,
  STATUS_LABEL,
  toneFor,
} from "../../../api/lib/seo-audit/grades";
import { recommendations } from "../../../api/lib/seo-audit/scoring";
import { CLASSIC_AUDIT_CHECK_COUNT } from "../../../api/lib/seo-audit/catalog";

const STATUS_STYLE: Record<CheckResult["status"], string> = {
  pass: "text-[#22C55E] border-[#22C55E]/40 bg-[#22C55E]/10",
  warn: "text-[#C8A45C] border-[#C8A45C]/40 bg-[#C8A45C]/10",
  fail: "text-[#EF4444] border-[#EF4444]/40 bg-[#EF4444]/10",
  info: "text-[#8A8A8A] border-[#2A2A2A] bg-[#0A0A0A]",
};

const TONE_GRADE_STYLE = {
  pass: "text-[#22C55E] border-[#22C55E]/40 bg-[#22C55E]/10",
  warn: "text-[#C8A45C] border-[#C8A45C]/40 bg-[#C8A45C]/10",
  fail: "text-[#EF4444] border-[#EF4444]/40 bg-[#EF4444]/10",
} as const;

function gradeStyle(score: number): string {
  const tone = toneFor(score);
  return TONE_GRADE_STYLE[tone === "fail" ? "fail" : tone === "warn" ? "warn" : "pass"];
}

function CategoryCard({ category }: { category: CategoryResult }) {
  const spec = CATEGORIES.find((c) => c.id === category.id);
  return (
    <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C8A45C]">
          {category.name}
        </span>
        <span
          className={`font-mono text-[11px] px-2 py-0.5 border ${gradeStyle(category.score)}`}
        >
          {category.score}/100 · {category.grade}
        </span>
      </div>
      <div className="text-[#8A8A8A] text-[12px]">
        Weight {spec?.weight ?? 0}% of the 74-check score
      </div>
      <div className="font-mono text-[11px] text-[#D1D5DB] mt-2">
        {category.counts.pass} pass · {category.counts.warn} warn · {category.counts.fail} fail ·{" "}
        {category.counts.info} info
      </div>
    </div>
  );
}

function DimensionCard({ item }: { item: CategoryResult | DimensionScoreResult }) {
  return (
    <li className="border border-[#2A2A2A] bg-[#0A0A0A] p-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-white text-[13px] font-semibold">{item.name}</span>
        <span
          className={`font-mono text-[11px] px-2 py-0.5 border shrink-0 ${gradeStyle(item.score)}`}
        >
          {item.score}/100 · {item.grade}
        </span>
      </div>
      {"checkCount" in item && (
        <div className="font-mono text-[10px] text-[#8A8A8A] mt-1">
          {item.checkCount} checks · {item.counts.pass} pass · {item.counts.warn} warn ·{" "}
          {item.counts.fail} fail
        </div>
      )}
    </li>
  );
}

function CheckRow({ check }: { check: CheckResult }) {
  return (
    <li className="border border-[#2A2A2A] bg-[#0A0A0A] p-3 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-white text-[13px] font-semibold">{check.title}</span>
        <span
          className={`font-mono text-[10px] uppercase px-2 py-0.5 border ${STATUS_STYLE[check.status]}`}
        >
          {STATUS_LABEL[check.status]}
        </span>
      </div>
      <div className="font-mono text-[10px] text-[#8A8A8A] flex flex-wrap gap-x-3 gap-y-1">
        <span>
          {check.status === "info" && check.weight === 0
            ? "Not scored"
            : `Check score ${check.score ?? 0}/100`}
        </span>
        <span>Weight {check.weight}</span>
        {check.layer != null && <span>Layer {check.layer}</span>}
        {check.engine && <span>{check.engine.toUpperCase()}</span>}
      </div>
      <p className="text-[#B0B0B0] text-[12px]">{check.summary}</p>
      {check.recommendation && (
        <p className="text-[#8A8A8A] text-[12px]">
          <span className="text-[#C8A45C]">Fix:</span> {check.recommendation}
        </p>
      )}
    </li>
  );
}

export interface ClassicAuditTabProps {
  initialUrl?: string;
}

export default function ClassicAuditTab({
  initialUrl = "https://example.com/",
}: ClassicAuditTabProps) {
  const [mode, setMode] = useState<"live" | "offline">("live");
  const [url, setUrl] = useState(initialUrl);
  const [offlineHtml, setOfflineHtml] = useState<string>(
    "<!doctype html><html lang='en'><head><title>Sample Page</title></head><body><main><h1>Sample Page</h1></main></body></html>",
  );
  const [report, setReport] = useState<AuditReport | null>(null);
  const [previousReport, setPreviousReport] = useState<AuditReport | null>(null);
  const [comparison, setComparison] = useState<ReportComparison | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "pass" | "warn" | "fail">("all");

  const downloadClassicFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  };
  const auditMutation = trpc.seoAudit.runLive.useMutation();
  const offlineAuditMutation = trpc.seoAudit.auditHtml.useMutation();
  const compareMutation = trpc.seoAudit.compare.useMutation();

  const handleRunAudit = async () => {
    setError(null);
    setComparison(null);
    try {
      const result = await auditMutation.mutateAsync({ url });
      if (report) setPreviousReport(report);
      setReport(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Classic audit failed.");
    }
  };

  const handleRunOfflineAudit = async () => {
    setError(null);
    setComparison(null);
    try {
      const result = await offlineAuditMutation.mutateAsync({ url, html: offlineHtml });
      if (report) setPreviousReport(report);
      setReport(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Offline HTML audit failed.");
    }
  };

  const handleCompareWithPrevious = async () => {
    if (!previousReport || !report) return;
    setError(null);
    try {
      const diff = await compareMutation.mutateAsync({ first: previousReport, second: report });
      setComparison(diff);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report comparison failed.");
    }
  };

  const topFixes = report ? recommendations(report.checks).slice(0, 8) : [];

  return (
    <div className="space-y-6 mb-10">
      <div className="bg-[#141414] border border-[#2A2A2A] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-white text-[20px] font-bold">Classic 74-Check SEO Audit</h3>
            <p className="text-[#8A8A8A] text-[13px] mt-1">
              Tests each of the 74 checks on its own, then combines the 7 layers and 4 engines (SEO,
              AEO, GEO and AIO) into one overall score. Separate from the Titan score.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setMode("live")}
              className={`px-3 py-1.5 border ${
                mode === "live"
                  ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                  : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A]"
              }`}
            >
              Live URL Mode
            </button>
            <button
              type="button"
              onClick={() => setMode("offline")}
              className={`px-3 py-1.5 border ${
                mode === "offline"
                  ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                  : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A]"
              }`}
            >
              Offline HTML Mode
            </button>
            {previousReport && report && (
              <button
                type="button"
                onClick={handleCompareWithPrevious}
                className="px-3 py-1.5 border border-[#2A2A2A] bg-[#0A0A0A] text-[#C8A45C]"
              >
                Compare With Previous
              </button>
            )}
          </div>
        </div>
        <label
          htmlFor="classic-audit-url-input"
          className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-2"
        >
          Public Target Website URL
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="classic-audit-url-input"
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            className="flex-1 bg-[#0A0A0A] border border-[#2A2A2A] text-white px-4 py-3 font-mono text-[13px] focus:outline-none focus:border-[#C8A45C]"
          />
          {mode === "live" ? (
            <button
              type="button"
              disabled={auditMutation.isPending}
              onClick={handleRunAudit}
              className="bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] px-6 py-3 hover:bg-[#D4BC7E] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {auditMutation.isPending ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Running Classic Audit...
                </>
              ) : (
                "Run Classic 74-Check Audit"
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={offlineAuditMutation.isPending}
              onClick={handleRunOfflineAudit}
              className="bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] px-6 py-3 hover:bg-[#D4BC7E] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              Audit Pasted HTML
            </button>
          )}
        </div>
        {mode === "offline" && (
          <div className="mt-3">
            <label
              htmlFor="classic-offline-html-input"
              className="block font-mono text-[11px] text-[#8A8A8A] uppercase mb-1"
            >
              Raw HTML Source
            </label>
            <textarea
              id="classic-offline-html-input"
              rows={4}
              value={offlineHtml}
              onChange={(e) => setOfflineHtml(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white p-3 font-mono text-[12px]"
            />
          </div>
        )}
        {comparison && (
          <div className="mt-3 p-3 bg-[#0A0A0A] border border-[#2A2A2A] font-mono text-[12px] text-[#D1D5DB]">
            Score Delta: {comparison.scoreChange >= 0 ? `+${comparison.scoreChange}` : comparison.scoreChange} pts
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-4 p-4 bg-[#EF4444]/10 border border-[#EF4444]/40 text-[#EF4444] font-mono text-[12px]"
          >
            Audit Error: {error}
          </div>
        )}
      </div>

      {report && (
        <>
          <div className="bg-[#141414] border border-[#2A2A2A] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A8A8A]">
                  Classic SEO Score
                </div>
                <div className="text-white text-[15px] font-semibold mt-1 break-all">
                  {report.overview.title || report.finalUrl}
                </div>
                <div className="font-mono text-[12px] text-[#8A8A8A] break-all">
                  {report.finalUrl}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right font-mono text-[11px] text-[#8A8A8A]">
                  <div>HTTP {report.overview.statusCode}</div>
                  <div>TTFB {report.overview.responseTimeMs} ms</div>
                  <div>{report.overview.wordCount} words</div>
                </div>
                <div
                  className={`px-4 py-2 border font-mono text-[28px] font-black ${gradeStyle(report.score)}`}
                >
                  {report.grade}
                  <span className="text-[13px] font-normal ml-2">{report.score}/100</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 font-mono text-[12px]">
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="text-[#8A8A8A] text-[10px] uppercase">Checks</div>
                <div className="text-white font-bold mt-1">
                  {report.checks.length} of {CLASSIC_AUDIT_CHECK_COUNT}
                </div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="text-[#8A8A8A] text-[10px] uppercase">Categories</div>
                <div className="text-white font-bold mt-1">{report.categories.length}</div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="text-[#8A8A8A] text-[10px] uppercase">Requests</div>
                <div className="text-white font-bold mt-1">{report.overview.requests}</div>
              </div>
              <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-3">
                <div className="text-[#8A8A8A] text-[10px] uppercase">Score formula</div>
                <div className="text-white font-bold mt-1">Checks + layers + engines</div>
              </div>
            </div>
            <p className="mt-4 font-mono text-[11px] text-[#8A8A8A] break-words">
              Overall score {report.score}/100 = average of the 74-check score{" "}
              {report.scoreBreakdown.checks} (category weighted), layers{" "}
              {report.scoreBreakdown.layers} and engines {report.scoreBreakdown.engines}.
            </p>
            {report.checks.length < CLASSIC_AUDIT_CHECK_COUNT &&
              (() => {
                const missing = CLASSIC_AUDIT_CHECK_COUNT - report.checks.length;
                const label = `${missing} PageSpeed ${missing === 1 ? "check was" : "checks were"}`;
                return (
                  <p className="mt-4 font-mono text-[11px] text-[#8A8A8A]">
                    {report.pagespeed?.error
                      ? `${label} skipped. PageSpeed Insights did not return results: ${report.pagespeed.error}`
                      : `${label} skipped. Add or check PAGESPEED_API_KEY on the server to run all ${CLASSIC_AUDIT_CHECK_COUNT} checks.`}
                  </p>
                );
              })()}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {report.categories.map((category) => (
              <CategoryCard key={category.id} category={category} />
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#141414] border border-[#2A2A2A] p-5">
              <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C] mb-3">
                7-Layer Scores
              </h4>
              <ul className="space-y-2">
                {report.layers.map((layer) => (
                  <DimensionCard key={layer.id} item={layer} />
                ))}
              </ul>
            </div>
            <div className="bg-[#141414] border border-[#2A2A2A] p-5">
              <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C] mb-3">
                4-Engine Scores (SEO, AEO, GEO, AIO)
              </h4>
              <ul className="space-y-2">
                {report.engines.map((engine) => (
                  <DimensionCard key={engine.id} item={engine} />
                ))}
              </ul>
            </div>
          </div>

          {topFixes.length > 0 && (
            <div className="bg-[#141414] border border-[#2A2A2A] p-5">
              <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C] mb-3">
                Ranked Fixes
              </h4>
              <ol className="space-y-2">
                {topFixes.map((check) => (
                  <li
                    key={check.id}
                    className="border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-[12px]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#C8A45C]">
                        {PRIORITY_LABEL[check.priority]}
                      </span>
                      <span className="text-white font-semibold">{check.title}</span>
                      <span
                        className={`font-mono text-[10px] uppercase px-2 py-0.5 border ${STATUS_STYLE[check.status]}`}
                      >
                        {STATUS_LABEL[check.status]}
                      </span>
                    </div>
                    <p className="text-[#B0B0B0] mt-1">{check.summary}</p>
                    {check.recommendation && (
                      <p className="text-[#8A8A8A] mt-1">{check.recommendation}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div
            role="region"
            aria-label="Classic audit checks"
            className="bg-[#141414] border border-[#2A2A2A] p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
                All Classic Checks by Category
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "pass", "warn", "fail"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2 py-1 font-mono text-[10px] uppercase border ${
                      statusFilter === st
                        ? "bg-[#C8A45C] text-[#0A0A0A] border-[#C8A45C] font-semibold"
                        : "bg-[#0A0A0A] text-[#8A8A8A] border-[#2A2A2A] hover:text-white"
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2 py-1 font-mono text-[10px] uppercase border border-[#2A2A2A] bg-[#0A0A0A] text-[#C8A45C] hover:border-[#C8A45C]"
                >
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadClassicFile(
                      "classic-audit-report.json",
                      JSON.stringify(report, null, 2),
                      "application/json;charset=utf-8",
                    )
                  }
                  className="px-2 py-1 font-mono text-[10px] uppercase border border-[#2A2A2A] bg-[#0A0A0A] text-[#C8A45C] hover:border-[#C8A45C]"
                >
                  Export JSON
                </button>
              </div>
            </div>
            {CATEGORIES.map((category) => {
              const checks = report.checks.filter(
                (c) =>
                  c.category === category.id &&
                  (statusFilter === "all" || c.status === statusFilter),
              );
              if (!checks.length) return null;
              return (
                <section key={category.id}>
                  <h5 className="text-white text-[14px] font-semibold mb-2">
                    {category.name}{" "}
                    <span className="font-mono text-[11px] text-[#8A8A8A]">
                      ({checks.length} checks · {category.weight}%)
                    </span>
                  </h5>
                  <ul className="space-y-2">
                    {checks.map((check) => (
                      <CheckRow key={check.id} check={check} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
