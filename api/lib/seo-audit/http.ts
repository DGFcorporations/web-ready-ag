/**
 * Ported from OpenSEO (https://github.com/alexsilver8/open-seo), src/server/audit/http.ts.
 * Copyright (c) 2026 Alexander Silver. MIT License. See THIRD_PARTY_NOTICES.md.
 * Modified for WebReady AG (2026-12-22): uses the WebReady AG SSRF guard
 * (validatePublicAuditUrl plus a fresh DNS resolution check on every hop), pins
 * the checked public IP for the actual connection, uses Node HTTP(S) instead
 * of fetch(), and keeps WebReady AG naming.
 */

import { lookup } from "node:dns/promises";
import http, { type IncomingMessage, type RequestOptions } from "node:http";
import https from "node:https";
import net, { type LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateRawSync, inflateSync } from "node:zlib";
import { MAX_REDIRECT_HOPS, isBlockedIpv4, isBlockedIpv6, validatePublicAuditUrl } from "../url-guard";

export const USER_AGENT =
  process.env.WEBREADY_AUDIT_USER_AGENT ||
  "Mozilla/5.0 (compatible; WebReadyAG-ClassicAudit/1.0; +https://web-ready.ag/ai.txt)";

/** An error whose message is safe to show to the person running the audit. */
export class AuditError extends Error {
  readonly code: string;

  constructor(message: string, code: string = "audit_error") {
    super(message);
    this.code = code;
  }
}

export interface PublicHost {
  address: string;
  family: 4 | 6;
}

export interface FetchHop {
  url: string;
  status: number;
}

export interface SafeFetchResult {
  /** The URL that finally answered, after redirects. */
  url: string;
  status: number;
  ok: boolean;
  headers: Headers;
  redirects: FetchHop[];
  body: Buffer;
  /** Size after decompression. */
  bytes: number;
  /** Bytes actually read from the socket before decompression. */
  wireBytes: number;
  truncated: boolean;
  ttfbMs: number;
  totalMs: number;
  contentType: string;
}

export interface SafeFetchOptions {
  method?: "GET" | "HEAD";
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  readBody?: boolean;
  headers?: Record<string, string>;
}

/** A lookup callback that returns the already checked public address. */
export function pinnedLookup(pinned: PublicHost): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [{ address: pinned.address, family: pinned.family }]);
    } else {
      callback(null, pinned.address, pinned.family);
    }
  };
}

/**
 * Refuses hosts that resolve to private addresses, so a public WebReady AG
 * instance can't be used to reach the network it runs in. Resolves the host
 * fresh every time and returns the public address to connect to, so a second
 * DNS answer can't swap in a private address.
 */
export async function assertPublicHost(url: URL): Promise<PublicHost> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AuditError(`WebReady AG can't open ${url.protocol} links.`, "protocol");
  }
  const validation = validatePublicAuditUrl(url.toString());
  if (!validation.ok) {
    throw new AuditError(validation.reason || "Blocked URL.", "private_host");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const literalFamily = net.isIP(host);
  if (literalFamily === 4 || literalFamily === 6) {
    return { address: host, family: literalFamily };
  }

  let addresses: { address: string; family: number }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code || "";
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
      throw new AuditError("Couldn't find that domain. Check the spelling.", "dns");
    }
    throw new AuditError(`Couldn't resolve ${host}.`, "dns");
  }
  if (!addresses.length) throw new AuditError(`Couldn't find ${host}.`, "dns");
  if (
    addresses.some((a) =>
      a.family === 4 ? isBlockedIpv4(a.address) : isBlockedIpv6(a.address),
    )
  ) {
    throw new AuditError(
      `WebReady AG doesn't audit ${host} because it points to a private address.`,
      "private_host",
    );
  }
  const chosen = addresses.find((a) => a.family === 4) ?? addresses[0];

  return { address: chosen.address, family: chosen.family === 6 ? 6 : 4 };
}

function readLimitedStream(
  res: IncomingMessage,
  maxBytes: number,
): Promise<{ body: Buffer; truncated: boolean; wireBytes: number }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let done = false;
    res.on("data", (chunk: Buffer | string) => {
      if (done) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(buffer);
      total += buffer.byteLength;
      if (total > maxBytes) {
        done = true;
        res.destroy();
        resolve({
          body: Buffer.concat(chunks).subarray(0, maxBytes),
          truncated: true,
          wireBytes: total,
        });
      }
    });
    res.once("end", () => {
      if (done) return;
      done = true;
      resolve({ body: Buffer.concat(chunks), truncated: false, wireBytes: total });
    });
    res.once("error", (err) => {
      if (done) return;
      done = true;
      reject(err);
    });
    res.once("aborted", () => {
      if (done) return;
      done = true;
      reject(new AuditError("The connection was closed early.", "network"));
    });
  });
}

