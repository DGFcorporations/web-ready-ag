import { describe, expect, it } from "vitest";
import {
  MODEL_REGISTRY,
  canonicalJson,
  computeExpectedCalibrationError,
  runDeterministicMlPipeline,
  sha256Hex,
  verifyByteRepeatability,
  wilsonInterval95,
} from "./deterministic-ml";

describe("Deterministic ML Pipeline (deterministic-ml)", () => {
  it("computes exact FIPS 180-4 SHA-256 digests and canonical JSON ordering in browser-safe TypeScript", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] })).toBe(
      '{"a":[2,{"c":3,"d":4}],"b":1}',
    );
    expect(MODEL_REGISTRY.archetypeHead.artifactSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(MODEL_REGISTRY.upliftHead.artifactSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("enforces Brand Airlock hard gate before feature scoring when commercial advisory and public watchdog directory claims mix", () => {
    const mixedHtml = `<html><body><h1>DGF Corporations Advisory</h1><p>Hire DGF Corporations to boost your Verified Anti-Aging Clinics VAAC directory grade today.</p></body></html>`;
    const res = runDeterministicMlPipeline({
      url: "https://example.com/",
      html: mixedHtml,
      mode: "shadow",
    });
    expect(res.hardGatePassed).toBe(false);
    expect(res.hardGateViolations).toContain("BRAND_AIRLOCK_VIOLATION");
  });

  it("guarantees shadow mode leaves deterministic rule outputs 100% unchanged while logging shadow probabilities and cache hits", () => {
    const clinicHtml = `<!doctype html><html lang="en"><head><title>Naples Longevity Clinic | Peptide & TRT Medical Spa</title></head><body><main><h1>Naples Longevity Medical Clinic</h1><p>Physician-supervised regenerative medicine, peptide therapy, and hormone optimization at 400 Fifth Ave S, Naples, FL 34102. Starting at $295/mo. Call (239) 555-0199.</p><h2>How much does peptide therapy cost?</h2><p>Peptide therapy starts at $295/mo including blood panel diagnostics and physician consultation.</p></main></body></html>`;
    const checks = [
      { id: "ahrefs-non-indexable-inlinks", severity: "error" as const, pillar: "crawlEquity" as const, weight: 3, currentScore: 0 },
      { id: "llm-corpus-completeness", severity: "warning" as const, pillar: "llmAgentIngestion" as const, weight: 2, currentScore: 50 },
      { id: "topsite-conditional-recrawl-headers", severity: "notice" as const, pillar: "crawlEquity" as const, weight: 1, currentScore: 50 },
    ];

    const ruleOff = runDeterministicMlPipeline({
      url: "https://naplesclinic.example.com/",
      html: clinicHtml,
      mode: "off",
      checksToRank: checks,
    });
    const shadowRun = runDeterministicMlPipeline({
      url: "https://naplesclinic.example.com/",
      html: clinicHtml,
      mode: "shadow",
      checksToRank: checks,
    });

    expect(shadowRun.activeArchetype).toBe(ruleOff.activeArchetype);
    expect(shadowRun.activeArchetype).toBe("local_business_medical");
    expect(shadowRun.activeRankedChecks.map((c) => c.id)).toEqual(
      ruleOff.activeRankedChecks.map((c) => c.id),
    );
    expect(shadowRun.shadow).not.toBeNull();
    expect(shadowRun.shadow?.predictedArchetype).toBe("local_business_medical");
    expect(shadowRun.shadow?.topProbability).toBeGreaterThan(0.5);

    // Second identical call hits deterministic SHA-256 LRU cache
    const cachedRun = runDeterministicMlPipeline({
      url: "https://naplesclinic.example.com/",
      html: clinicHtml,
      mode: "shadow",
      checksToRank: checks,
    });
    expect(cachedRun.cacheHit).toBe(true);
    expect(cachedRun.cacheKey).toBe(shadowRun.cacheKey);
  });

  it("abstains and falls back to deterministic rule in live mode when input has ambiguous near-zero signal", () => {
    const emptyHtml = "<html><body><div>Welcome</div></body></html>";
    const liveRun = runDeterministicMlPipeline({
      url: "https://unknown.example.com/",
      html: emptyHtml,
      mode: "live",
    });
    expect(liveRun.shadow?.abstained).toBe(true);
    expect(liveRun.fallbackUsed).toBe(true);
    expect(liveRun.activeArchetype).toBe(liveRun.ruleArchetype);
  });

  it("proves byte-for-byte repeatability and accurate Wilson 95% intervals + ECE calibration", () => {
    const docHtml = `<html><head><title>Cloudflare Workers API Docs</title><link rel="service-desc" href="/openapi.json" /></head><body><main><h1>Authentication API Reference</h1><pre><code>curl -H "Authorization: Bearer TOKEN" https://api.example.com/v1/keys</code></pre><pre><code>npm install @example/sdk</code></pre></main></body></html>`;
    const repeat = verifyByteRepeatability(() => {
      const r = runDeterministicMlPipeline({
        url: "https://docs.example.com/api/auth",
        html: docHtml,
        mode: "shadow",
      });
      return { ...r, latencyUs: 0, cacheHit: false };
    });
    expect(repeat.equal).toBe(true);

    const ci = wilsonInterval95(135, 150);
    expect(ci.n).toBe(150);
    expect(ci.point).toBeCloseTo(0.9, 4);
    expect(ci.lower).toBeGreaterThan(0.84);
    expect(ci.upper).toBeLessThan(0.94);

    const ece = computeExpectedCalibrationError([
      { predictedProb: 0.9, outcome: 1 },
      { predictedProb: 0.9, outcome: 1 },
      { predictedProb: 0.1, outcome: 0 },
    ]);
    expect(ece).toBeLessThan(0.15);
  });
});
