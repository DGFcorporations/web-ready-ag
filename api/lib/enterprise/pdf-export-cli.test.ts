import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { renderPdfFromHtml, verifyPdfFile } from "../../../scripts/pdf-export";

describe("CLI PDF export honesty", () => {
  beforeAll(() => mkdir(path.join(process.cwd(), "_agent-scratch"), { recursive: true }));

  it("encodes file URLs and verifies %PDF- output for paths containing #, spaces, %, and ?", async () => {
    const root = await mkdtemp(path.join(process.cwd(), "_agent-scratch/pdf-path-regression-"));
    try {
      const htmlPath = path.join(root, "input# report%.html");
      await writeFile(htmlPath, "<!doctype html><html><head><title>PDF path test</title></head><body><h1>PDF path test</h1></body></html>", "utf8");
      for (const dirName of ["out#hash", "out space", "out%percent", "out?question"]) {
        const outDir = path.join(root, dirName);
        await mkdir(outDir, { recursive: true });
        const pdfPath = path.join(outDir, "client-report.pdf");
        const rendered = await renderPdfFromHtml(htmlPath, pdfPath);
        expect(rendered.error ?? "").toBe("");
        expect(rendered.ok).toBe(true);
        expect(rendered.bytes).toBeGreaterThan(100);
        const verified = await verifyPdfFile(pdfPath);
        expect(verified.ok).toBe(true);
        expect(verified.bytes).toBe(rendered.bytes);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("rejects empty and non-PDF files instead of claiming success", async () => {
    const root = await mkdtemp(path.join(process.cwd(), "_agent-scratch/pdf-verify-negative-"));
    try {
      const emptyPath = path.join(root, "empty.pdf");
      const textPath = path.join(root, "text.pdf");
      await writeFile(emptyPath, "", "utf8");
      await writeFile(textPath, "not a pdf", "utf8");
      expect((await verifyPdfFile(emptyPath)).ok).toBe(false);
      expect((await verifyPdfFile(textPath)).ok).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