const SUPPORTED_ENCODINGS = new Set(["gzip", "x-gzip", "deflate", "br"]);

function decompressOnce(body: Buffer, kind: string, maxBytes: number): Buffer | null {
  const options = { maxOutputLength: maxBytes };
  if (kind === "gzip" || kind === "x-gzip") return gunzipSync(body, options);
  if (kind === "br") return brotliDecompressSync(body, options);
  if (kind === "deflate") {
    try {
      return inflateSync(body, options);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") throw e;

      return inflateRawSync(body, options);
    }
  }

  return null;
}

/**
 * Decompresses a response body like a browser would, with a cap on the output size.
 * Throws AuditError when the encoding is unknown, the body is corrupt, or the
 * decompressed output exceeds `maxBytes` (for example a gzip bomb).
 */
export function decodeBody(
  body: Buffer,
  encoding: string,
  maxBytes: number,
): { body: Buffer; truncated: boolean } {
  const kinds = encoding
    .split(",")
    .map((kind) => kind.trim().toLowerCase())
    .filter((kind) => kind && kind !== "identity");
  if (!body.length || !kinds.length) return { body, truncated: false };

  let current = body;
  try {
    for (const kind of [...kinds].reverse()) {
      if (!SUPPORTED_ENCODINGS.has(kind)) {
        throw new AuditError(
          `The server sent a compression format we can't read (${kind}).`,
          "network",
        );
      }
      current = decompressOnce(current, kind, maxBytes) ?? current;
    }

    return { body: current, truncated: false };
  } catch (e) {
    if (e instanceof AuditError) throw e;
    if ((e as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") {
      throw new AuditError("The response was too large after decompression.", "too_large");
    }

    throw new AuditError("The server sent a compressed response we couldn't read.", "network");
  }
}

function describeNetworkError(e: unknown, timeoutMs: number): AuditError {
  if (e instanceof AuditError) return e;
  const err = e as Error & { code?: string; cause?: { code?: string; message?: string } };
  const code = err.code ?? err.cause?.code ?? "";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return new AuditError("Couldn't find that domain. Check the spelling.", "dns");
  }
  if (code === "ECONNREFUSED")
    return new AuditError("The server refused the connection.", "refused");
  if (code.startsWith("CERT_") || code.includes("CERT") || code.includes("SELF_SIGNED")) {
    return new AuditError(`The site's SSL certificate isn't valid (${code}).`, "tls");
  }
  if (code === "ETIMEDOUT" || code === "ESOCKETTIMEDOUT") {
    return new AuditError(
      `The site didn't answer within ${Math.round(timeoutMs / 1000)} seconds.`,
      "timeout",
    );
  }

  return new AuditError(err.cause?.message || err.message || "Network error", code || "network");
}

interface HopResponse {
  status: number;
  headers: Headers;
  body: Buffer;
  wireBytes: number;
  truncated: boolean;
  ttfbMs: number;
}

function requestOnce(
  url: URL,
  pinned: PublicHost,
  method: "GET" | "HEAD",
  readBody: boolean,
  maxBytes: number,
  headers: Record<string, string>,
  deadline: number,
  timeoutMs: number,
): Promise<HopResponse> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      reject(
        new AuditError(
          `The site didn't answer within ${Math.round(timeoutMs / 1000)} seconds.`,
          "timeout",
        ),
      );
      return;
    }

    const hopStart = performance.now();
    let settled = false;
    let timedOut = false;
    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const host = url.hostname.replace(/^\[|\]$/g, "");
    const requestOptions: RequestOptions = {
      hostname: host,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method,
      agent: false,
      headers: { ...headers },
      lookup: pinnedLookup(pinned),
    };
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(requestOptions);

    const timer = setTimeout(() => {
      timedOut = true;
      req.destroy();
    }, remaining);

    req.once("error", (err) => {
      finish(() => {
        reject(
          timedOut
            ? new AuditError(
                `The site didn't answer within ${Math.round(timeoutMs / 1000)} seconds.`,
                "timeout",
              )
            : describeNetworkError(err, timeoutMs),
        );
      });
    });

    req.once("response", (res: IncomingMessage) => {
      const ttfbMs = Math.round(performance.now() - hopStart);
      const status = res.statusCode ?? 0;
      const responseHeaders = new Headers();
      for (const [key, value] of Object.entries(res.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const item of value) responseHeaders.append(key, item);
        } else {
          responseHeaders.set(key, value);
        }
      }
      const isRedirect =
        status >= 300 && status < 400 && responseHeaders.get("location") !== null;

      if (!readBody || method === "HEAD" || isRedirect) {
        res.on("error", () => {});
        res.destroy();
        finish(() =>
          resolve({
            status,
            headers: responseHeaders,
            body: Buffer.alloc(0),
            wireBytes: 0,
            truncated: false,
            ttfbMs,
          }),
        );
        return;
      }

      readLimitedStream(res, maxBytes).then(
        ({ body, truncated, wireBytes }) => {
          const encoding = responseHeaders.get("content-encoding") || "";
          const compressed =
            encoding.trim().toLowerCase() !== "" &&
            encoding.trim().toLowerCase() !== "identity";
          let decoded: { body: Buffer; truncated: boolean };
          try {
            if (truncated && compressed) {
              // A cut-off compressed stream can't be decoded; fail clearly
              // instead of handing raw compressed bytes to the parser.
              throw new AuditError(
                "The response is larger than the audit download limit.",
                "too_large",
              );
            }
            decoded = truncated
              ? { body, truncated: true }
              : decodeBody(body, encoding, maxBytes);
          } catch (err) {
            finish(() => reject(describeNetworkError(err, timeoutMs)));
            return;
          }
          finish(() =>
            resolve({
              status,
              headers: responseHeaders,
              body: decoded.body,
              wireBytes,
              truncated: decoded.truncated,
              ttfbMs,
            }),
          );
        },
        (err: unknown) =>
          finish(() =>
            reject(
              timedOut
                ? new AuditError(
                    `The site didn't answer within ${Math.round(timeoutMs / 1000)} seconds.`,
                    "timeout",
                  )
                : describeNetworkError(err, timeoutMs),
            ),
          ),
      );
    });

    req.end();
  });
}

