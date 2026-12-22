/*
 * Usage:
 *   npx tsx scripts/crawl-sites.ts <url1> [url2 ...] [--json] [--ignore-robots]
 *     [--max-pages N] [--max-depth N] [--concurrency N] [--delay-ms N]
 *     [--timeout-ms N] [--max-child-sitemaps N]
 *
 * Self-owned local Node multi-site crawler CLI.
 * No artificial caps by default (owner 3C); respects robots.txt by default (owner 2A).
 */
import { crawlMultipleSites } from "../api/lib/site-crawler";
import type { SiteCrawlOptions } from "../api/lib/enterprise/types";

function parsePositiveInt(flag: string, value: string | undefined, allowZero = false): number {
  const num = Number(value);
  if (!Number.isInteger(num) || (allowZero ? num < 0 : num <= 0)) {
    throw new Error(`Invalid value for ${flag}: ${value ?? "(missing)"}`);
  }
  return num;
}

function parseCliArgs(argv: string[]): { urls: string[]; asJson: boolean; options: SiteCrawlOptions } {
  const urls: string[] = [];
  const options: SiteCrawlOptions = {};
  let asJson = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") {
      asJson = true;
    } else if (arg === "--ignore-robots") {
      options.respectRobotsTxt = false;
    } else if (arg === "--max-pages") {
      options.maxPages = parsePositiveInt(arg, argv[++i]);
    } else if (arg === "--max-depth") {
      options.maxDepth = parsePositiveInt(arg, argv[++i], true);
    } else if (arg === "--concurrency") {
      options.concurrency = parsePositiveInt(arg, argv[++i]);
    } else if (arg === "--delay-ms") {
      options.crawlDelayMs = parsePositiveInt(arg, argv[++i], true);
    } else if (arg === "--timeout-ms") {
      options.timeoutBudgetMs = parsePositiveInt(arg, argv[++i]);
    } else if (arg === "--max-child-sitemaps") {
      options.maxChildSitemaps = parsePositiveInt(arg, argv[++i], true);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: npx tsx scripts/crawl-sites.ts <url1> [url2 ...] [--json] [--ignore-robots] [--max-pages N] [--max-depth N] [--concurrency N] [--delay-ms N] [--timeout-ms N] [--max-child-sitemaps N]",
      );
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      urls.push(arg);
    }
  }

  return { urls, asJson, options };
}

async function main() {
  const { urls, asJson, options } = parseCliArgs(process.argv.slice(2));
  if (urls.length === 0) {
    console.error("At least one public URL is required. Run with --help for usage.");
    process.exit(1);
  }

  const report = await crawlMultipleSites(urls, options);

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(
    `Crawled ${report.sitesRequested} site(s) in ${report.durationMs}ms (${report.sitesCompleted} completed, ${report.sitesFailed} failed):`,
  );
  for (const row of report.comparison) {
    const ar = row.agentReadinessScore === null ? "N/A" : `${row.agentReadinessScore}`;
    console.log(
      `- ${row.origin} | status=${row.status} | pages=${row.pagesCrawled} | score=${row.overallScore} | ent=${row.enterpriseScore} | agent=${ar} | orphans=${row.orphanCount} | broken=${row.brokenLinksCount} | redirects=${row.redirectChainsCount} | avgTTFB=${row.avgTtfbMs}ms`,
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
