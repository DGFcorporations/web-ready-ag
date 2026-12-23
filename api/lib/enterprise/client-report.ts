/*
 * Standalone Interactive Client Report (HTML + @media print PDF) & Per-Site SQL Export.
 * Zero external paid APIs, zero npm dependencies, mobile-responsive by default.
 */
import type { AgentEnrichmentPackage } from "./agent-enrichment";
import { GLOBAL_BENCHMARK_EXCLUDED, GLOBAL_BENCHMARKS_FETCHED_AT } from "./global-benchmarks";

function escHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sqlStr(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  return `'${String(v).replace(/'/g, "''").replace(/\\/g, "\\\\").replace(/\0/g, "")}'`;
}

function sqlNum(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "NULL";
  return String(v);
}

function badgeColor(status: string): string {
  if (status === "pass") return "#16a34a";
  if (status === "warn") return "#ca8a04";
  if (status === "fail") return "#dc2626";
  return "#64748b";
}

function fmtDelta(d: number | null): string {
  if (d === null || !Number.isFinite(d)) return "not measured";
  return d > 0 ? `+${d}` : String(d);
}

export function generatePerSiteSql(pkg: AgentEnrichmentPackage, generatedAt = new Date().toISOString()): string {
  const g = pkg.unifiedGraphBefore;
  const siteUrl = g.url;
  const lines: string[] = [
    `-- WebReady-AG Per-Site Audit Result SQL`,
    `-- Target URL: ${siteUrl}`,
    `-- Generated: ${generatedAt}`,
    `-- Unified Checkpoints: ${g.totalCheckpoints} | Score: ${g.overallScore}/100 (${g.grade})`,
    `-- Benchmarks Fetched: ${GLOBAL_BENCHMARKS_FETCHED_AT} (Cleveland Clinic + Cloudflare + Vercel + Stripe)`,
    ``,
    `CREATE TABLE IF NOT EXISTS wra_site_audits (`,
    `  audit_id VARCHAR(64) PRIMARY KEY,`,
    `  site_url TEXT NOT NULL,`,
    `  generated_at VARCHAR(40) NOT NULL,`,
    `  archetype VARCHAR(64) NOT NULL,`,
    `  total_checkpoints INT NOT NULL,`,
    `  overall_score INT NOT NULL,`,
    `  grade VARCHAR(4) NOT NULL,`,
    `  mobile_score INT NOT NULL,`,
    `  mobile_parity_ratio DECIMAL(6,3),`,
    `  graph_sha256 VARCHAR(64) NOT NULL`,
    `);`,
    ``,
    `CREATE TABLE IF NOT EXISTS wra_layer_scores (`,
    `  audit_id VARCHAR(64) NOT NULL,`,
    `  layer_id INT NOT NULL,`,
    `  layer_name VARCHAR(120) NOT NULL,`,
    `  score INT NOT NULL,`,
    `  grade VARCHAR(4) NOT NULL,`,
    `  passed INT NOT NULL,`,
    `  warn INT NOT NULL,`,
    `  fail INT NOT NULL`,
    `);`,
    ``,
    `CREATE TABLE IF NOT EXISTS wra_engine_scores (`,
    `  audit_id VARCHAR(64) NOT NULL,`,
    `  engine VARCHAR(16) NOT NULL,`,
    `  score INT NOT NULL,`,
    `  grade VARCHAR(4) NOT NULL,`,
    `  benchmark_target INT NOT NULL,`,
    `  gap_to_target INT NOT NULL`,
    `);`,
    ``,
    `CREATE TABLE IF NOT EXISTS wra_benchmark_deltas (`,
    `  audit_id VARCHAR(64) NOT NULL,`,
    `  benchmark_id VARCHAR(40) NOT NULL,`,
    `  benchmark_name VARCHAR(80) NOT NULL,`,
    `  benchmark_role VARCHAR(24) NOT NULL,`,
    `  fetched_at VARCHAR(40) NOT NULL,`,
    `  benchmark_score INT NOT NULL,`,
    `  client_score INT NOT NULL,`,
    `  score_delta INT NOT NULL,`,
    `  seo_delta INT NOT NULL,`,
    `  aeo_delta INT NOT NULL,`,
    `  geo_delta INT NOT NULL,`,
    `  aio_delta INT NOT NULL,`,
    `  mobile_parity_delta DECIMAL(6,3),`,
    `  ttfb_delta_ms INT`,
    `);`,
    ``,
    `CREATE TABLE IF NOT EXISTS wra_checkpoints (`,
    `  audit_id VARCHAR(64) NOT NULL,`,
    `  step_order INT NOT NULL,`,
    `  checkpoint_id VARCHAR(120) NOT NULL,`,
    `  suite VARCHAR(40) NOT NULL,`,
    `  source_benchmark VARCHAR(40) NOT NULL,`,
    `  layer_id INT NOT NULL,`,
    `  primary_engine VARCHAR(16) NOT NULL,`,
    `  status VARCHAR(20) NOT NULL,`,
    `  score INT,`,
    `  weight INT NOT NULL,`,
    `  priority VARCHAR(16) NOT NULL,`,
    `  measured_value TEXT,`,
    `  deterministic_goal TEXT,`,
    `  artifact_target VARCHAR(80)`,
    `);`,
    ``,
  ];

  const auditId = g.graphFingerprintSha256.slice(0, 16);
  lines.push(
    `INSERT INTO wra_site_audits (audit_id, site_url, generated_at, archetype, total_checkpoints, overall_score, grade, mobile_score, mobile_parity_ratio, graph_sha256) VALUES (${sqlStr(auditId)}, ${sqlStr(siteUrl)}, ${sqlStr(generatedAt)}, ${sqlStr(pkg.archetype.activeArchetype)}, ${sqlNum(g.totalCheckpoints)}, ${sqlNum(g.overallScore)}, ${sqlStr(g.grade)}, ${sqlNum(g.mobileReport.score)}, ${sqlNum(g.mobileReport.mobileParityRatio)}, ${sqlStr(g.graphFingerprintSha256)});`,
    ``,
  );

  for (const l of g.layerBenchmarks) {
    lines.push(
      `INSERT INTO wra_layer_scores (audit_id, layer_id, layer_name, score, grade, passed, warn, fail) VALUES (${sqlStr(auditId)}, ${sqlNum(l.layerId)}, ${sqlStr(l.name)}, ${sqlNum(l.score)}, ${sqlStr(l.grade)}, ${sqlNum(l.passed)}, ${sqlNum(l.warn)}, ${sqlNum(l.fail)});`,
    );
  }
  lines.push(``);

  for (const eng of ["seo", "aeo", "geo", "aio"] as const) {
    const e = g.engineBenchmarks[eng];
    lines.push(
      `INSERT INTO wra_engine_scores (audit_id, engine, score, grade, benchmark_target, gap_to_target) VALUES (${sqlStr(auditId)}, ${sqlStr(eng)}, ${sqlNum(e.score)}, ${sqlStr(e.grade)}, ${sqlNum(e.benchmarkTarget)}, ${sqlNum(e.gapToTarget)});`,
    );
  }
  lines.push(``);

  for (const b of g.benchmarkDeltas) {
    lines.push(
      `INSERT INTO wra_benchmark_deltas (audit_id, benchmark_id, benchmark_name, benchmark_role, fetched_at, benchmark_score, client_score, score_delta, seo_delta, aeo_delta, geo_delta, aio_delta, mobile_parity_delta, ttfb_delta_ms) VALUES (${sqlStr(auditId)}, ${sqlStr(b.id)}, ${sqlStr(b.name)}, ${sqlStr(b.role)}, ${sqlStr(b.fetchedAt)}, ${sqlNum(b.benchmarkScore)}, ${sqlNum(b.clientScore)}, ${sqlNum(b.scoreDelta)}, ${sqlNum(b.seoDelta)}, ${sqlNum(b.aeoDelta)}, ${sqlNum(b.geoDelta)}, ${sqlNum(b.aioDelta)}, ${sqlNum(b.mobileParityDelta)}, ${sqlNum(b.ttfbDeltaMs)});`,
    );
  }
  lines.push(``);

  for (const r of g.rows) {
    lines.push(
      `INSERT INTO wra_checkpoints (audit_id, step_order, checkpoint_id, suite, source_benchmark, layer_id, primary_engine, status, score, weight, priority, measured_value, deterministic_goal, artifact_target) VALUES (${sqlStr(auditId)}, ${sqlNum(r.step_order)}, ${sqlStr(r.checkpoint_id)}, ${sqlStr(r.suite)}, ${sqlStr(r.source_benchmark)}, ${sqlNum(r.layer_id)}, ${sqlStr(r.primary_engine)}, ${sqlStr(r.status)}, ${sqlNum(r.score)}, ${sqlNum(r.weight)}, ${sqlStr(r.priority)}, ${sqlStr(r.measured_value)}, ${sqlStr(r.deterministic_goal)}, ${sqlStr(r.artifact_target)});`,
    );
  }

  return `${lines.join("\n")}\n`;
}

