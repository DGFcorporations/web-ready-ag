import { describe, expect, it } from "vitest";
import { matchRobotsWildcard } from "./robots-wildcard";
import { isAllowed, parseRobots } from "./seo-audit/robots";
import { isPathDisallowedByRobots } from "./site-crawler";

describe("matchRobotsWildcard — linear O(N*M) RFC 9309 wildcard matcher", () => {
  it("matches prefix, wildcard, and $-anchored RFC 9309 rules accurately", () => {
    expect(matchRobotsWildcard("/admin", "/admin/settings")).toBe(true);
    expect(matchRobotsWildcard("/admin$", "/admin")).toBe(true);
    expect(matchRobotsWildcard("/admin$", "/admin/settings")).toBe(false);
    expect(matchRobotsWildcard("/*?q=*", "/search?q=peptide")).toBe(true);
    expect(matchRobotsWildcard("/*.pdf$", "/docs/guide.pdf")).toBe(true);
    expect(matchRobotsWildcard("/*.pdf$", "/docs/guide.pdf?dl=1")).toBe(false);
  });

  it("evaluates 24-wildcard adversarial ReDoS patterns in < 25ms across all robots evaluators", () => {
    const hostileRule = "/" + "a*".repeat(24) + "b$";
    const nonMatchingPath = "/" + "a".repeat(80) + "c";
    const robotsTxt = `User-agent: *\nDisallow: ${hostileRule}\n`;

    const t0 = performance.now();
    expect(matchRobotsWildcard(hostileRule, nonMatchingPath)).toBe(false);
    const parsed = parseRobots(robotsTxt);
    expect(isAllowed(parsed, "Googlebot", nonMatchingPath)).toBe(true);
    expect(isPathDisallowedByRobots(robotsTxt, nonMatchingPath)).toBe(false);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(25);
  });
});
