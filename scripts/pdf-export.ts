import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function findBrowserBinary(): Promise<string | null> {
  for (const bin of ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"]) {
    try {
      await access(bin);
      return bin;
    } catch {
      continue;
    }
  }
  return null;
}

export async function verifyPdfFile(pdfPath: string): Promise<{ ok: boolean; bytes: number; error?: string }> {
  try {
    const buf = await readFile(pdfPath);
    if (buf.length === 0) return { ok: false, bytes: 0, error: "PDF exists but is empty." };
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return { ok: false, bytes: buf.length, error: "PDF exists but does not start with %PDF- magic bytes." };
    }
    return { ok: true, bytes: buf.length };
  } catch (err) {
    return { ok: false, bytes: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function renderPdfFromHtml(htmlPath: string, pdfPath: string): Promise<{ ok: boolean; browser?: string; bytes?: number; error?: string }> {
  const browser = await findBrowserBinary();
  if (!browser) {
    return { ok: false, error: "No installed chromium/google-chrome binary found." };
  }
  try {
    await execFileAsync(
      browser,
      [
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        `--print-to-pdf=${pdfPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { timeout: 30_000 },
    );
    const verification = await verifyPdfFile(pdfPath);
    if (!verification.ok) {
      return {
        ok: false,
        browser,
        bytes: verification.bytes,
        error: `Chromium exited but PDF verification failed: ${verification.error}`,
      };
    }
    return { ok: true, browser, bytes: verification.bytes };
  } catch (err) {
    return { ok: false, browser, error: err instanceof Error ? err.message : String(err) };
  }
}