/**
 * HTTP(S) request with a fresh private-address check on every redirect hop, the checked
 * public IP pinned for the connection, a hard timeout, a cap on the body size and timing
 * information.
 */
export async function safeFetch(
  input: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const {
    method = "GET",
    timeoutMs = 15_000,
    maxBytes = 5 * 1024 * 1024,
    // Reconciled exactly with shared url-guard MAX_REDIRECT_HOPS (3 hops max).
    maxRedirects = MAX_REDIRECT_HOPS,
    readBody = true,
    headers = {},
  } = options;

  const start = performance.now();
  const deadline = start + timeoutMs;
  const redirects: FetchHop[] = [];
  let current = input;
  const requestHeaders: Record<string, string> = {
    "user-agent": USER_AGENT,
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9",
    "accept-encoding": "gzip, deflate, br",
    ...headers,
  };

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const url = new URL(current);
      const pinned = await assertPublicHost(url);
      const res = await requestOnce(
        url,
        pinned,
        method,
        readBody,
        maxBytes,
        requestHeaders,
        deadline,
        timeoutMs,
      );
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        redirects.push({ url: url.toString(), status: res.status });
        let next: string;
        try {
          next = new URL(location, url).toString();
        } catch {
          throw new AuditError("The page sent an invalid redirect address.", "redirects");
        }
        current = next;
        continue;
      }

      return {
        url: url.toString(),
        status: res.status,
        ok: res.status >= 200 && res.status < 300,
        headers: res.headers,
        redirects,
        body: res.body,
        bytes: res.body.byteLength,
        wireBytes: res.wireBytes,
        truncated: res.truncated,
        ttfbMs: res.ttfbMs,
        totalMs: Math.round(performance.now() - start),
        contentType: (res.headers.get("content-type") || "").toLowerCase(),
      };
    }
    throw new AuditError("The page redirects too many times.", "redirects");
  } catch (e) {
    throw describeNetworkError(e, timeoutMs);
  }
}

/** Decodes a page using the charset from its headers or its <meta charset>. */
export function decodeHtml(body: Buffer, contentType: string): string {
  let charset = contentType
    .match(/charset=([^;]+)/i)?.[1]
    ?.trim()
    .replace(/["']/g, "");
  if (!charset) {
    const head = body.subarray(0, 2048).toString("latin1");
    charset = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  }
  try {
    return new TextDecoder(charset || "utf-8").decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

/** Runs `fn` over `items`, at most `limit` at a time, keeping the order of the results. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));

  return results;
}

/** Turns what someone typed ("example.com/pricing") into a full URL, or explains what's wrong. */
export function normalizeInputUrl(input: string): string {
  let value = input.trim();
  if (!value) throw new AuditError("Enter a website address to audit.", "invalid_url");
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new AuditError("That doesn't look like a web address.", "invalid_url");
  }
  const validation = validatePublicAuditUrl(url.toString());
  if (!validation.ok) {
    throw new AuditError(validation.reason || "Blocked URL.", "private_host");
  }
  url.hash = "";

  return url.toString();
}

export function stripWww(host: string): string {
  return host.replace(/^www\./i, "").toLowerCase();
}
