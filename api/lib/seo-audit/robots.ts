/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), src/server/audit/robots.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): none.
 */

import { matchRobotsWildcard } from "../robots-wildcard";

export interface RobotsGroup {
  agents: string[];
  rules: { allow: boolean; path: string }[];
}

export interface RobotsTxt {
  groups: RobotsGroup[];
  sitemaps: string[];
}

const MAX_ROBOTS_RULES = 2000;

/** Parses robots.txt into groups of user agents and their allow/disallow rules. */
export function parseRobots(raw: string): RobotsTxt {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  let totalRules = 0;

  for (const line of raw.split(/\r?\n/)) {
    const clean = line.replace(/#.*$/, "").trim();
    const colon = clean.indexOf(":");
    if (!clean || colon === -1) continue;
    const key = clean.slice(0, colon).trim().toLowerCase();
    const value = clean.slice(colon + 1).trim();

    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") sitemaps.push(value);
    // An empty Disallow allows everything, so it adds no rule.
    else if ((key === "allow" || key === "disallow") && current && value) {
      if (totalRules < MAX_ROBOTS_RULES) {
        current.rules.push({ allow: key === "allow", path: value });
        totalRules++;
      }
    }
  }

  return { groups, sitemaps };
}

function matchesAgent(groupAgent: string, token: string): boolean {
  return groupAgent !== "*" && (token === groupAgent || token.startsWith(groupAgent));
}

/** The groups that apply to a crawler, falling back to the `*` group. */
export function groupsFor(robots: RobotsTxt, agent: string): RobotsGroup[] {
  const token = agent.toLowerCase();
  const specific = robots.groups.filter((g) => g.agents.some((a) => matchesAgent(a, token)));
  if (specific.length) return specific;

  return robots.groups.filter((g) => g.agents.includes("*"));
}

/** Google's rule: the longest matching path wins, and Allow wins a tie. */
export function isAllowed(robots: RobotsTxt, agent: string, pathWithQuery: string): boolean {
  const rules = groupsFor(robots, agent).flatMap((g) => g.rules);
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of rules) {
    const matched = matchRobotsWildcard(rule.path, pathWithQuery);
    if (!matched) continue;
    const length = rule.path.length;
    if (!best || length > best.length || (length === best.length && rule.allow)) {
      best = { allow: rule.allow, length };
    }
  }

  return best ? best.allow : true;
}

/** True when robots.txt has a group of its own for this crawler. */
export function mentionsAgent(robots: RobotsTxt, agent: string): boolean {
  const token = agent.toLowerCase();

  return robots.groups.some((g) => g.agents.some((a) => matchesAgent(a, token)));
}
