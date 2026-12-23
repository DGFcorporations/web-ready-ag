import { useState, type FormEvent } from "react";
import { Globe, Loader2, ShieldAlert } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { MultiSiteCrawlReport, SiteCrawlReport } from "../../../api/lib/site-crawler";
import type { SiteCrawlStatus } from "../../../api/lib/enterprise/types";

export interface SiteCrawlTabProps {
  initialReport?: MultiSiteCrawlReport | null;
}

const STATUS_BADGE: Record<SiteCrawlStatus, string> = {
  complete: "border-[#234524] bg-[#234524]/30 text-green-300",
  partial: "border-[#C8A45C] bg-[#C8A45C]/10 text-[#C8A45C]",
  blocked: "border-red-900 bg-red-950/40 text-red-300",
  unreachable: "border-red-900 bg-red-950/40 text-red-300",
};

function parseOptionalInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function parseUrlsInput(raw: string): string[] {
  return raw
    .split(/[\r\n,]+/)
    .map((u) => u.trim())
    .filter(Boolean);
}

function SiteDiagnosticsCard({ site }: { site: SiteCrawlReport }) {
  return (
    <div className="bg-[#0A0A0A] border border-[#2A2A2A] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono text-[13px] text-white font-semibold">{site.origin}</div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className={`px-2 py-0.5 border uppercase ${STATUS_BADGE[site.status]}`}>
            {site.status}
          </span>
          {site.truncatedReason && (
            <span className="px-2 py-0.5 border border-[#C8A45C]/50 text-[#C8A45C]">
              {site.truncatedReason}
            </span>
          )}
          <span className="text-[#8A8A8A]">
            {site.pagesCrawled} page(s) · {site.requestsMade} reqs · {site.durationMs}ms
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-[12px] text-[#D1D5DB]">
        <div className="bg-[#141414] border border-[#2A2A2A] p-3">
          <div className="font-mono text-[11px] uppercase text-[#C8A45C] mb-1">
            Broken Internal Links ({site.brokenInternalLinks.length})
          </div>
          {site.brokenInternalLinks.length === 0 ? (
            <div className="text-[#8A8A8A]">None detected</div>
          ) : (
            <ul className="space-y-1 font-mono text-[11px]">
              {site.brokenInternalLinks.slice(0, 5).map((b) => (
                <li key={`${b.sourcePath}->${b.targetPath}`}>
                  {b.sourcePath} → {b.targetPath} ({b.status ?? "err"})
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] p-3">
          <div className="font-mono text-[11px] uppercase text-[#C8A45C] mb-1">
            Duplicate Titles ({site.duplicateTitles.length})
          </div>
          {site.duplicateTitles.length === 0 ? (
            <div className="text-[#8A8A8A]">None detected</div>
          ) : (
            <ul className="space-y-1 text-[11px]">
              {site.duplicateTitles.slice(0, 5).map((d) => (
                <li key={d.title}>
                  <span className="text-white">{d.title}</span> ({d.paths.length} pages)
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] p-3">
          <div className="font-mono text-[11px] uppercase text-[#C8A45C] mb-1">
            Canonical Mismatches ({site.canonicalMismatches.length})
          </div>
          {site.canonicalMismatches.length === 0 ? (
            <div className="text-[#8A8A8A]">All 1:1 self-referencing</div>
          ) : (
            <ul className="space-y-1 font-mono text-[11px]">
              {site.canonicalMismatches.slice(0, 5).map((m) => (
                <li key={m.path}>{m.path}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] p-3">
          <div className="font-mono text-[11px] uppercase text-[#C8A45C] mb-1">
            Orphans ({site.linkGraph.orphanPages.length}) &amp; Redirects ({site.redirectChains.length})
          </div>
          {site.linkGraph.orphanPages.length === 0 && site.redirectChains.length === 0 ? (
            <div className="text-[#8A8A8A]">Clean link graph</div>
          ) : (
            <ul className="space-y-1 font-mono text-[11px]">
              {site.linkGraph.orphanPages.slice(0, 3).map((o) => (
                <li key={`orphan-${o}`}>orphan: {o}</li>
              ))}
              {site.redirectChains.slice(0, 3).map((r) => (
                <li key={`redir-${r.path}`}>
                  redir ({r.hops} hop): {r.path}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SiteCrawlTab({ initialReport = null }: SiteCrawlTabProps) {
  const [urlsText, setUrlsText] = useState<string>("https://web-ready.ag/");
  const [respectRobotsTxt, setRespectRobotsTxt] = useState<boolean>(true);
  const [maxPagesInput, setMaxPagesInput] = useState<string>("");
  const [maxDepthInput, setMaxDepthInput] = useState<string>("");
  const [concurrencyInput, setConcurrencyInput] = useState<string>("");
  const [delayMsInput, setDelayMsInput] = useState<string>("");
  const [report, setReport] = useState<MultiSiteCrawlReport | null>(initialReport);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const crawlSitesMutation = trpc.enterprise.crawlSites.useMutation();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const urls = parseUrlsInput(urlsText);
    if (urls.length === 0) {
      setErrorMsg("Enter at least one public https:// URL to crawl.");
      return;
    }

    try {
      const result = await crawlSitesMutation.mutateAsync({
        urls,
        respectRobotsTxt,
        maxPages: parseOptionalInt(maxPagesInput),
        maxDepth: parseOptionalInt(maxDepthInput),
        concurrency: parseOptionalInt(concurrencyInput),
        crawlDelayMs: parseOptionalInt(delayMsInput),
      });
      setReport(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Multi-site crawl failed.";
      setErrorMsg(message);
    }
  };

  return (
    <div className="space-y-6 mb-10">
      <div className="bg-[#141414] border border-[#2A2A2A] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-white text-[20px] font-bold flex items-center gap-2">
              <Globe size={18} className="text-[#C8A45C]" />
              Admin Multi-Site Crawler &amp; Comparison Rollup
            </h3>
            <p className="text-[#8A8A8A] text-[13px] mt-1">
              Self-owned SSRF-guarded BFS crawler with 1-level sitemap index expansion, per-origin 429/503 circuit breaker, and zero artificial caps (admin sign-in required).
            </p>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] px-2.5 py-1 border border-[#C8A45C]/40 bg-[#C8A45C]/10 text-[#C8A45C]">
            Admin Only · Uncapped
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="multi-site-crawl-urls"
              className="block font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A8A8A] mb-2"
            >
              Target URLs (one per line or comma-separated)
            </label>
            <textarea
              id="multi-site-crawl-urls"
              rows={3}
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              placeholder={"https://example.com/\nhttps://competitor.example.com/"}
              className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white p-3 font-mono text-[13px] focus:outline-none focus:border-[#C8A45C]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="crawl-max-pages"
                className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
              >
                Optional Max Pages
              </label>
              <input
                id="crawl-max-pages"
                type="number"
                min={1}
                placeholder="Uncapped"
                value={maxPagesInput}
                onChange={(e) => setMaxPagesInput(e.target.value)}
                className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[12px] focus:outline-none focus:border-[#C8A45C]"
              />
            </div>

            <div>
              <label
                htmlFor="crawl-max-depth"
                className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
              >
                Optional Max Depth
              </label>
              <input
                id="crawl-max-depth"
                type="number"
                min={0}
                placeholder="Uncapped"
                value={maxDepthInput}
                onChange={(e) => setMaxDepthInput(e.target.value)}
                className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[12px] focus:outline-none focus:border-[#C8A45C]"
              />
            </div>

            <div>
              <label
                htmlFor="crawl-concurrency"
                className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
              >
                Concurrency
              </label>
              <input
                id="crawl-concurrency"
                type="number"
                min={1}
                placeholder="Default (5)"
                value={concurrencyInput}
                onChange={(e) => setConcurrencyInput(e.target.value)}
                className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[12px] focus:outline-none focus:border-[#C8A45C]"
              />
            </div>

            <div>
              <label
                htmlFor="crawl-delay-ms"
                className="block font-mono text-[11px] uppercase text-[#8A8A8A] mb-1"
              >
                Batch Delay (ms)
              </label>
              <input
                id="crawl-delay-ms"
                type="number"
                min={0}
                placeholder="Default (100)"
                value={delayMsInput}
                onChange={(e) => setDelayMsInput(e.target.value)}
                className="w-full bg-[#0A0A0A] border border-[#2A2A2A] text-white px-3 py-2 font-mono text-[12px] focus:outline-none focus:border-[#C8A45C]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-[13px] text-[#D1D5DB] cursor-pointer">
              <input
                type="checkbox"
                checked={respectRobotsTxt}
                onChange={(e) => setRespectRobotsTxt(e.target.checked)}
                className="accent-[#C8A45C]"
              />
              Respect robots.txt directives (uncheck only for owned staging audits)
            </label>

            <button
              type="submit"
              disabled={crawlSitesMutation.isPending}
              className="bg-[#C8A45C] text-[#0A0A0A] font-semibold text-[13px] px-6 py-3 hover:bg-[#D4BC7E] transition-colors inline-flex items-center gap-2 disabled:opacity-50"
            >
              {crawlSitesMutation.isPending ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Crawling...
                </>
              ) : (
                "Run Multi-Site Crawl"
              )}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="border border-red-900 bg-red-950/40 text-red-300 px-4 py-3 text-[13px] flex items-center gap-2"
          >
            <ShieldAlert size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {report && (
        <div className="bg-[#141414] border border-[#2A2A2A] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C8A45C]">
                Multi-Site Comparison Rollup
              </h4>
              <p className="text-[#8A8A8A] text-[12px] mt-1">
                {report.sitesRequested} site(s) requested · {report.sitesCompleted} completed ·{" "}
                {report.sitesFailed} failed · {report.durationMs}ms total
              </p>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Multi-Site Crawl Comparison Matrix"
            className="overflow-x-auto border border-[#2A2A2A] focus-visible:outline-2 focus-visible:outline-[#C8A45C]"
          >
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#0A0A0A] border-b border-[#2A2A2A] font-mono text-[11px] uppercase text-[#8A8A8A]">
                  <th scope="col" className="py-2.5 px-3">Origin</th>
                  <th scope="col" className="py-2.5 px-3">Status</th>
                  <th scope="col" className="py-2.5 px-3">Overall</th>
                  <th scope="col" className="py-2.5 px-3">Enterprise</th>
                  <th scope="col" className="py-2.5 px-3">Agent</th>
                  <th scope="col" className="py-2.5 px-3">Pages</th>
                  <th scope="col" className="py-2.5 px-3">Orphans</th>
                  <th scope="col" className="py-2.5 px-3">Broken</th>
                  <th scope="col" className="py-2.5 px-3">Redirects</th>
                  <th scope="col" className="py-2.5 px-3">Avg TTFB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222] text-[#D1D5DB]">
                {report.comparison.map((row) => (
                  <tr key={row.origin}>
                    <td className="py-2 px-3 font-mono text-white">{row.origin}</td>
                    <td className="py-2 px-3 font-mono">
                      <span className={`px-2 py-0.5 border uppercase text-[10px] ${STATUS_BADGE[row.status]}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-white">{row.overallScore}/100</td>
                    <td className="py-2 px-3 font-mono">{row.enterpriseScore}/100</td>
                    <td className="py-2 px-3 font-mono">
                      {row.agentReadinessScore === null ? "N/A" : `${row.agentReadinessScore}/100`}
                    </td>
                    <td className="py-2 px-3 font-mono">{row.pagesCrawled}</td>
                    <td className="py-2 px-3 font-mono">{row.orphanCount}</td>
                    <td className="py-2 px-3 font-mono">{row.brokenLinksCount}</td>
                    <td className="py-2 px-3 font-mono">{row.redirectChainsCount}</td>
                    <td className="py-2 px-3 font-mono">{row.avgTtfbMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            {report.sites.map((site) => (
              <SiteDiagnosticsCard key={site.entryUrl} site={site} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
