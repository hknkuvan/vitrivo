import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";

class MemoryR2Storage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  mode() { return "r2" as const; }
  async put(key: string, body: Buffer) { this.objects.set(key, Buffer.from(body)); }
  async get(key: string) {
    const value = this.objects.get(key);
    if (!value) throw new Error("missing object");
    return Buffer.from(value);
  }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://objects.example/${key}`; }
  async signedPutUrl(key: string, contentType: string, expiresIn: number) {
    return `https://upload.example/${key}?type=${encodeURIComponent(contentType)}&ttl=${expiresIn}`;
  }
}

describe("direct R2 upload", () => {
  it("creates a short-lived user-scoped ticket and finalizes the staged image", async () => {
    const storage = new MemoryR2Storage();
    const service = new ImageService(readConfig({ NODE_ENV: "test" }), undefined, undefined, storage);
    const ticket = await service.createDirectUploadTicket("user-1", "jpg", "image/jpeg");
    expect(ticket.objectKey).toMatch(/^users\/user-1\/staging-[\w-]+\.jpg$/);
    expect(ticket.uploadUrl).toContain("ttl=300");

    const input = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#7090b0" } }).jpeg().toBuffer();
    await storage.put(ticket.objectKey, input, "image/jpeg");
    const finalized = await service.finalizeDirectUpload(ticket.objectKey, "product.jpg", "user-1");

    expect(storage.objects.has(ticket.objectKey)).toBe(false);
    expect(storage.objects.has(finalized.objectKey)).toBe(true);
    expect(finalized.objectKey).toMatch(/^users\/user-1\//);
    expect(finalized.quality.width).toBe(1200);
  });

  it("does not let another user finalize a staged object", async () => {
    const storage = new MemoryR2Storage();
    const service = new ImageService(readConfig({ NODE_ENV: "test" }), undefined, undefined, storage);
    await expect(service.finalizeDirectUpload("users/user-1/staging-test.jpg", "product.jpg", "user-2"))
      .rejects.toThrow("Geçersiz yükleme anahtarı");
  });
});
