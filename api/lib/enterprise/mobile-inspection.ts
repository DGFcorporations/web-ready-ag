/*
 * Dedicated Mobile Inspection & Bot-Parity Engine (12 deterministic checks).
 * Browser-safe, zero external APIs, zero fabricated metrics.
 */

export type MobileCheckStatus = "pass" | "warn" | "fail" | "not_applicable";

export interface MobileCheckResult {
  id: string;
  title: string;
  status: MobileCheckStatus;
  score: number | null;
  measured: string;
  remediation: string;
}

export interface MobileInspectionInput {
  html: string;
  mobileHtml?: string;
  ttfbMs?: number;
  mobileTtfbMs?: number;
}

export interface MobileInspectionReport {
  score: number;
  checks: MobileCheckResult[];
  viewportPresent: boolean;
  htmlBytes: number;
  mobileParityRatio: number | null;
}

const VIEWPORT_RE = /<meta[^>]+name=["']viewport["'][^>]*>/i;
const CONTENT_ATTR_RE = /content=["']([^"']*)["']/i;
const H1_RE = /<h1[\s>]/gi;
const IMG_RE = /<img\b[^>]*>/gi;
const SCRIPT_TAG_RE = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;

function utf8Bytes(s: string): number {
  if (typeof Buffer !== "undefined") return Buffer.byteLength(s, "utf8");
  return new TextEncoder().encode(s).length;
}

export function runMobileInspection(input: MobileInspectionInput): MobileInspectionReport {
  const html = input.html || "";
  const htmlBytes = utf8Bytes(html);
  const vpMatch = html.match(VIEWPORT_RE);
  const vpContent = vpMatch ? (vpMatch[0].match(CONTENT_ATTR_RE)?.[1] ?? "") : "";
  const viewportPresent = Boolean(vpMatch && /width\s*=\s*device-width/i.test(vpContent));

  const disablesZoom =
    /user-scalable\s*=\s*(no|0)/i.test(vpContent) ||
    /maximum-scale\s*=\s*1(\.0)?(\s|,|$)/i.test(vpContent);

  const tinyInlineFonts = (html.match(/font-size\s*:\s*([0-9]|1[01])(\.\d+)?px/gi) || []).length;
  const tapButtonsWithoutSize = (
    html.match(/<(?:a|button)\b[^>]*style=["'][^"']*(?:height|width)\s*:\s*([1-9]|[12]\d|3[0-5])px/gi) || []
  ).length;

  const imgs = html.match(IMG_RE) || [];
  const responsiveImgs = imgs.filter(
    (tag) => /\bsrcset\s*=/i.test(tag) || /max-width\s*:\s*100%/i.test(tag),
  ).length;
  const lazyImgs = imgs.filter((tag) => /loading\s*=\s*["']lazy["']/i.test(tag)).length;

  const blockingScripts: string[] = [];
  let scriptMatch: RegExpExecArray | null;
  SCRIPT_TAG_RE.lastIndex = 0;
  while ((scriptMatch = SCRIPT_TAG_RE.exec(html)) !== null) {
    const tag = scriptMatch[0];
    if (
      /type=["']application\/ld\+json["']/i.test(tag) ||
      /\bdefer\b/i.test(tag) ||
      /\basync\b/i.test(tag) ||
      /type=["']module["']/i.test(tag)
    ) {
      continue;
    }
    blockingScripts.push(tag);
  }

  let mobileParityRatio: number | null = null;
  let mobViewportParity: MobileCheckResult;
  let mobHeadingParity: MobileCheckResult;
  let mobRatioCheck: MobileCheckResult;

  if (typeof input.mobileHtml === "string" && input.mobileHtml.length > 0) {
    const mobBytes = utf8Bytes(input.mobileHtml);
    const maxB = Math.max(htmlBytes, mobBytes, 1);
    const minB = Math.min(htmlBytes, mobBytes);
    mobileParityRatio = Number((minB / maxB).toFixed(3));
    mobRatioCheck = {
      id: "mob-ua-parity-ratio",
      title: "Mobile vs desktop UA HTML parity",
      status: mobileParityRatio >= 0.9 ? "pass" : mobileParityRatio >= 0.7 ? "warn" : "fail",
      score: mobileParityRatio >= 0.9 ? 100 : mobileParityRatio >= 0.7 ? 70 : 25,
      measured: `parity ratio ${mobileParityRatio} (desktop ${htmlBytes} B vs mobile ${mobBytes} B)`,
      remediation: "Serve identical primary HTML and structured data to mobile and desktop user-agents.",
    };
    const mobVp = VIEWPORT_RE.test(input.mobileHtml);
    mobViewportParity = {
      id: "mob-ua-viewport-parity",
      title: "Mobile UA serves viewport meta",
      status: mobVp ? "pass" : "fail",
      score: mobVp ? 100 : 0,
      measured: mobVp ? "viewport meta present on mobile UA" : "viewport meta missing on mobile UA",
      remediation: "Ensure mobile user-agents receive the same <meta name=\"viewport\"> tag.",
    };
    const deskH1 = (html.match(H1_RE) || []).length;
    const mobH1 = (input.mobileHtml.match(H1_RE) || []).length;
    mobHeadingParity = {
      id: "mob-ua-heading-parity",
      title: "Mobile vs desktop H1 parity",
      status: deskH1 === mobH1 && mobH1 >= 1 ? "pass" : mobH1 >= 1 ? "warn" : "fail",
      score: deskH1 === mobH1 && mobH1 >= 1 ? 100 : mobH1 >= 1 ? 65 : 0,
      measured: `desktop H1=${deskH1}, mobile H1=${mobH1}`,
      remediation: "Keep the same semantic H1 heading structure across mobile and desktop responses.",
    };
  } else {
    mobRatioCheck = {
      id: "mob-ua-parity-ratio",
      title: "Mobile vs desktop UA HTML parity",
      status: "not_applicable",
      score: null,
      measured: "not measured (mobile UA HTML not fetched)",
      remediation: "Fetch the page with a mobile User-Agent to compare HTML byte parity.",
    };
    mobViewportParity = {
      id: "mob-ua-viewport-parity",
      title: "Mobile UA serves viewport meta",
      status: "not_applicable",
      score: null,
      measured: "not measured (mobile UA HTML not fetched)",
      remediation: "Fetch the page with a mobile User-Agent to confirm viewport parity.",
    };
    mobHeadingParity = {
      id: "mob-ua-heading-parity",
      title: "Mobile vs desktop H1 parity",
      status: "not_applicable",
      score: null,
      measured: "not measured (mobile UA HTML not fetched)",
      remediation: "Fetch the page with a mobile User-Agent to compare H1 parity.",
    };
  }

  const measuredTtfb = input.mobileTtfbMs ?? input.ttfbMs;
  const ttfbCheck: MobileCheckResult =
    typeof measuredTtfb === "number" && Number.isFinite(measuredTtfb)
      ? {
          id: "mob-cwv-ttfb",
          title: "Mobile TTFB responsiveness",
          status: measuredTtfb <= 600 ? "pass" : measuredTtfb <= 1200 ? "warn" : "fail",
          score: measuredTtfb <= 600 ? 100 : measuredTtfb <= 1200 ? 65 : 25,
          measured: `${Math.round(measuredTtfb)} ms`,
          remediation: "Keep mobile TTFB under 600 ms via edge caching, compression, and fast origin rendering.",
        }
      : {
          id: "mob-cwv-ttfb",
          title: "Mobile TTFB responsiveness",
          status: "not_applicable",
          score: null,
          measured: "not measured",
          remediation: "Measure live response TTFB on the target origin.",
        };

  const checks: MobileCheckResult[] = [
    {
      id: "mob-viewport-meta",
      title: "Responsive viewport meta tag",
      status: viewportPresent ? "pass" : "fail",
      score: viewportPresent ? 100 : 0,
      measured: vpMatch ? vpContent || "present without width=device-width" : "missing",
      remediation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to <head>.',
    },
    {
      id: "mob-viewport-zoom",
      title: "Pinch-zoom accessibility allowed",
      status: !vpMatch ? "warn" : disablesZoom ? "fail" : "pass",
      score: !vpMatch ? 50 : disablesZoom ? 10 : 100,
      measured: disablesZoom ? `zoom restricted (${vpContent})` : "zoom allowed",
      remediation: "Remove user-scalable=no and maximum-scale=1 so mobile users can zoom freely.",
    },
    {
      id: "mob-tap-targets",
      title: "Tap target sizing heuristic",
      status: tapButtonsWithoutSize === 0 ? "pass" : "warn",
      score: tapButtonsWithoutSize === 0 ? 100 : 60,
      measured: `${tapButtonsWithoutSize} undersized inline control(s)`,
      remediation: "Ensure interactive buttons and links have at least 44x44px hit targets on touch screens.",
    },
    {
      id: "mob-font-legibility",
      title: "Mobile font legibility heuristic",
      status: tinyInlineFonts === 0 ? "pass" : "warn",
      score: tinyInlineFonts === 0 ? 100 : 60,
      measured: `${tinyInlineFonts} inline font-size < 12px`,
      remediation: "Use >= 16px body text and avoid sub-12px inline font sizes on mobile.",
    },
    {
      id: "mob-image-responsive",
      title: "Responsive image sizing",
      status: imgs.length === 0 ? "pass" : responsiveImgs >= Math.ceil(imgs.length / 2) ? "pass" : "warn",
      score: imgs.length === 0 ? 100 : responsiveImgs >= Math.ceil(imgs.length / 2) ? 100 : 60,
      measured: `${responsiveImgs}/${imgs.length} images declare srcset or max-width`,
      remediation: "Add srcset/sizes or CSS max-width: 100% to prevent mobile horizontal overflow.",
    },
    {
      id: "mob-lazy-images",
      title: "Mobile image lazy-loading",
      status: imgs.length <= 1 ? "pass" : lazyImgs > 0 ? "pass" : "warn",
      score: imgs.length <= 1 ? 100 : lazyImgs > 0 ? 100 : 65,
      measured: `${lazyImgs}/${imgs.length} images use loading="lazy"`,
      remediation: 'Add loading="lazy" to below-the-fold images to protect mobile LCP and bandwidth.',
    },
    {
      id: "mob-cwv-script-weight",
      title: "Render-blocking script hygiene",
      status: blockingScripts.length === 0 ? "pass" : blockingScripts.length <= 2 ? "warn" : "fail",
      score: blockingScripts.length === 0 ? 100 : blockingScripts.length <= 2 ? 70 : 30,
      measured: `${blockingScripts.length} render-blocking script(s)`,
      remediation: "Use defer, async, or ES modules on non-critical scripts for fast mobile INP/LCP.",
    },
    {
      id: "mob-cwv-html-weight",
      title: "Mobile HTML payload budget",
      status: htmlBytes <= 150_000 ? "pass" : htmlBytes <= 400_000 ? "warn" : "fail",
      score: htmlBytes <= 150_000 ? 100 : htmlBytes <= 400_000 ? 75 : 40,
      measured: `${htmlBytes} bytes`,
      remediation: "Keep initial HTML under 150 KB (compressed) for fast mobile first contentful paint.",
    },
    ttfbCheck,
    mobRatioCheck,
    mobViewportParity,
    mobHeadingParity,
  ];

  // Canonical half-point checkpoint law: pass=100 (1.0 point), warn=50 (0.5 point), fail=0.
  // The heuristic branches above determine status only; unified/mobile rollups never emit
  // continuous partial scores such as 60/65/70/75 on a checkpoint row.
  for (const check of checks) {
    check.score =
      check.status === "not_applicable"
        ? null
        : check.status === "pass"
          ? 100
          : check.status === "warn"
            ? 50
            : 0;
  }

  const scored = checks.filter((c) => c.score !== null && c.status !== "not_applicable");
  const score =
    scored.length > 0
      ? Math.round(scored.reduce((acc, c) => acc + (c.score ?? 0), 0) / scored.length)
      : 0;

  return {
    score,
    checks,
    viewportPresent,
    htmlBytes,
    mobileParityRatio,
  };
}
