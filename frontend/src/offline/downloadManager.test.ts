import { contentTypeFor, sha256Hex } from "./downloadManager";

// downloadManager pulls in browser-only dependencies (the API client and the
// Dexie/IndexedDB layer). Mock them so the module loads cleanly under Node and
// we can unit-test the pure helpers in isolation.
vi.mock("../api/client", () => ({ api: {} }));
vi.mock("./db", () => ({
  deleteDownload: vi.fn(),
  getDownload: vi.fn(),
  listDownloads: vi.fn(),
  setDownload: vi.fn(),
}));

describe("contentTypeFor", () => {
  it("maps image extensions", () => {
    expect(contentTypeFor("photo.webp")).toBe("image/webp");
    expect(contentTypeFor("photo.jpg")).toBe("image/jpeg");
    expect(contentTypeFor("photo.jpeg")).toBe("image/jpeg");
    expect(contentTypeFor("photo.png")).toBe("image/png");
  });

  it("maps audio extensions", () => {
    expect(contentTypeFor("narration.wav")).toBe("audio/wav");
    expect(contentTypeFor("narration.mp3")).toBe("audio/mpeg");
    expect(contentTypeFor("narration.m4a")).toBe("audio/mp4");
    expect(contentTypeFor("narration.aac")).toBe("audio/mp4");
    expect(contentTypeFor("narration.ogg")).toBe("audio/ogg");
    expect(contentTypeFor("narration.webm")).toBe("audio/webm");
  });

  it("is case-insensitive on the extension", () => {
    expect(contentTypeFor("PHOTO.WEBP")).toBe("image/webp");
  });

  it("falls back to a generic binary type", () => {
    expect(contentTypeFor("mystery.xyz")).toBe("application/octet-stream");
  });
});

describe("sha256Hex", () => {
  it("hashes a known buffer to the expected SHA-256 digest", async () => {
    // SHA-256 of the ASCII string "abc" is a well-known test vector.
    const buf = new TextEncoder().encode("abc");
    const hash = await sha256Hex(buf.buffer);
    expect(hash).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("produces a 64-character lowercase hex digest", async () => {
    const hash = await sha256Hex(new Uint8Array([1, 2, 3]).buffer);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic for identical input", async () => {
    const a = await sha256Hex(new TextEncoder().encode("heritage").buffer);
    const b = await sha256Hex(new TextEncoder().encode("heritage").buffer);
    expect(a).toBe(b);
  });
});