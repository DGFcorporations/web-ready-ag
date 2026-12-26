/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), src/server/audit/checks/check.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): relative imports.
 */

import type { CategoryId, CheckResult, Detail } from "../types";

export type CheckInput = Omit<CheckResult, "category">;

/** Returns a helper that stamps checks with their category. */
export function inCategory(category: CategoryId): (check: CheckInput) => CheckResult {
  return (check) => ({ category, ...check });
}

/** A list detail showing the first `max` items and how many were left out. */
export function listDetail(items: string[], max = 15): Detail {
  return {
    kind: "list",
    items: items.slice(0, max),
    more: Math.max(0, items.length - max) || undefined,
  };
}

/** A table detail showing the first `max` rows and how many were left out. */
export function tableDetail(
  columns: string[],
  rows: (string | number)[][],
  max = 15,
): Detail {
  return {
    kind: "table",
    columns,
    rows: rows.slice(0, max),
    more: Math.max(0, rows.length - max) || undefined,
  };
}

export function yesNo(value: boolean): string {
  return value ? "Yes" : "No";
}
