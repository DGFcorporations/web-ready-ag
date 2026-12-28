import type { Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { injectMeta, resolveRouteMeta } from "./html-inject";

type App = Hono<{ Bindings: HttpBindings & { ASSETS?: { fetch: (req: Request) => Promise<Response> } } }>;

type AssetsBinding = { fetch: (req: Request) => Promise<Response> };

export async function serveStaticFiles(app: App) {
  const isCloudflare =
    typeof (globalThis as unknown as { caches?: unknown }).caches !== "undefined" &&
    !(typeof process !== "undefined" && process.versions?.node);

  const readIndexHtml = async (assets?: AssetsBinding): Promise<string> => {
    if (isCloudflare && assets) {
      // Cloudflare Pages: fetch index.html via ASSETS binding
      const assetResponse = await assets.fetch(new Request("https://placeholder/index.html"));
      return assetResponse.text();
    }
    // Node.js: read from filesystem (dynamic import to avoid Cloudflare bundling)
    const fs = (await import("fs")).default;
    const path = (await import("path")).default;
    const distPath = path.resolve(import.meta.dirname, "../dist/public");
    const indexPath = path.resolve(distPath, "index.html");
    return fs.readFileSync(indexPath, "utf-8");
  };

  // Serve SPA HTML documents here, BEFORE static middleware can return the raw
  // index.html for "/" without route meta, JSON-LD, or the pre-rendered body shell.
  app.use("*", async (c, next) => {
    const path = c.req.path;
    const accept = c.req.header("accept") ?? "";
    const isDocumentPath = path === "/" || path === "/index.html";
    const looksLikeHtmlNavigation =
      !/\.[a-zA-Z0-9]+$/.test(path) &&
      (!accept || accept.includes("text/html") || accept.includes("*/*"));
    if (!isDocumentPath && !looksLikeHtmlNavigation) return next();

    const metaPath = path === "/index.html" ? "/" : path;
    const meta = await resolveRouteMeta(metaPath);
    if (!isDocumentPath && !meta) return next();

    const content = await readIndexHtml(c.env.ASSETS as AssetsBinding | undefined);
    return c.html(meta ? injectMeta(content, meta) : content);
  });

  if (!isCloudflare) {
    // Node.js only: dynamic import to avoid bundling Node-only deps on Cloudflare
    const { serveStatic } = await import("@hono/node-server/serve-static");
    app.use("*", serveStatic({ root: "./dist/public" }));
  }

  app.notFound(async (c) => {
    const accept = c.req.header("accept") ?? "";
    if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
      return c.json({ error: "Not Found" }, 404);
    }

    let content = await readIndexHtml(c.env.ASSETS as AssetsBinding | undefined);

    // Server-side meta injection for SPA fallback routes
    const meta = await resolveRouteMeta(c.req.path);
    if (meta) {
      content = injectMeta(content, meta);
    }

    return c.html(content);
  });
}
