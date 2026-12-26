import { describe, expect, it } from "vitest";
import { enrichSiteForAgents } from "./agent-enrichment";

describe("Agent Backend Enrichment & Top-Site Pattern Synthesizer (agent-enrichment)", () => {
  it("extracts only verified DOM facts, flags missing Google Rich-Result slots without fabricating data, and uplifts parity score to >= 90", () => {
    const rawBrochureHtml = `<!doctype html>
<html lang="en">
<head>
  <title>Austin Longevity & Peptide Clinic</title>
  <meta name="description" content="Physician-led peptide therapy and hormone optimization in Austin, TX starting at $275/mo.">
</head>
<body>
  <div id="root">
    <main>
      <h1>Austin Longevity & Peptide Clinic</h1>
      <p>Austin Longevity & Peptide Clinic delivers physician-supervised regenerative medicine, peptide protocols, and hormone optimization in Austin, TX starting at $275/mo.</p>
      <h2>What is peptide therapy and how does it work?</h2>
      <p>Peptide therapy at Austin Longevity & Peptide Clinic uses bio-identical signaling amino-acid chains prescribed after comprehensive blood biomarker panels in Austin, TX, with transparent monthly memberships starting at $275/mo and zero hidden clinic fees.</p>
      <form action="/book" method="post">
        <label>Email <input type="email" name="email" /></label>
        <button type="submit">Book Consultation</button>
      </form>
    </main>
  </div>
</body>
</html>`;

    const pkg = enrichSiteForAgents({
      url: "https://austinlongevity.example.com/",
      html: rawBrochureHtml,
      targetLocalContextTokens: 4096,
    });

    expect(pkg.archetype.activeArchetype).toBe("local_business_medical");
    // Must flag missing telephone / streetAddress rather than inventing fake 555 numbers
    expect(pkg.missingRequiredFactSlots.some((s) => s.property === "telephone")).toBe(true);
    expect(pkg.artifacts.jsonLdGraph).not.toContain("555-");
    expect(pkg.artifacts.jsonLdGraph).toContain("https://www.wikidata.org/entity/Q16559"); // Austin Q-ID
    expect(pkg.artifacts.jsonLdGraph).not.toContain("Q812"); // Never false Florida Q-ID

    // OWL sameAs purity: Organization/MedicalClinic must NOT have concept Q180711 in sameAs
    const parsedGraph = JSON.parse(pkg.artifacts.jsonLdGraph) as {
      "@graph": Array<Record<string, unknown>>;
    };
    const orgNode = parsedGraph["@graph"].find((n) => n["@type"] === "Organization");
    expect(JSON.stringify(orgNode?.sameAs ?? [])).not.toContain("Q180711");

    // Pre-chunked local-LLM JSONL chunks must fit <= 384 tokens
    const chunks = pkg.artifacts.llmsChunksJsonl
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as { chunkId: string; tokenEstimate: number; text: string });
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.every((c) => c.tokenEstimate > 0 && c.tokenEstimate <= 384)).toBe(true);

    // Enriched preview must achieve a massive measurable uplift over raw brochure HTML
    expect(pkg.parityAfterPreview.overallScore).toBeGreaterThan(pkg.parityBefore.overallScore);
    expect(pkg.parityAfterPreview.overallScore).toBeGreaterThanOrEqual(90);
    expect(pkg.artifacts.edgeMiddlewareTs).toContain("Vary");
    expect(pkg.artifacts.edgeMiddlewareTs).toContain("text/markdown");
    expect(pkg.artifacts.agentCardJson).toContain("llms-chunks.jsonl");
  });
});
