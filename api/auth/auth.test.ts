// @vitest-environment node
import { describe, expect, it, beforeAll } from "vitest";
import { hashPassword, verifyPassword } from "./password";
import { allowLoginAttempt } from "./rate-limit";

describe("self-owned auth", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "x".repeat(40);
  });

  it("hashes with scrypt and verifies only the right password", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong password here", h)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
    expect(await verifyPassword("anything", "garbage")).toBe(false);
  });

  it("rejects short passwords and salts uniquely", async () => {
    await expect(hashPassword("short")).rejects.toThrow();
    const [a, b] = await Promise.all([hashPassword("same-password-12"), hashPassword("same-password-12")]);
    expect(a).not.toBe(b);
  });

  it("locks out after 10 attempts in the window", () => {
    const now = Date.now();
    const results = Array.from({ length: 12 }, () => allowLoginAttempt("k", now));
    expect(results.slice(0, 10).every(Boolean)).toBe(true);
    expect(results[10]).toBe(false);
  });

  it("signs and verifies session tokens, rejects tampering", async () => {
    vi_reset_env();
    const { signSessionToken, verifySessionToken } = await import("./session");
    const t = await signSessionToken(42);
    expect(await verifySessionToken(t)).toBe(42);
    expect(await verifySessionToken(t.slice(0, -2) + "xx")).toBeNull();
    expect(await verifySessionToken("")).toBeNull();
  });
});

function vi_reset_env() {
  process.env.SESSION_SECRET = "x".repeat(40);
}

describe("admin-only accounts (owner decision 2A)", () => {
  it("treats accounts without a local password as retired", async () => {
    const { isActiveAccount } = await import("./account");
    expect(isActiveAccount({ passwordHash: null })).toBe(false);
    expect(isActiveAccount({ passwordHash: undefined })).toBe(false);
    expect(isActiveAccount({ passwordHash: "" })).toBe(false);
    expect(isActiveAccount({ passwordHash: "not-a-scrypt-hash" })).toBe(false);
    expect(isActiveAccount({ passwordHash: "scrypt$32768$8$1$c2FsdA==$aGFzaA==" })).toBe(true);
  });
});
