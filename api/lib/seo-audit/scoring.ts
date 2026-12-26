/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), src/server/audit/scoring.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): relative imports, added individual check
 * scores plus 7-layer and 4-engine rollups used in the overall score.
 */

import { DIMENSION_ENGINES, DIMENSION_LAYERS, dimensionForCheck } from "./dimensions";
import { CATEGORIES, PRIORITY_RANK, STATUS_VALUE, gradeFor } from "./grades";
import type {
  CategoryResult,
  CheckResult,
  DimensionScoreResult,
  ScoreBreakdown,
  Status,
} from "./types";

function emptyCounts(): Record<Status, number> {
  return { pass: 0, warn: 0, fail: 0, info: 0 };
}

function countsOf(checks: CheckResult[]): Record<Status, number> {
  const counts = emptyCounts();
  checks.forEach((c) => counts[c.status]++);

  return counts;
}

/** Weighted pass share of a check list: pass is 1, warn is 0.5, info is ignored. */
export function scoreChecks(checks: CheckResult[]): number {
  const scored = checks.filter((c) => c.status !== "info" && c.weight > 0);
  const total = scored.reduce((n, c) => n + c.weight, 0);
  const earned = scored.reduce((n, c) => n + c.weight * STATUS_VALUE[c.status], 0);

  return total ? Math.round((earned / total) * 100) : 100;
}

/** The score of one check on its own, from 0 to 100. */
export function individualCheckScore(status: Status): number {
  return Math.round(STATUS_VALUE[status] * 100);
}

/** A category's score is the weighted share of its checks that pass (warnings count half). */
export function scoreCategories(checks: CheckResult[]): CategoryResult[] {
  return CATEGORIES.map((category) => {
    const own = checks.filter((c) => c.category === category.id);
    const score = scoreChecks(own);

    return { id: category.id, name: category.name, score, grade: gradeFor(score), counts: countsOf(own) };
  });
}

/** The overall score weighs each category by how much it matters for search. */
export function overallScore(categories: CategoryResult[]): number {
  let total = 0;
  let earned = 0;
  for (const category of categories) {
    const weight = CATEGORIES.find((c) => c.id === category.id)?.weight ?? 0;
    total += weight;
    earned += weight * category.score;
  }

  return total ? Math.round(earned / total) : 0;
}

function dimensionOf(check: CheckResult) {
  return check.layer != null && check.engine
    ? { layer: check.layer, engine: check.engine }
    : dimensionForCheck(check.id, check.category);
}

function dimensionResult(
  id: string,
  name: string,
  description: string,
  own: CheckResult[],
  layerNumber?: number,
): DimensionScoreResult {
  const score = scoreChecks(own);

  return {
    id,
    name,
    description,
    layerNumber,
    score,
    grade: gradeFor(score),
    counts: countsOf(own),
    checkCount: own.length,
  };
}

/** Scores each of the 7 WebReady layers from the individual checks mapped to it. */
export function scoreLayers(checks: CheckResult[]): DimensionScoreResult[] {
  return DIMENSION_LAYERS.map((layer) =>
    dimensionResult(
      `layer-${layer.layerNumber}`,
      layer.name,
      layer.description,
      checks.filter((c) => dimensionOf(c).layer === layer.layerNumber),
      layer.layerNumber,
    ),
  );
}

/** Scores each of the 4 engines (SEO, AEO, GEO, AIO) from the checks mapped to it. */
export function scoreEngines(checks: CheckResult[]): DimensionScoreResult[] {
  return DIMENSION_ENGINES.map((engine) =>
    dimensionResult(
      engine.id,
      engine.name,
      engine.description,
      checks.filter((c) => dimensionOf(c).engine === engine.id),
    ),
  );
}

function average(values: number[]): number {
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 100;
}

/** Only dimensions that have checks count, so an empty dimension can't inflate the score. */
function activeAverage(dimensions: DimensionScoreResult[]): number {
  return average(dimensions.filter((d) => d.checkCount > 0).map((d) => d.score));
}

export interface CombinedScore {
  score: number;
  grade: string;
  breakdown: ScoreBreakdown;
  layers: DimensionScoreResult[];
  engines: DimensionScoreResult[];
}

/**
 * Overall classic audit score. It combines the weighted score of all individual
 * checks, the average of the 7 layer scores and the average of the 4 engine scores,
 * each view weighted equally.
 */
export function combinedScore(checks: CheckResult[]): CombinedScore {
  const layers = scoreLayers(checks);
  const engines = scoreEngines(checks);
  const breakdown: ScoreBreakdown = {
    checks: overallScore(scoreCategories(checks)),
    layers: activeAverage(layers),
    engines: activeAverage(engines),
  };
  const score = Math.round((breakdown.checks + breakdown.layers + breakdown.engines) / 3);

  return { score, grade: gradeFor(score), breakdown, layers, engines };
}

/** Checks that need attention, most important first. */
export function recommendations(checks: CheckResult[]): CheckResult[] {
  return checks
    .filter((c) => c.status === "fail" || c.status === "warn")
    .sort(
      (a, b) =>
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        STATUS_VALUE[a.status] - STATUS_VALUE[b.status] ||
        b.weight - a.weight,
    );
}
