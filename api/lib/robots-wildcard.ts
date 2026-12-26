/**
 * Pure linear O(N * M) two-pointer RFC 9309 robots.txt wildcard matcher.
 *
 * Eliminates catastrophic exponential backtracking (ReDoS) caused by compiling
 * untrusted `*` sequences into `.*` regular expressions.
 */
export function matchRobotsWildcard(rulePattern: string, pathWithQuery: string): boolean {
  const trimmed = rulePattern.trim();
  if (!trimmed) return false;

  const endAnchored = trimmed.endsWith("$");
  const core = endAnchored ? trimmed.slice(0, -1) : `${trimmed}*`;

  // Fast path: plain prefix without wildcards or $-anchor
  if (!endAnchored && !trimmed.includes("*")) {
    return pathWithQuery.startsWith(trimmed);
  }

  // Collapse adjacent `*` wildcards so pointer state is minimal
  let pattern = "";
  for (let i = 0; i < core.length; i += 1) {
    const ch = core[i];
    if (ch === "*" && pattern.endsWith("*")) continue;
    pattern += ch;
  }

  let si = 0;
  let pi = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (si < pathWithQuery.length) {
    if (pi < pattern.length && pattern[pi] === pathWithQuery[si]) {
      pi += 1;
      si += 1;
    } else if (pi < pattern.length && pattern[pi] === "*") {
      starIdx = pi;
      matchIdx = si;
      pi += 1;
    } else if (starIdx !== -1) {
      pi = starIdx + 1;
      matchIdx += 1;
      si = matchIdx;
    } else {
      return false;
    }
  }

  while (pi < pattern.length && pattern[pi] === "*") {
    pi += 1;
  }

  return pi === pattern.length;
}
