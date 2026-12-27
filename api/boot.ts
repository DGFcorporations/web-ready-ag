import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import { aeoRouter } from "./routers/aeo";
import { buildAeoPayload, buildAeoMarkdownPayload } from "./lib/aeo-payload";
import { createNegotiationMiddleware } from "./lib/content-negotiation";
import { securityHeaders } from "./lib/headers";

const app = new Hono<{ Bindings: HttpBindings & { ASSETS?: { fetch: (req: Request) => Promise<Response> } } }>();

// Security headers and payload size bounds on all responses (including /api/titan-audit)
app.use("*", securityHeaders);
app.use(bodyLimit({ maxSize: 10 * 1024 * 1024 }));

// Strict privacy & non-indexation lock on private client portal routes and APIs
app.use("/portal*", async (c, next) => {
  await next();
  c.header("X-Robots-Tag", "noindex, nofollow, noarchive");
  c.header("Cache-Control", "private, no-store");
});
app.use("/api/trpc/clientPortal*", async (c, next) => {
  await next();
  c.header("X-Robots-Tag", "noindex, nofollow, noarchive");
  c.header("Cache-Control", "private, no-store");
});

// Mount Dynamic AEO Routes (sitemap.xml, llms.txt, llms-full.txt, llms-chunks.jsonl, ai.txt, /.well-known/agent.json, /api/titan-audit)
app.route("/", aeoRouter);
app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

// AEO Content Negotiation (Accept header only; User-Agent is NOT used):
// - `Accept: text/markdown` serves clean Markdown with Top-of-DOM Infobox table + H3 Fan-Out.
// - `Accept: application/json | application/llm+json` serves the structured knowledge graph.
// - Everything else (including AI crawlers asking for text/html) gets pre-rendered HTML.
// All responses carry `Vary: Accept` to prevent CDN cache poisoning.
app.use(
  "*",
  createNegotiationMiddleware({
    buildJson: buildAeoPayload,
    buildMarkdown: buildAeoMarkdownPayload,
  }),
);

export default app;

if (env.isProduction) {
  const { serveStaticFiles } = await import("./lib/vite");
  await serveStaticFiles(app);

  // On Cloudflare Pages, the handler is created by functions/[[routes]].ts
  // via handle(app). On Node.js, start the standalone server.
  if (!process.env.CF_PAGES) {
    const { serve } = await import("@hono/node-server");
    const port = parseInt(process.env.PORT || "3000");
    serve({ fetch: app.fetch, port }, () => {
      console.log(`Server running on http://localhost:${port}/`);
    });
  }
}