export function renderClientReportHtml(pkg: AgentEnrichmentPackage, generatedAt = new Date().toISOString()): string {
  const g = pkg.unifiedGraphBefore;
  const gAfter = pkg.unifiedGraphAfterPreview;
  const passCount = g.rows.filter((r) => r.status === "pass").length;
  const warnCount = g.rows.filter((r) => r.status === "warn").length;
  const failCount = g.rows.filter((r) => r.status === "fail").length;
  const naCount = g.rows.filter((r) => r.status === "not_applicable").length;

  const engineCards = (["seo", "aeo", "geo", "aio"] as const)
    .map((eng) => {
      const e = g.engineBenchmarks[eng];
      return `<div class="card">
        <div class="label">${escHtml(eng.toUpperCase())}</div>
        <div class="big">${escHtml(e.score)}<span class="muted">/100 (${escHtml(e.grade)})</span></div>
        <div class="bar"><div class="fill" style="width:${Math.max(0, Math.min(100, e.score))}%"></div></div>
        <div class="sub">${escHtml(e.passed)} pass · ${escHtml(e.warn)} warn · ${escHtml(e.fail)} fail</div>
      </div>`;
    })
    .join("\n");

  const layerRows = g.layerBenchmarks
    .map(
      (l) => `<tr>
        <td>L${escHtml(l.layerId)}</td>
        <td>${escHtml(l.name)}</td>
        <td><strong>${escHtml(l.score)}/100</strong> (${escHtml(l.grade)})</td>
        <td>${escHtml(l.passed)}</td>
        <td>${escHtml(l.warn)}</td>
        <td>${escHtml(l.fail)}</td>
      </tr>`,
    )
    .join("\n");

  const benchmarkRows = g.benchmarkDeltas
    .map(
      (b) => `<tr>
        <td><strong>${escHtml(b.name)}</strong><div class="sub">${escHtml(b.role === "anchor" ? "Anchor benchmark" : "Top 3 global AI-ready")} · ${escHtml(b.fetchedAt.slice(0, 10))}</div></td>
        <td>${escHtml(b.benchmarkScore)}/100</td>
        <td>${escHtml(b.clientScore)}/100</td>
        <td style="color:${b.scoreDelta >= 0 ? "#16a34a" : "#dc2626"};font-weight:700">${escHtml(fmtDelta(b.scoreDelta))}</td>
        <td>SEO ${escHtml(fmtDelta(b.seoDelta))} · AEO ${escHtml(fmtDelta(b.aeoDelta))} · GEO ${escHtml(fmtDelta(b.geoDelta))} · AIO ${escHtml(fmtDelta(b.aioDelta))}</td>
        <td>${escHtml(fmtDelta(b.mobileParityDelta))}</td>
      </tr>`,
    )
    .join("\n");

  const mobileRows = g.mobileReport.checks
    .map(
      (c) => `<tr>
        <td><code>${escHtml(c.id)}</code></td>
        <td>${escHtml(c.title)}</td>
        <td><span class="pill" style="background:${badgeColor(c.status)}">${escHtml(c.status)}</span></td>
        <td>${escHtml(c.measured)}</td>
      </tr>`,
    )
    .join("\n");

  const checkpointCards = g.rows
    .map(
      (r) => `<details class="cp" data-status="${escHtml(r.status)}" data-engine="${escHtml(r.primary_engine)}" data-search="${escHtml(`${r.checkpoint_id} ${r.suite} ${r.layer_name} ${r.measured_value}`.toLowerCase())}">
        <summary>
          <span class="pill" style="background:${badgeColor(r.status)}">${escHtml(r.status)}</span>
          <span class="cp-id">${escHtml(r.step_order)}. ${escHtml(r.checkpoint_id)}</span>
          <span class="cp-meta">${escHtml(r.primary_engine.toUpperCase())} · L${escHtml(r.layer_id)} · ${r.score === null ? "n/a" : `${r.score}/100`}</span>
        </summary>
        <div class="cp-body">
          <p><strong>Suite:</strong> ${escHtml(r.suite)} (${escHtml(r.source_benchmark)})</p>
          <p><strong>Measured:</strong> ${escHtml(r.measured_value)}</p>
          <p><strong>Deterministic Goal:</strong> ${escHtml(r.deterministic_goal)}</p>
          <p><strong>Artifact Target:</strong> <code>${escHtml(r.artifact_target)}</code></p>
        </div>
      </details>`,
    )
    .join("\n");

  const excludedNote = GLOBAL_BENCHMARK_EXCLUDED.map(
    (ex) => `${ex.name} (${ex.url}): ${ex.reason}`,
  ).join(" | ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>WebReady-AG ${escHtml(g.totalCheckpoints)}-Point Report — ${escHtml(g.url)}</title>
<style>
  :root{--bg:#090a0f;--panel:#12151e;--border:#252a38;--text:#eef1f6;--muted:#9aa3b2;--accent:#d4af37}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.45;padding:16px}
  .wrap{max-width:1180px;margin:0 auto}
  .hero{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:20px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px}
  .score-box{background:#181c28;border:1px solid var(--accent);border-radius:10px;padding:12px 20px;text-align:center;min-width:140px}
  .score-num{font-size:34px;font-weight:800;color:var(--accent)}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:16px 0}
  .card{background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:14px}
  .label{font-size:12px;text-transform:uppercase;color:var(--muted);letter-spacing:.05em}
  .big{font-size:22px;font-weight:700;margin:4px 0}
  .muted{color:var(--muted);font-size:13px;font-weight:400}
  .sub{color:var(--muted);font-size:12px}
  .bar{height:6px;background:#232836;border-radius:999px;overflow:hidden;margin:8px 0}
  .fill{height:100%;background:var(--accent)}
  h2{margin:24px 0 10px;font-size:18px;border-bottom:1px solid var(--border);padding-bottom:6px}
  .table-wrap{overflow-x:auto;background:var(--panel);border:1px solid var(--border);border-radius:10px}
  table{width:100%;border-collapse:collapse;font-size:13px;min-width:560px}
  th,td{padding:10px 12px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
  th{color:var(--muted);font-weight:600;background:#0f121a}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;color:#fff;font-size:11px;font-weight:700;text-transform:uppercase}
  .filters{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0;align-items:center}
  button.btn{background:#181c28;color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 12px;font-size:13px;cursor:pointer}
  button.btn.active{border-color:var(--accent);color:var(--accent)}
  input.search{flex:1;min-width:180px;background:#12151e;color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 10px;font-size:13px}
  details.cp{background:var(--panel);border:1px solid var(--border);border-radius:8px;margin-bottom:8px;padding:8px 12px}
  summary{cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px}
  .cp-id{font-weight:600}
  .cp-meta{margin-left:auto;color:var(--muted);font-size:12px}
  .cp-body{margin-top:8px;padding-top:8px;border-top:1px solid var(--border);font-size:12px;color:#d6dce6}
  .cp-body p{margin:4px 0}
  code{background:#1b2030;padding:1px 5px;border-radius:4px;font-size:12px}
  @media (max-width:640px){body{padding:10px}.hero{padding:14px}.cp-meta{margin-left:0;width:100%}}
  @media print{
    body{background:#fff;color:#111;padding:0}
    .hero,.card,.table-wrap,details.cp{background:#fff;border-color:#ccc;color:#111}
    .no-print{display:none !important}
    .score-num{color:#111}
    .fill{background:#333}
    th{background:#f3f4f6;color:#111}
    .cp-body,.muted,.sub,.label{color:#333}
    details.cp{break-inside:avoid}
  }
</style>
</head>
<body>
<div class="wrap">
  <section class="hero">
    <div>
      <div class="label">WebReady-AG Unified ${escHtml(g.totalCheckpoints)}-Point Inspection</div>
      <h1 style="margin:4px 0 6px;font-size:22px">${escHtml(g.url)}</h1>
      <div class="sub">Generated ${escHtml(generatedAt)} · Archetype: ${escHtml(pkg.archetype.activeArchetype)} · ${passCount} pass / ${warnCount} warn / ${failCount} fail / ${naCount} n/a</div>
      <div class="no-print" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px">
        <button class="btn active" onclick="window.print()">Print / Save PDF</button>
      </div>
    </div>
    <div class="score-box">
      <div class="label">Current Score</div>
      <div class="score-num">${escHtml(g.overallScore)}/100</div>
      <div style="font-weight:700">Grade ${escHtml(g.grade)}</div>
      <div class="sub">Preview: ${escHtml(gAfter.overallScore)}/100 (${escHtml(gAfter.grade)})</div>
    </div>
  </section>

  <h2>4-Engine Alignment (SEO / AEO / GEO / AIO)</h2>
  <div class="grid">${engineCards}</div>

  <h2>Global AI-Ready Benchmark Comparison (Cleveland Clinic + Top 3)</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Benchmark</th><th>Ref Score</th><th>Site Score</th><th>Delta</th><th>Engine Deltas</th><th>Mobile Parity Delta</th></tr></thead>
      <tbody>${benchmarkRows}</tbody>
    </table>
  </div>
  <p class="sub" style="margin-top:6px">Baselines measured live via plain public HTTP GETs (${escHtml(GLOBAL_BENCHMARKS_FETCHED_AT)}). Zero paid APIs. Excluded candidate: ${escHtml(excludedNote)}</p>

  <h2>7-Layer Summary</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Layer</th><th>Name</th><th>Score</th><th>Pass</th><th>Warn</th><th>Fail</th></tr></thead>
      <tbody>${layerRows}</tbody>
    </table>
  </div>

  <h2>Mobile Inspection (Score: ${escHtml(g.mobileReport.score)}/100)</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Check ID</th><th>Inspection</th><th>Status</th><th>Measured</th></tr></thead>
      <tbody>${mobileRows}</tbody>
    </table>
  </div>

  <h2>All ${escHtml(g.totalCheckpoints)} Checkpoints (Interactive Filters)</h2>
  <div class="filters no-print">
    <button class="btn active" data-filter="all">All (${g.rows.length})</button>
    <button class="btn" data-filter="pass">Pass (${passCount})</button>
    <button class="btn" data-filter="warn">Warn (${warnCount})</button>
    <button class="btn" data-filter="fail">Fail (${failCount})</button>
    <button class="btn" data-filter="not_applicable">N/A (${naCount})</button>
    <input class="search" id="cp-search" type="search" placeholder="Search checkpoint id, suite, or evidence..." />
  </div>
  <div id="cp-list">${checkpointCards}</div>
</div>
<script>
(function(){
  var active = "all";
  var search = document.getElementById("cp-search");
  var buttons = document.querySelectorAll("[data-filter]");
  var items = document.querySelectorAll("details.cp");
  function apply(){
    var q = (search && search.value || "").toLowerCase().trim();
    for (var i = 0; i < items.length; i++){
      var el = items[i];
      var st = el.getAttribute("data-status");
      var hay = el.getAttribute("data-search") || "";
      var show = (active === "all" || st === active) && (!q || hay.indexOf(q) !== -1);
      el.style.display = show ? "" : "none";
    }
  }
  for (var i = 0; i < buttons.length; i++){
    buttons[i].addEventListener("click", function(){
      for (var j = 0; j < buttons.length; j++) buttons[j].classList.remove("active");
      this.classList.add("active");
      active = this.getAttribute("data-filter") || "all";
      apply();
    });
  }
  if (search) search.addEventListener("input", apply);
})();
</script>
</body>
</html>
`;
}
