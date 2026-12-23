import { describe, expect, it } from "vitest";
import { LiveAuditGuard, extractClientKey } from "./rate-limit";

describe("LiveAuditGuard (C1 rate limit + concurrency semaphore)", () => {
  it("enforces per-client sliding-window request rate limits", () => {
    const guard = new LiveAuditGuard({
      windowMs: 10_000,
      maxRequestsPerWindow: 2,
      maxConcurrentPerClient: 5,
      maxGlobalConcurrent: 10,
    });

    const s1 = guard.acquire("203.0.113.10", 1_000);
    expect(s1.allowed).toBe(true);
    s1.release();

    const s2 = guard.acquire("203.0.113.10", 2_000);
    expect(s2.allowed).toBe(true);
    s2.release();

    const s3 = guard.acquire("203.0.113.10", 3_000);
    expect(s3.allowed).toBe(false);
    expect(s3.retryAfterSec).toBeGreaterThan(0);

    // After sliding window expires, request is allowed again
    const s4 = guard.acquire("203.0.113.10", 12_000);
    expect(s4.allowed).toBe(true);
    s4.release();
  });

  it("enforces per-client and global concurrency semaphores cleanly", () => {
    const guard = new LiveAuditGuard({
      windowMs: 60_000,
      maxRequestsPerWindow: 20,
      maxConcurrentPerClient: 1,
      maxGlobalConcurrent: 2,
    });

    const a1 = guard.acquire("client-a", 1_000);
    expect(a1.allowed).toBe(true);
    expect(guard.acquire("client-a", 1_001).allowed).toBe(false);

    const b1 = guard.acquire("client-b", 1_002);
    expect(b1.allowed).toBe(true);
    // Global limit = 2 reached
    expect(guard.acquire("client-c", 1_003).allowed).toBe(false);

    a1.release();
    a1.release(); // idempotent double-release must not underflow
    const c1 = guard.acquire("client-c", 1_004);
    expect(c1.allowed).toBe(true);
    b1.release();
    c1.release();
  });

  it("extracts client IP safely from edge headers", () => {
    const req = new Request("https://web-ready.ag/api/trpc", {
      headers: { "x-forwarded-for": "198.51.100.7, 10.0.0.1" },
    });
    expect(extractClientKey(req)).toBe("198.51.100.7");
    expect(extractClientKey(undefined)).toBe("anonymous");
  });
});
