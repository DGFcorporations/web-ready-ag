import { describe, expect, it } from "vitest";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { AuditError, assertPublicHost, decodeBody, pinnedLookup } from "./http";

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

describe("assertPublicHost and pinnedLookup", () => {
  it("blocks private, loopback, metadata, and non-HTTP protocols before DNS", async () => {
    await expect(assertPublicHost(new URL("http://127.0.0.1/"))).rejects.toMatchObject({
      code: "private_host",
    });
    await expect(assertPublicHost(new URL("http://169.254.169.254/latest/meta-data/"))).rejects.toMatchObject({
      code: "private_host",
    });
    await expect(assertPublicHost(new URL("file:///etc/passwd"))).rejects.toMatchObject({
      code: "protocol",
    });
  });

  it("accepts literal public IPv4 addresses and pins them deterministically in pinnedLookup", async () => {
    const host = await assertPublicHost(new URL("https://93.184.216.34/"));
    expect(host).toEqual({ address: "93.184.216.34", family: 4 });

    const lookupFn = pinnedLookup(host);
    const single = await new Promise<{ address: string; family: number }>((resolve, reject) => {
      lookupFn("example.com", { all: false }, (err, address, family) => {
        if (err) reject(err);
        else resolve({ address: String(address), family: family ?? 0 });
      });
    });
    expect(single).toEqual({ address: "93.184.216.34", family: 4 });

    const all = await new Promise<Array<{ address: string; family: number }>>((resolve, reject) => {
      lookupFn("example.com", { all: true }, (err, addresses) => {
        if (err) reject(err);
        else resolve(addresses as Array<{ address: string; family: number }>);
      });
    });
    expect(all).toEqual([{ address: "93.184.216.34", family: 4 }]);
  });
});
