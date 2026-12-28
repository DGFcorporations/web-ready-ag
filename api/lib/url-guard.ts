import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { auditHtmlAgainstTitanStandard, type TitanAuditResult } from "./titan-engine";
import {
  classifyBotUserAgent,
  type BotHttpProbeResult,
} from "./enterprise";

export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;
export const MAX_HTML_BYTES = 1_048_576; // 1 MiB max HTML read buffer
export const MAX_ROBOTS_BYTES = 131_072; // 128 KiB max robots/llms buffer
export const MAX_REDIRECT_HOPS = 3;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "0.0.0.0",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "broadcasthost",
  "localtest.me",
  "lvh.me",
  "vcap.me",
  "1u.ms",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".intranet",
  ".corp",
  ".home",
  ".lan",
  ".arpa",
  ".nip.io",
  ".sslip.io",
  ".xip.io",
  ".localtest.me",
  ".lvh.me",
  ".vcap.me",
  ".1u.ms",
];

export interface DnsAddressRecord {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<DnsAddressRecord[]>;

export interface UrlValidationResult {
  ok: boolean;
  url?: URL;
  origin?: string;
  reason?: string;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  fetchImpl?: typeof fetch;
  dnsLookup?: DnsLookupFn;
  userAgent?: string;
  probeBots?: boolean;
}

export interface RedirectHop {
  url: string;
  status: number;
  location?: string;
}

export interface BotAccessProbe {
  bot: string;
  category: "search_retrieval" | "model_training" | "other";
  status: number | null;
  wafBlocked: boolean;
  challengeDetected: boolean;
  ok: boolean;
}

export interface SafeFetchResult {
  ok: boolean;
  status: number | null;
  text: string;
  finalUrl: string;
  ttfbMs: number;
  headers?: Record<string, string>;
  redirectChain?: RedirectHop[];
  truncated?: boolean;
  error?: string;
}

export interface LiveProbeMetadata {
  reachable: boolean;
  httpStatus: number | null;
  ttfbMs: number;
  wafBlocked: boolean;
  hasRobotsTxt: boolean;
  hasLlmsTxt: boolean;
  hasLlmsFullTxt: boolean;
  hasSitemap?: boolean;
  hasApiCatalog?: boolean;
  hasAgentsJson?: boolean;
  finalUrl: string;
  redirectChain?: RedirectHop[];
  botProbes?: BotAccessProbe[];
  error?: string;
}

export interface LiveUrlAuditOutcome {
  probe: LiveProbeMetadata;
  audit: TitanAuditResult;
}

/**
 * Checks whether a dotted-quad IPv4 string falls within any private, loopback,
 * link-local (AWS/GCP metadata 169.254.0.0/16), CGNAT/Tailscale (100.64.0.0/10),
 * multicast, or reserved IANA address block.
 */
export function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8 (unspecified)
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918 private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT / Tailscale)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918 private)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918 private)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved
  return false;
}

const ALLOWED_PORTS = new Set(["", "80", "443"]);

/**
 * Parses an IPv6 address string (without brackets or zone ID) into 8 16-bit words.
 * Returns null if the string is not a valid IPv6 representation.
 */
