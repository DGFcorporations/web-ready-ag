/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), src/shared/types.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): trimmed to audit types.
 */

/** How a check came out. "info" checks are shown but don't count towards the score. */
export type Status = "pass" | "warn" | "fail" | "info";

/** How much a failing check matters. */
export type Priority = "high" | "medium" | "low";

export type CategoryId =
  | "onpage"
  | "links"
  | "usability"
  | "performance"
  | "social"
  | "security"
  | "ai";

/** The four scoring engines combined in the classic audit overview. */
export type EngineId = "seo" | "aeo" | "geo" | "aio";

/** Structured evidence for a check, rendered by the report's detail blocks. */
export type Detail =
  | { kind: "list"; items: string[]; more?: number }
  | { kind: "table"; columns: string[]; rows: (string | number)[][]; more?: number }
  | { kind: "kv"; items: [string, string][] }
  | { kind: "code"; text: string }
  | { kind: "serp"; title: string; url: string; description: string }
  | { kind: "social"; title: string; description: string; image?: string; site: string }
  | { kind: "screenshots"; items: { label: string; src: string }[] }
  | { kind: "tags"; items: { label: string; tone?: Status }[] }
  | { kind: "metrics"; items: Metric[] };

export interface Metric {
  label: string;
  value: string;
  tone?: Status;
  hint?: string;
}

export interface CheckResult {
  id: string;
  category: CategoryId;
  title: string;
  status: Status;
  /** Scoring weight; 0 for checks that are information only. */
  weight: number;
  priority: Priority;
  /** One line saying what we found. */
  summary: string;
  /** How to fix it, when it isn't passing. */
  recommendation?: string;
  details?: Detail[];
  /** WebReady layer (1–7) this check feeds into. */
  layer?: number;
  /** Engine (SEO, AEO, GEO or AIO) this check feeds into. */
  engine?: EngineId;
  /** Individual check score: 100 pass, 50 warn, 0 fail or info. */
  score?: number;
}

export interface CategoryResult {
  id: CategoryId;
  name: string;
  score: number;
  grade: string;
  counts: Record<Status, number>;
}

/** A rollup score for one of the 7 layers or one of the 4 engines. */
export interface DimensionScoreResult {
  id: string;
  name: string;
  description?: string;
  layerNumber?: number;
  score: number;
  grade: string;
  counts: Record<Status, number>;
  checkCount: number;
}

/** The three component scores that make up the overall classic audit score. */
export interface ScoreBreakdown {
  /** Weighted score across all 74 individual checks. */
  checks: number;
  /** Average of the 7 layer scores. */
  layers: number;
  /** Average of the 4 engine scores (SEO, AEO, GEO, AIO). */
  engines: number;
}

export interface PageSpeedStrategyResult {
  strategy: "mobile" | "desktop";
  performance?: number;
  accessibility?: number;
  bestPractices?: number;
  seo?: number;
  metrics: Metric[];
  /** Real-user data from the Chrome UX Report, when Google has enough of it. */
  field?: Metric[];
  screenshot?: string;
  consoleErrors?: number;
}

export interface PageSpeedResult {
  mobile?: PageSpeedStrategyResult;
  desktop?: PageSpeedStrategyResult;
  error?: string;
}

export interface Technology {
  name: string;
  category: string;
}

export interface AuditOverview {
  title: string;
  description: string;
  favicon?: string;
  statusCode: number;
  responseTimeMs: number;
  loadTimeMs: number;
  pageSizeBytes: number;
  htmlBytes: number;
  requests: number;
  wordCount: number;
  truncated?: boolean;
  serverIp?: string;
  technologies: Technology[];
  topKeywords: { term: string; count: number }[];
}

/** Where an audit was started. */
export type ReportSource = "web" | "embed" | "api" | "cli" | "monitor" | "mcp";

export interface AuditReport {
  id: string;
  version: 1;
  url: string;
  finalUrl: string;
  domain: string;
  createdAt: string;
  durationMs: number;
  score: number;
  grade: string;
  categories: CategoryResult[];
  layers: DimensionScoreResult[];
  engines: DimensionScoreResult[];
  scoreBreakdown: ScoreBreakdown;
  checks: CheckResult[];
  overview: AuditOverview;
  pagespeed?: PageSpeedResult;
  /** Share previews, images and icons. */
  sharing?: SharingReport;
  source: ReportSource;
}

export interface AuditProgress {
  step: string;
  label: string;
  pct: number;
}

export type SharePlatform =
  | "google"
  | "facebook"
  | "x"
  | "linkedin"
  | "slack"
  | "discord"
  | "whatsapp"
  | "imessage"
  | "telegram";

/** An image we downloaded and measured: a share image or an icon. */
export interface ImageAsset {
  url: string;
  status: number | null;
  /** It loaded and is an image we could read. */
  ok: boolean;
  contentType?: string;
  format?: string;
  width?: number;
  height?: number;
  /** Every size inside an .ico file. */
  sizes?: string[];
  bytes?: number;
  error?: string;
}

export type IconKind = "favicon" | "apple-touch-icon" | "manifest" | "mask-icon";

export interface IconAsset extends ImageAsset {
  kind: IconKind;
  /** Where we found it, like `<link rel="icon">` or "Web app manifest". */
  source: string;
  /** The sizes the page declares, which can differ from the real ones. */
  declaredSizes?: string;
  purpose?: string;
}

export type MetaGroup = "Basics" | "Open Graph" | "X" | "Icons and app";

export interface MetaTag {
  group: MetaGroup;
  key: string;
  value: string;
}

export interface PreviewNote {
  tone: Status;
  text: string;
}

/** How a link to the page is likely to look on one platform. */
export interface SharePreview {
  platform: SharePlatform;
  name: string;
  title: string;
  description?: string;
  siteName: string;
  domain: string;
  /** The URL as the platform prints it (a breadcrumb on Google). */
  displayUrl: string;
  image?: string;
  /** A wide image across the card, a small thumbnail, or no image. */
  layout: "large" | "small" | "none";
  /** The favicon or app icon the platform shows next to the site name. */
  icon?: string;
  /** The theme color, which Discord uses for the embed's side bar. */
  accent?: string;
  notes: PreviewNote[];
}

export interface WebManifest {
  url: string;
  ok: boolean;
  error?: string;
  name?: string;
  shortName?: string;
  themeColor?: string;
  backgroundColor?: string;
  display?: string;
  iconSizes: string[];
}

export interface SharingReport {
  previews: SharePreview[];
  icons: IconAsset[];
  ogImage?: ImageAsset;
  twitterImage?: ImageAsset;
  manifest?: WebManifest;
  themeColor?: string;
  /** Every social, icon and app tag on the page, for the tag table. */
  tags: MetaTag[];
}
