import { describe, expect, it } from "vitest";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { AuditError, decodeBody } from "./http";

describe("decodeBody", () => {
  it("decodes gzip, deflate and brotli bodies", () => {
    const text = Buffer.from("<html>compressed page</html>");
    expect(decodeBody(gzipSync(text), "gzip", 1024).body.toString()).toBe(text.toString());
    expect(decodeBody(deflateSync(text), "deflate", 1024).body.toString()).toBe(text.toString());
    expect(decodeBody(brotliCompressSync(text), "br", 1024).body.toString()).toBe(text.toString());
  });

  it("decodes stacked encodings in reverse order", () => {
    const text = Buffer.from("stacked");
    const body = gzipSync(brotliCompressSync(text));
    expect(decodeBody(body, "br, gzip", 1024).body.toString()).toBe(text.toString());
  });

  it("throws AuditError when decompressed output exceeds the limit", () => {
    const bomb = gzipSync(Buffer.alloc(2 * 1024 * 1024, 65));
    expect(() => decodeBody(bomb, "gzip", 1024)).toThrowError(AuditError);
    expect(() => decodeBody(bomb, "gzip", 1024)).toThrowError(/too large after decompression/i);
  });

  it("throws AuditError for an unsupported or corrupt encoding instead of returning raw bytes", () => {
    expect(() => decodeBody(Buffer.from("data"), "zstd", 1024)).toThrowError(/compression format/i);
    expect(() => decodeBody(Buffer.from("not-gzip"), "gzip", 1024)).toThrowError(AuditError);
    expect(() => decodeBody(brotliCompressSync(Buffer.alloc(2 * 1024 * 1024)), "br", 1024)).toThrowError(
      /too large after decompression/i,
    );
  });
});