function parseIpv6Words(cleanHost: string): number[] | null {
  let working = cleanHost;

  // Handle embedded dotted-quad IPv4 at the end (e.g. ::ffff:127.0.0.1 or ::127.0.0.1)
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const ipv4Part = working.slice(lastColon + 1);
    const parts = ipv4Part.split(".");
    if (parts.length !== 4) return null;
    const octets = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
    if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null;
    const highWord = ((octets[0] << 8) | octets[1]).toString(16);
    const lowWord = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${highWord}:${lowWord}`;
  }

  const doubleColonParts = working.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSegmentList = (segmentStr: string): number[] | null => {
    if (!segmentStr) return [];
    const segs = segmentStr.split(":");
    const nums: number[] = [];
    for (const seg of segs) {
      if (!/^[0-9a-f]{1,4}$/i.test(seg)) return null;
      nums.push(parseInt(seg, 16));
    }
    return nums;
  };

  if (doubleColonParts.length === 2) {
    const left = parseSegmentList(doubleColonParts[0]);
    const right = parseSegmentList(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    return [...left, ...new Array(missing).fill(0), ...right];
  }

  const full = parseSegmentList(working);
  if (!full || full.length !== 8) return null;
  return full;
}

/**
 * Checks whether an IPv6 literal (with or without brackets) is loopback,
 * unspecified, link-local, unique-local, multicast, NAT64, 6to4, Teredo,
 * documentation, or IPv4-mapped/compatible.
 */
export function isBlockedIpv6(rawHost: string): boolean {
  const clean = rawHost.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  const words = parseIpv6Words(clean);
  if (!words) {
    return true;
  }

  const [w0, w1, w2, w3, w4, w5, w6, w7] = words;

  // Unspecified (::/128), Loopback (::1/128), or IPv4-compatible (::/96 -> w0..w5 === 0)
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) {
    return true;
  }

  // IPv4-mapped (::ffff:0:0/96) or IPv4-translated (::ffff:0:0:0/96)
  if (
    w0 === 0 &&
    w1 === 0 &&
    w2 === 0 &&
    w3 === 0 &&
    ((w4 === 0 && w5 === 0xffff) || (w4 === 0xffff && w5 === 0))
  ) {
    return true;
  }

  // NAT64 well-known prefix (64:ff9b::/96 and 64:ff9b:1::/48)
  if (w0 === 0x0064 && w1 === 0xff9b) {
    return true;
  }

  // Discard-only address block (100::/64)
  if (w0 === 0x0100 && w1 === 0 && w2 === 0 && w3 === 0) {
    return true;
  }

  // IETF Protocol Assignments (2001::/23), including Teredo (2001:0000::/32) & Benchmarking (2001:0002::/48)
  if (w0 === 0x2001 && w1 <= 0x01ff) {
    return true;
  }

  // Documentation prefix (2001:db8::/32)
  if (w0 === 0x2001 && w1 === 0x0db8) {
    return true;
  }

  // 6to4 prefix (2002::/16) — embeds an IPv4 address in w1:w2
  if (w0 === 0x2002) {
    const embeddedIpv4 = `${w1 >> 8}.${w1 & 0xff}.${w2 >> 8}.${w2 & 0xff}`;
    if (isBlockedIpv4(embeddedIpv4)) {
      return true;
    }
  }

  // Unique local (fc00::/7), Link-local (fe80::/10), Site-local (fec0::/10), Multicast (ff00::/8)
  if (
    (w0 & 0xfe00) === 0xfc00 ||
    (w0 & 0xffc0) === 0xfe80 ||
    (w0 & 0xffc0) === 0xfec0 ||
    (w0 & 0xff00) === 0xff00
  ) {
    return true;
  }

  // Check if trailing 32 bits form a loopback when upper bits are zeroed
  if (w6 === 0 && w7 === 1 && w0 === 0) {
    return true;
  }

  return false;
}

/**
 * Validates and normalizes a user-supplied URL for SSRF-safe public auditing.
 * Blocks non-HTTP/HTTPS schemes, non-standard ports, credentials, internal hostnames,
 * rebinding domains, and private IPv4/IPv6 ranges.
 */
export function validatePublicAuditUrl(rawInput: string): UrlValidationResult {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) {
    return { ok: false, reason: "URL cannot be empty." };
  }

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasExplicitScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: "Invalid URL format." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      reason: `Unsupported URL protocol "${parsed.protocol}". Only http: and https: are allowed.`,
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: "URLs with embedded credentials are not allowed." };
  }

  const rawHostname = parsed.hostname.toLowerCase();
  if (!rawHostname || rawHostname.endsWith(".")) {
    return { ok: false, reason: `Hostname "${rawHostname}" is not a valid public domain.` };
  }

  const hostname = rawHostname.replace(/\.+$/, "");

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return { ok: false, reason: `Blocked loopback or metadata hostname "${hostname}".` };
  }

  if (BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
    return { ok: false, reason: `Blocked internal or DNS-rebinding hostname suffix on "${hostname}".` };
  }

  if (hostname.startsWith("[") || hostname.includes(":")) {
    if (isBlockedIpv6(hostname)) {
      return { ok: false, reason: `Blocked private or loopback IPv6 address "${hostname}".` };
    }
    if (!ALLOWED_PORTS.has(parsed.port)) {
      return {
        ok: false,
        reason: `Blocked non-standard port "${parsed.port}". Only ports 80 and 443 are allowed.`,
      };
    }
    return { ok: true, url: parsed, origin: parsed.origin };
  }

  // Check if hostname is an IPv4 literal
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
    if (isBlockedIpv4(hostname)) {
      return { ok: false, reason: `Blocked private, loopback, or metadata IPv4 address "${hostname}".` };
    }
    if (!ALLOWED_PORTS.has(parsed.port)) {
      return {
        ok: false,
        reason: `Blocked non-standard port "${parsed.port}". Only ports 80 and 443 are allowed.`,
      };
    }
    return { ok: true, url: parsed, origin: parsed.origin };
  }

  // Require at least one dot for public DNS names
  if (!hostname.includes(".")) {
    return { ok: false, reason: `Hostname "${hostname}" is not a valid public domain.` };
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    return {
      ok: false,
      reason: `Blocked non-standard port "${parsed.port}". Only ports 80 and 443 are allowed.`,
    };
  }

  return { ok: true, url: parsed, origin: parsed.origin };
}

export interface ResolvedDnsRecord {
  address: string;
  family: 4 | 6;
}

export function createPinnedLookupFn(
  pinned: ResolvedDnsRecord[],
): (
  hostname: string,
  options: { all?: boolean; family?: number },
  cb: (err: NodeJS.ErrnoException | null, address: string | ResolvedDnsRecord[], family?: number) => void,
) => void {
  const first = pinned[0];
  return (_hostname, opts, cb) => {
    if (!first) {
      cb(new Error("No validated public IP address available for pinned lookup."), "");
      return;
    }
    if (opts && opts.all) {
      cb(null, pinned.map((r) => ({ address: r.address, family: r.family })));
      return;
    }
    cb(null, first.address, first.family);
  };
}

async function verifyDnsResolutionIsPublic(
  hostname: string,
  dnsLookup?: DnsLookupFn,
): Promise<{ ok: boolean; reason?: string; addresses?: ResolvedDnsRecord[] }> {
  const cleanHost = hostname.replace(/^\[|\]$/g, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(cleanHost)) {
    if (isBlockedIpv4(cleanHost)) {
      return { ok: false, reason: `Blocked private/metadata IPv4 ${cleanHost}.` };
    }
    return { ok: true, addresses: [{ address: cleanHost, family: 4 }] };
  }
  if (hostname.startsWith("[")) {
    if (isBlockedIpv6(cleanHost)) {
      return { ok: false, reason: `Blocked private/loopback IPv6 ${cleanHost}.` };
    }
    return { ok: true, addresses: [{ address: cleanHost, family: 6 }] };
  }

  const resolver: DnsLookupFn =
    dnsLookup ?? ((host: string) => lookup(host, { all: true }));

  try {
    const records = await resolver(hostname);
    if (!records || records.length === 0) {
      return { ok: false, reason: `DNS resolution returned no records for "${hostname}".` };
    }

    const validated: ResolvedDnsRecord[] = [];
    for (const rec of records) {
      if (rec.family === 4 && isBlockedIpv4(rec.address)) {
        return {
          ok: false,
          reason: `Blocked DNS rebinding: "${hostname}" resolved to private/metadata IPv4 ${rec.address}.`,
        };
      }
      if (rec.family === 6 && isBlockedIpv6(rec.address)) {
        return {
          ok: false,
          reason: `Blocked DNS rebinding: "${hostname}" resolved to private/loopback IPv6 ${rec.address}.`,
        };
      }
      if (rec.family === 4 || rec.family === 6) {
        validated.push({ address: rec.address, family: rec.family });
      }
    }
    if (validated.length === 0) {
      return { ok: false, reason: `DNS resolution returned no usable records for "${hostname}".` };
    }
    return { ok: true, addresses: validated };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: `DNS lookup failed for "${hostname}": ${msg}` };
  }
}

function pinnedNodeFetch(
  url: URL,
  pinned: ResolvedDnsRecord[],
  headers: Record<string, string>,
  remainingMs: number,
  signal: AbortSignal,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const client = url.protocol === "https:" ? https : http;
    const reqOptions: http.RequestOptions & https.RequestOptions = {
      hostname: host,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method: "GET",
      agent: false,
      headers: {
        ...headers,
        Host: url.host,
      },
      lookup: createPinnedLookupFn(pinned) as http.RequestOptions["lookup"],
      ...(url.protocol === "https:" ? { servername: host } : {}),
    };

    const req = client.request(reqOptions, (res) => {
      const responseHeaders = new Headers();
      for (const [key, value] of Object.entries(res.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const item of value) responseHeaders.append(key, item);
        } else {
          responseHeaders.set(key, value);
        }
      }
      const status = res.statusCode ?? 0;
      const isRedirect = status >= 300 && status < 400;
      const body = isRedirect
        ? null
        : new ReadableStream<Uint8Array>({
            start(controller) {
              res.on("data", (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
              res.on("end", () => controller.close());
              res.on("error", (err) => controller.error(err));
            },
            cancel() {
              res.destroy();
            },
          });
      if (isRedirect) {
        res.resume();
      }
      resolve(new Response(body, { status, headers: responseHeaders }));
    });

    const onAbort = () => {
      req.destroy(new Error("Request aborted"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    req.setTimeout(Math.max(1, remainingMs), () => {
      req.destroy(new Error("Request timed out"));
    });
    req.once("error", (err) => {
      signal.removeEventListener("abort", onAbort);
      reject(err);
    });
    req.once("close", () => {
      signal.removeEventListener("abort", onAbort);
    });
    req.end();
  });
}

async function readBoundedBody(
  response: Response,
  maxBytes: number,
): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) {
    const text = await response.text();
    return {
      text: text.slice(0, maxBytes),
      truncated: text.length > maxBytes,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  const chunks: string[] = [];
  let totalBytes = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;

      const remaining = maxBytes - totalBytes;
      if (value.byteLength > remaining) {
        chunks.push(decoder.decode(value.subarray(0, remaining), { stream: false }));
        totalBytes += remaining;
        truncated = true;
        await reader.cancel().catch(() => undefined);
        break;
      }

      chunks.push(decoder.decode(value, { stream: true }));
      totalBytes += value.byteLength;
    }
    chunks.push(decoder.decode());
  } finally {
    reader.releaseLock();
  }

  return { text: chunks.join(""), truncated };
}

/**
 * Performs an SSRF-guarded HTTP GET with DNS rebinding verification, manual
 * redirect validation, cumulative timeout budget, and bounded response buffer.
 */
export async function safeFetchText(
  targetUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? MAX_HTML_BYTES;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  let currentUrlStr = targetUrl;
  const startTime = Date.now();
  const deadline = startTime + timeoutMs;
  const redirectChain: RedirectHop[] = [];
  const uaString =
    options.userAgent ||
    "Mozilla/5.0 (compatible; WebReadyAG-TitanSentinel/2.0; +https://web-ready.ag/ai.txt)";

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const validation = validatePublicAuditUrl(currentUrlStr);
    if (!validation.ok || !validation.url) {
      return {
        ok: false,
        status: null,
        text: "",
        finalUrl: currentUrlStr,
        ttfbMs: Math.max(1, Date.now() - startTime),
        redirectChain,
        error: validation.reason || "Blocked URL",
      };
    }

    // Perform DNS resolution check when using real network fetch or explicit dnsLookup
    let pinnedAddresses: ResolvedDnsRecord[] | undefined;
    if (!options.fetchImpl || options.dnsLookup) {
      const dnsCheck = await verifyDnsResolutionIsPublic(
        validation.url.hostname,
        options.dnsLookup,
      );
      if (!dnsCheck.ok) {
        return {
          ok: false,
          status: null,
          text: "",
          finalUrl: validation.url.href,
          ttfbMs: Math.max(1, Date.now() - startTime),
          redirectChain,
          error: dnsCheck.reason || "Blocked by DNS guard",
        };
      }
      pinnedAddresses = dnsCheck.addresses;
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      return {
        ok: false,
        status: null,
        text: "",
        finalUrl: validation.url.href,
        ttfbMs: Math.max(1, Date.now() - startTime),
        redirectChain,
        error: `Request timed out after ${timeoutMs}ms`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remainingMs);
    const requestHeaders = {
      "User-Agent": uaString,
      Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
    };

    try {
      const res =
        !options.fetchImpl && pinnedAddresses && pinnedAddresses.length > 0
          ? await pinnedNodeFetch(
              validation.url,
              pinnedAddresses,
              requestHeaders,
              remainingMs,
              controller.signal,
            )
          : await fetchFn(validation.url.href, {
              method: "GET",
              redirect: "manual",
              signal: controller.signal,
              headers: requestHeaders,
            });

      const ttfbMs = Math.max(1, Date.now() - startTime);

      if (res.status >= 300 && res.status < 400) {
        const locationHeader = res.headers.get("location");
        redirectChain.push({
          url: validation.url.href,
          status: res.status,
          location: locationHeader || undefined,
        });
        if (!locationHeader) {
          return {
            ok: false,
            status: res.status,
            text: "",
            finalUrl: validation.url.href,
            ttfbMs,
            redirectChain,
            error: `Redirect (${res.status}) missing Location header.`,
          };
        }
        let nextUrl: string;
        try {
          nextUrl = new URL(locationHeader, validation.url.href).href;
        } catch {
          return {
            ok: false,
            status: res.status,
            text: "",
            finalUrl: validation.url.href,
            ttfbMs,
            redirectChain,
            error: "Blocked malformed redirect Location header.",
          };
        }
        const nextValidation = validatePublicAuditUrl(nextUrl);
        if (!nextValidation.ok) {
          return {
            ok: false,
            status: res.status,
            text: "",
            finalUrl: nextUrl,
            ttfbMs,
            redirectChain,
            error: `Blocked unsafe redirect target: ${nextValidation.reason}`,
          };
        }
        currentUrlStr = nextUrl;
        continue;
      }

      redirectChain.push({ url: validation.url.href, status: res.status });
      const headers: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });

      const { text, truncated } = await readBoundedBody(res, maxBytes);
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        text,
        finalUrl: validation.url.href,
        ttfbMs,
        headers,
        redirectChain,
        truncated,
        error: res.status >= 400 ? `HTTP ${res.status}` : undefined,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        status: null,
        text: "",
        finalUrl: validation.url.href,
        ttfbMs: Math.max(1, Date.now() - startTime),
        redirectChain,
        error: message.includes("abort") ? `Request timed out after ${timeoutMs}ms` : message,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: null,
    text: "",
    finalUrl: currentUrlStr,
    ttfbMs: Math.max(1, Date.now() - startTime),
    redirectChain,
    error: `Exceeded maximum redirect hops (${MAX_REDIRECT_HOPS}).`,
  };
}

function isLikelyHtmlFallback(text: string): boolean {
  return /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i.test(text);
}

const DEFAULT_PROBE_BOTS: Array<{ bot: string; ua: string }> = [
  { bot: "Googlebot", ua: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  { bot: "OAI-SearchBot", ua: "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)" },
  { bot: "PerplexityBot", ua: "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)" },
  { bot: "Claude-SearchBot", ua: "Mozilla/5.0 (compatible; Claude-SearchBot/1.0)" },
  { bot: "GPTBot", ua: "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)" },
  { bot: "Google-Extended", ua: "Mozilla/5.0 (compatible; Google-Extended/1.0)" },
  { bot: "ClaudeBot", ua: "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)" },
  { bot: "CCBot", ua: "CCBot/2.0 (https://commoncrawl.org/faq/)" },
];

export async function probeAiBotAccess(
  targetUrl: string,
  options: SafeFetchOptions = {},
): Promise<BotHttpProbeResult[]> {
  const results = await Promise.all(
    DEFAULT_PROBE_BOTS.map(async (item) => {
      const res = await safeFetchText(targetUrl, {
        ...options,
        userAgent: item.ua,
        maxBytes: 16_384,
      });
      const classified = classifyBotUserAgent(item.ua);
      // Only match real challenge pages. A bare "captcha" substring also appears in
      // feature flags and normal application markup (for example, GitHub's "octocaptcha").
      const challengeTitleDetected =
        /<title\b[^>]*>\s*(?:just a moment|attention required|access denied|403 forbidden|security check|captcha|checking your browser|please stand by)(?:\s*[.\-–|]\s*[^<]{0,30})?\s*<\/title>/i.test(
          res.text,
        );
      const challengeMarkerDetected =
        /cf-browser-verification|cf-chl-|cdn-cgi\/challenge-platform|id=["']challenge-(?:form|stage|error-text|body-text)["']|enable javascript and cookies to continue/i.test(
          res.text,
        );
      const challengeDetected = challengeTitleDetected || challengeMarkerDetected;
      const wafBlocked =
        res.status === 403 || res.status === 429 || res.status === 503 || challengeDetected;
      return {
        bot: item.bot,
        category: classified.category,
        status: res.status,
        wafBlocked,
        challengeDetected,
        ok: res.ok && !challengeDetected,
      };
    }),
  );
  return results;
}

/**
 * Probes a live external URL (/, /robots.txt, /llms.txt, /llms-full.txt) and runs
 * the deterministic 7-Layer & 4-Engine Titan readiness audit plus Enterprise 4-Layer checks.
 */
export async function probeAndAuditLiveUrl(
  targetUrl: string,
  options: SafeFetchOptions = {},
): Promise<LiveUrlAuditOutcome> {
  const validation = validatePublicAuditUrl(targetUrl);
  if (!validation.ok || !validation.url || !validation.origin) {
    throw new Error(validation.reason || "Invalid target URL.");
  }

  const origin = validation.origin;
  const [
    pageRes,
    robotsRes,
    llmsRes,
    llmsFullRes,
    sitemapRes,
    apiCatalogRes,
    agentsJsonRes,
    botProbes,
  ] = await Promise.all([
    safeFetchText(validation.url.href, { ...options, maxBytes: MAX_HTML_BYTES }),
    safeFetchText(`${origin}/robots.txt`, { ...options, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/llms.txt`, { ...options, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/llms-full.txt`, { ...options, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/sitemap.xml`, { ...options, maxBytes: MAX_ROBOTS_BYTES * 2 }),
    safeFetchText(`${origin}/.well-known/api-catalog`, { ...options, maxBytes: MAX_ROBOTS_BYTES }),
    safeFetchText(`${origin}/.well-known/agents.json`, { ...options, maxBytes: MAX_ROBOTS_BYTES }),
    options.probeBots ? probeAiBotAccess(validation.url.href, options) : Promise.resolve(undefined),
  ]);

  const wafBlocked = pageRes.status === 403 || pageRes.status === 429 || pageRes.status === 503;
  const hasRobotsTxt =
    robotsRes.ok &&
    robotsRes.text.trim().length > 0 &&
    !isLikelyHtmlFallback(robotsRes.text) &&
    /(?:user-agent|disallow|allow|sitemap):/i.test(robotsRes.text);
  const hasLlmsTxt =
    llmsRes.ok &&
    llmsRes.text.trim().length > 10 &&
    !isLikelyHtmlFallback(llmsRes.text);
  const hasLlmsFullTxt =
    llmsFullRes.ok &&
    llmsFullRes.text.trim().length > 10 &&
    !isLikelyHtmlFallback(llmsFullRes.text);
  const hasSitemap =
    sitemapRes.ok &&
    sitemapRes.text.trim().length > 20 &&
    !isLikelyHtmlFallback(sitemapRes.text) &&
    /(?:<urlset|<sitemapindex)/i.test(sitemapRes.text);
  let sitemapXmlText = hasSitemap ? sitemapRes.text : undefined;
  if (!sitemapXmlText && hasRobotsTxt) {
    const sitemapMatch = robotsRes.text.match(/sitemap:\s*(https?:\/\/[^\s]+)/i);
    if (sitemapMatch) {
      const altSitemap = await safeFetchText(sitemapMatch[1], { ...options, maxBytes: MAX_ROBOTS_BYTES * 2 });
      if (altSitemap.ok && altSitemap.text.trim().length > 20 && !isLikelyHtmlFallback(altSitemap.text)) {
        sitemapXmlText = altSitemap.text;
      }
    }
  }

  const cspHeader = pageRes.headers?.["content-security-policy"];

  const audit = auditHtmlAgainstTitanStandard({
    url: pageRes.finalUrl || validation.url.href,
    html: pageRes.ok ? pageRes.text : "",
    robotsTxt: hasRobotsTxt ? robotsRes.text : "",
    hasLlmsTxt,
    hasLlmsFullTxt,
    sitemapXml: sitemapXmlText,
    cspHeader,
    ttfbMs: pageRes.ttfbMs,
    reachable: pageRes.ok,
    httpStatus: pageRes.status,
    wafBlocked,
    probeError: pageRes.error,
    redirectChain: pageRes.redirectChain,
    botProbes,
    pageHeaders: pageRes.headers,
    apiCatalog: {
      status: apiCatalogRes.status,
      contentType: apiCatalogRes.headers?.["content-type"] ?? null,
      body: apiCatalogRes.text,
      truncated: Boolean(apiCatalogRes.truncated),
      error: apiCatalogRes.error,
    },
    agentsJson: {
      status: agentsJsonRes.status,
      contentType: agentsJsonRes.headers?.["content-type"] ?? null,
      body: agentsJsonRes.text,
      truncated: Boolean(agentsJsonRes.truncated),
      error: agentsJsonRes.error,
    },
  });

  return {
    probe: {
      reachable: pageRes.ok,
      httpStatus: pageRes.status,
      ttfbMs: pageRes.ttfbMs,
      wafBlocked,
      hasRobotsTxt,
      hasLlmsTxt,
      hasLlmsFullTxt,
      hasSitemap,
      hasApiCatalog: audit.agentReadiness?.apiCatalog.state === "valid",
      hasAgentsJson: audit.agentReadiness?.agentsJson.state === "present",
      finalUrl: pageRes.finalUrl || validation.url.href,
      redirectChain: pageRes.redirectChain,
      botProbes,
      error: pageRes.error,
    },
    audit,
  };
}
