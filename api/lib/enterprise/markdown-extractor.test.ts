import { describe, expect, it } from "vitest";
import { extractCleanMarkdown } from "./markdown-extractor";

const RICH_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>WebReady AG Cloud Edge Spec | Example</title>
  <meta name="description" content="Deterministic edge visibility and markdown negotiation specification." />
  <link rel="canonical" href="https://docs.example.com/spec" />
  <script>window.__BIG_NOISE__ = "${"x".repeat(4000)}";</script>
  <style>.nav { color: red; } ${"/* css */ ".repeat(300)}</style>
</head>
<body>
  <nav><a href="/home">Home</a><a href="/login">Login</a></nav>
  <main>
    <h1>WebReady AG Cloud Edge Specification</h1>
    <time datetime="2026-12-23">December 23, 2026</time>
    <p>Visit the <a href="/guide">Agent Guide</a> for deterministic crawl patterns.</p>
    <h2>Pricing &amp; Latency Matrix</h2>
    <table>
      <thead><tr><th>Tier</th><th>Edge TTFB</th><th>Monthly</th></tr></thead>
      <tbody>
        <tr><td>Edge Core</td><td>45 ms</td><td>$0</td></tr>
        <tr><td>Enterprise</td><td>22 ms</td><td>$299</td></tr>
      </tbody>
    </table>
    <h3>Middleware Snippet</h3>
    <pre><code class="language-ts">export const edge = true;</code></pre>
    <ul><li>Zero JS fast path</li><li>Pre-chunked JSONL stream</li></ul>
  </main>
  <footer>Copyright Example Corp</footer>
</body>
</html>`;

describe("Deterministic HTML-to-Clean-Markdown Extractor (markdown-extractor)", () => {
  it("strips scripts/styles/nav/footer, preserves GFM pipe tables and code blocks, and achieves high token savings", () => {
    const res = extractCleanMarkdown({
      url: "https://docs.example.com/spec",
      html: RICH_HTML,
      archetype: "technical_docs",
    });

    expect(res.fullMarkdown).toContain("url: \"https://docs.example.com/spec\"");
    expect(res.fullMarkdown).toContain("archetype: \"technical_docs\"");
    expect(res.markdownBody).toContain("# WebReady AG Cloud Edge Specification");
    expect(res.markdownBody).toContain("[Agent Guide](https://docs.example.com/guide)");
    expect(res.markdownBody).toContain("| Tier | Edge TTFB | Monthly |");
    expect(res.markdownBody).toContain("| Enterprise | 22 ms | $299 |");
    expect(res.markdownBody).toContain("```ts\nexport const edge = true;\n```");
    expect(res.markdownBody).not.toContain("__BIG_NOISE__");
    expect(res.markdownBody).not.toContain("Copyright Example Corp");

    expect(res.metrics.tableCount).toBe(1);
    expect(res.metrics.codeBlockCount).toBe(1);
    expect(res.metrics.headingHierarchyValid).toBe(true);
    expect(res.metrics.tokenSavingsPct).toBeGreaterThanOrEqual(70);
    expect(res.metrics.fits4k).toBe(true);
  });

  it("emits byte-identical <= 384-token pronoun-free JSONL chunks for local LLM engines", () => {
    const longHtml = `<!doctype html><html><body><main><h1>Apex Clinic</h1><h2>Protocols</h2><p>${"Comprehensive regenerative peptide clinical protocol specification with verified pricing and turnaround times. ".repeat(40)}</p></main></body></html>`;
    const run1 = extractCleanMarkdown({ url: "https://clinic.example.com/", html: longHtml });
    const run2 = extractCleanMarkdown({ url: "https://clinic.example.com/", html: longHtml });

    expect(run1.fullMarkdown).toBe(run2.fullMarkdown);
    expect(run1.chunksJsonl).toBe(run2.chunksJsonl);
    expect(run1.chunks.length).toBeGreaterThan(1);
    for (const chunk of run1.chunks) {
      expect(chunk.tokenEstimate).toBeLessThanOrEqual(384);
      expect(chunk.text).toContain("[Entity: Apex Clinic |");
      expect(chunk.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
