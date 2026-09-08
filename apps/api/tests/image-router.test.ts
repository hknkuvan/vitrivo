import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import {
  ROUTE_TABLE_VERSION,
  estimateRouteCostUsd,
  resolveRoute,
  routeForVisualization,
  routeProviderConfigured
} from "../src/services/image-router.js";

const GENERATIVE_KEYS = [
  "background_remove",
  "identity_lock",
  "professional_reshoot",
  "clothing_try_on",
  "placement_jewelry",
  "placement_home",
  "placement_vehicle",
  "angle_variant_supported",
  "standard_scene"
] as const;

describe("image-router (V26/V31)", () => {
  it("V31: üretken modlar GPT-Image-2, dahili alfa kesimi remove.bg rotasındadır", () => {
    expect(resolveRoute("background_remove")).toMatchObject({ provider: "openai", model: "gpt-image-2" });
    expect(resolveRoute("background_cutout")).toMatchObject({ provider: "removebg" });
    for (const key of GENERATIVE_KEYS) {
      expect(resolveRoute(key)).toMatchObject({ provider: "openai", model: "gpt-image-2" });
    }
    expect(resolveRoute("clothing_try_on").beta).toBe(true);
    expect(ROUTE_TABLE_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });

  it("negatif: hiçbir üretken mod FLUX/BFL/Klein/Azure'a gitmez", () => {
    for (const key of GENERATIVE_KEYS) {
      const r = resolveRoute(key);
      expect(r.provider).toBe("openai");
      expect(r.model).not.toMatch(/flux|klein|azure|bfl|fashn/i);
      expect(r.model).toBe("gpt-image-2");
    }
  });

  it("negatif: dahili şeffaf arka plan kesimi üretken modele gitmez", () => {
    const r = resolveRoute("background_cutout");
    expect(r.provider).toBe("removebg");
    expect(["openai", "bfl"]).not.toContain(r.provider);
  });

  it("mod → rota eşlemesi", () => {
    expect(routeForVisualization("clothing")).toBe("clothing_try_on");
    expect(routeForVisualization("jewelry")).toBe("placement_jewelry");
    expect(routeForVisualization("home")).toBe("placement_home");
    expect(routeForVisualization("vehicle")).toBe("placement_vehicle");
  });

  it("routeProviderConfigured yapılandırma yokluğunu bildirir", () => {
    const noKeys = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "", REMOVE_BG_API_KEY: "" });
    expect(routeProviderConfigured(resolveRoute("clothing_try_on"), noKeys)).toBe(false);
    expect(routeProviderConfigured(resolveRoute("placement_jewelry"), noKeys)).toBe(false);
    expect(routeProviderConfigured(resolveRoute("background_remove"), noKeys)).toBe(false);
    expect(routeProviderConfigured(resolveRoute("background_cutout"), noKeys)).toBe(false);

    const withKeys = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "o", REMOVE_BG_API_KEY: "r" });
    expect(routeProviderConfigured(resolveRoute("clothing_try_on"), withKeys)).toBe(true);
    expect(routeProviderConfigured(resolveRoute("placement_home"), withKeys)).toBe(true);
    expect(routeProviderConfigured(resolveRoute("background_remove"), withKeys)).toBe(true);
    expect(routeProviderConfigured(resolveRoute("background_cutout"), withKeys)).toBe(true);
  });

  it("V05: rezervasyon tutarı gpt-image-2 sabit tahminine dayanır", () => {
    expect(estimateRouteCostUsd(resolveRoute("placement_home"), 2)).toBeCloseTo(0.06, 5);
    expect(estimateRouteCostUsd(resolveRoute("standard_scene"), 1)).toBeCloseTo(0.06, 5);
    expect(estimateRouteCostUsd(resolveRoute("clothing_try_on"), 2)).toBeGreaterThan(0);
    expect(estimateRouteCostUsd(resolveRoute("background_remove"), 1)).toBeCloseTo(0.02, 5);
    expect(estimateRouteCostUsd(resolveRoute("background_cutout"), 1)).toBe(0);
  });
});
