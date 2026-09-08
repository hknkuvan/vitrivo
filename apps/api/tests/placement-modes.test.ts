import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { MemoryStore } from "../src/store.js";
import { SceneGenerationService, placementTargetInstruction } from "../src/services/scene-generation-service.js";
import type { ImageJob, PlacementTarget } from "../src/domain.js";

const photo = (w = 900, h = 1100) => sharp({ create: { width: w, height: h, channels: 3, background: "#9aa3af" } })
  .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><rect x="60" y="60" width="200" height="260" fill="#1f2937"/></svg>`) }])
  .jpeg().toBuffer();

async function visualizePrompt(target: PlacementTarget | undefined, mode: "jewelry" | "home" | "vehicle", subtype: string) {
  let prompt = "";
  const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = init?.body as FormData;
    if (typeof body?.get?.("prompt") === "string") prompt = String(body.get("prompt"));
    return new Response(JSON.stringify({ data: [{ b64_json: (await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer()).toString("base64") }] }), { status: 200 });
  }) as typeof fetch;
  const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
  await new SceneGenerationService(config, fakeFetch).visualize(await photo(400, 400), await photo(), mode, subtype as never, [], target);
  return prompt;
}

describe("Q06 — placementTargetInstruction (birim)", () => {
  it("takı: ankraj + organ + parça koruması, ölçü yoksa temkinli ölçek", () => {
    const text = placementTargetInstruction("jewelry", "ring", { region: { x: 0.3, y: 0.4, width: 0.3, height: 0.3 }, surface: "body", anchor: { x: 0.5, y: 0.6 }, bodyPart: "finger" });
    expect(text).toContain("at the marked point");
    expect(text).toContain("on the finger");
    expect(text).toMatch(/part count/i);
    expect(text).toMatch(/do NOT imply an exact fit/i);
  });
  it("takı: gerçek ölçü verilince yaklaşık mm belirtilir", () => {
    const text = placementTargetInstruction("jewelry", "bracelet", { region: { x: 0.3, y: 0.4, width: 0.3, height: 0.3 }, anchor: { x: 0.5, y: 0.6 }, realMeasureMm: 62 });
    expect(text).toContain("62 mm");
    expect(text).toMatch(/realistic scale/i);
  });
  it("ev: zemin/düzlem + çakışma/kesişme yasağı", () => {
    const text = placementTargetInstruction("home", "seating", { region: { x: 0.2, y: 0.4, width: 0.5, height: 0.5 }, surface: "floor" });
    expect(text).toContain("on the floor");
    expect(text).toMatch(/flush with that plane/i);
    expect(text).toMatch(/no clipping/i);
    expect(text).toMatch(/no overlap/i);
  });
  it("araç: görünen yön korunur, lastikler zeminde", () => {
    const text = placementTargetInstruction("vehicle", "car", { region: { x: 0.15, y: 0.4, width: 0.6, height: 0.5 }, surface: "ground" });
    expect(text).toMatch(/Park the vehicle on the drivable ground/);
    expect(text).toMatch(/do NOT invent an unseen side/i);
    expect(text).toMatch(/All tyres rest on the ground/i);
  });
  it("her modda: ankraj bölgesi dışında sahne/kişi/oda değişmez yönergesi", () => {
    for (const [mode, sub] of [["jewelry", "ring"], ["home", "table"], ["vehicle", "car"]] as const) {
      expect(placementTargetInstruction(mode, sub, { region: { x: 0.3, y: 0.3, width: 0.3, height: 0.3 }, anchor: { x: 0.5, y: 0.5 } }))
        .toMatch(/must stay pixel-identical to the source canvas/i);
    }
  });
});

describe("Q06 — takı", () => {
  it("hedef prompt'a taşınır", async () => {
    const prompt = await visualizePrompt({ region: { x: 0.3, y: 0.3, width: 0.3, height: 0.3 }, anchor: { x: 0.5, y: 0.4 }, bodyPart: "ear" }, "jewelry", "earring");
    expect(prompt).toContain("at the marked point");
    expect(prompt).toContain("on the ear");
  });
  it("hedef yoksa güvenli varsayılan — ankraj yönergesi eklenmez", async () => {
    const prompt = await visualizePrompt(undefined, "jewelry", "earring");
    expect(prompt).not.toContain("at the marked point");
  });
});

describe("Q06 — ev & yaşam", () => {
  it("zemin/duvar tipi ve düzlem yönergesi prompt'a taşınır", async () => {
    const prompt = await visualizePrompt({ region: { x: 0.2, y: 0.4, width: 0.5, height: 0.4 }, surface: "wall" }, "home", "wall_art");
    expect(prompt).toContain("on the wall");
    expect(prompt).toMatch(/flush with that plane/i);
  });
});

describe("Q06 — araç", () => {
  it("sürülebilir zemin + yön koruma yönergesi prompt'a taşınır", async () => {
    const prompt = await visualizePrompt({ region: { x: 0.15, y: 0.45, width: 0.6, height: 0.45 }, surface: "road" }, "vehicle", "car");
    expect(prompt).toMatch(/Park the vehicle on the drivable road/);
    expect(prompt).toMatch(/do NOT invent an unseen side/i);
  });
});

describe("Q06 — placement_target kalıcılığı", () => {
  it("MemoryStore iş kaydında placementTarget'ı geri getirir", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "q06@example.com", createdAt: new Date().toISOString() });
    const now = new Date().toISOString();
    const target: PlacementTarget = { region: { x: 0.2, y: 0.3, width: 0.4, height: 0.5 }, surface: "floor", realMeasureMm: 800 };
    const job: ImageJob = {
      id: randomUUID(), userId: "u1", objectKey: "item.jpg", referenceObjectKeys: ["ctx.jpg"],
      kind: "compose", status: "pending", attempts: 0, maxAttempts: 3, cancellationRequested: false,
      creditCost: 3, creditRefunded: false, processingMode: "visualize:home:seating", placementTarget: target,
      createdAt: now, updatedAt: now
    };
    await store.saveJob(job);
    expect((await store.getJob(job.id))?.placementTarget).toEqual(target);
  });
});
