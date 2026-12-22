import { describe, expect, it } from "vitest";
import { allSeoAuditChecks, auditHtmlOffline } from "./index";
import { groupsFor, isAllowed, parseRobots } from "./robots";

describe("Classic SEO Audit C0 ReDoS & bounded-work regressions", () => {
  it("detects doctype in linear time on 26+ leading comments without doctype", () => {
    const hostile = `${"<!-- x -->".repeat(26)}<html><head><meta charset="utf-8"><title>Test</title></head><body><h1>Hi</h1></body></html>`;
    const t0 = performance.now();
    const report = auditHtmlOffline({ url: "https://example.com/", html: hostile });
    const elapsedMs = performance.now() - t0;

    // Pre-fix regex took 11,433.37 ms on 26 comments; 500 ms ceiling allows CI noise while catching exponential backtracking.
    expect(elapsedMs).toBeLessThan(500);
    const doctype = report.checks.find((c) => c.id === "doctype");
    expect(doctype?.status).toBe("warn");
  });

  it("passes doctype check when doctype follows 26+ leading comments", () => {
    const ctrl = `${"<!-- x -->".repeat(26)}<!DOCTYPE html><html><head><meta charset="utf-8"><title>Test</title></head><body><h1>Hi</h1></body></html>`;
    const report = auditHtmlOffline({ url: "https://example.com/", html: ctrl });
    const doctype = report.checks.find((c) => c.id === "doctype");
    expect(doctype?.status).toBe("pass");
  });

  it("handles hostile input IDs with trailing backslash and backslash-quote without throwing", () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Form</title></head><body>
      <label for="a\\">First</label><input id="a\\" type="text">
      <label for='b\\"'>Second</label><input id='b\\"' type="text">
    </body></html>`;
    const report = auditHtmlOffline({ url: "https://example.com/", html });
    const labels = report.checks.find((c) => c.id === "labels");
    expect(labels?.status).toBe("pass");
  });

  it("isolates a throwing check group in allSeoAuditChecks without aborting the report", () => {
    const brokenCtx = new Proxy(
      {},
      {
        get() {
          throw new Error("simulated check-group failure");
        },
      },
    );
    const checks = allSeoAuditChecks(brokenCtx as never);
    expect(checks.length).toBe(7);
    expect(checks.every((c) => c.id.endsWith("-error") && c.status === "fail")).toBe(true);
  });

  it("caps robots.txt rules and bounds repeated isAllowed calls", () => {
    const lines = ["User-agent: *"];
    for (let i = 0; i < 5000; i++) {
      lines.push(`Disallow: /private-${i}/`);
    }
    const robots = parseRobots(lines.join("\n"));
    const totalRules = groupsFor(robots, "Googlebot").reduce((sum, g) => sum + g.rules.length, 0);
    expect(totalRules).toBe(2000);

    const t0 = performance.now();
    for (let i = 0; i < 14; i++) {
      expect(isAllowed(robots, `Bot-${i}`, "/private-10/page")).toBe(false);
      expect(isAllowed(robots, `Bot-${i}`, "/public/page")).toBe(true);
    }
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
