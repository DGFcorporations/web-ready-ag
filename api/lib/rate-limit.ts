/**
 * Deterministic sliding-window per-client rate limiter and bounded global/per-client
 * concurrency semaphore for public outbound live audit & markdown extraction routes (C1).
 */

export interface LiveAuditGuardOptions {
  windowMs?: number;
  maxRequestsPerWindow?: number;
  maxConcurrentPerClient?: number;
  maxGlobalConcurrent?: number;
  maxTrackedClients?: number;
}

export interface LiveAuditSlotResult {
  allowed: boolean;
  reason?: string;
  retryAfterSec?: number;
  release: () => void;
}

export function extractClientKey(req?: Request): string {
  if (!req) return "anonymous";
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 128);
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 128);
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 128);
  return "anonymous";
}

export class LiveAuditGuard {
  private readonly windowMs: number;
  private readonly maxRequestsPerWindow: number;
  private readonly maxConcurrentPerClient: number;
  private readonly maxGlobalConcurrent: number;
  private readonly maxTrackedClients: number;
  private readonly timestamps = new Map<string, number[]>();
  private readonly activeByClient = new Map<string, number>();
  private activeGlobal = 0;

  constructor(options: LiveAuditGuardOptions = {}) {
    this.windowMs = options.windowMs ?? 60_000;
    this.maxRequestsPerWindow = options.maxRequestsPerWindow ?? 10;
    this.maxConcurrentPerClient = options.maxConcurrentPerClient ?? 2;
    this.maxGlobalConcurrent = options.maxGlobalConcurrent ?? 8;
    this.maxTrackedClients = options.maxTrackedClients ?? 5_000;
  }

  acquire(clientKey: string, now = Date.now()): LiveAuditSlotResult {
    const key = clientKey.trim() || "anonymous";
    const cutoff = now - this.windowMs;

    if (this.timestamps.size >= this.maxTrackedClients && !this.timestamps.has(key)) {
      const oldestKey = this.timestamps.keys().next().value;
      if (oldestKey) {
        this.timestamps.delete(oldestKey);
        this.activeByClient.delete(oldestKey);
      }
    }

    const recent = (this.timestamps.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequestsPerWindow) {
      const retryAfterMs = Math.max(1_000, recent[0] + this.windowMs - now);
      return {
        allowed: false,
        reason: "Rate limit exceeded for live outbound audits. Please retry shortly.",
        retryAfterSec: Math.ceil(retryAfterMs / 1_000),
        release: () => {},
      };
    }

    const clientActive = this.activeByClient.get(key) ?? 0;
    if (clientActive >= this.maxConcurrentPerClient) {
      return {
        allowed: false,
        reason: "Too many concurrent live audits for this client.",
        retryAfterSec: 5,
        release: () => {},
      };
    }

    if (this.activeGlobal >= this.maxGlobalConcurrent) {
      return {
        allowed: false,
        reason: "Live audit worker capacity reached. Please retry shortly.",
        retryAfterSec: 5,
        release: () => {},
      };
    }

    recent.push(now);
    this.timestamps.set(key, recent);
    this.activeByClient.set(key, clientActive + 1);
    this.activeGlobal += 1;

    let released = false;
    return {
      allowed: true,
      release: () => {
        if (released) return;
        released = true;
        this.activeGlobal = Math.max(0, this.activeGlobal - 1);
        const cur = this.activeByClient.get(key) ?? 0;
        if (cur <= 1) {
          this.activeByClient.delete(key);
        } else {
          this.activeByClient.set(key, cur - 1);
        }
      },
    };
  }

  reset(): void {
    this.timestamps.clear();
    this.activeByClient.clear();
    this.activeGlobal = 0;
  }
}

export const defaultLiveAuditGuard = new LiveAuditGuard();
