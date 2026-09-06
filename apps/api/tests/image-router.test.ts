import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import {
  ROUTE_TABLE_VERSION,
  estimateRouteCostUsd,
  resolveRoute,
  routeForVisualization,
  routeProviderConfigured
} from "../src/services/image-router.js";

describe("image-router (V26)", () => {
  it("her mod için tam provider/model sonucu sabittir", () => {
    expect(resolveRoute("background_remove")).toMatchObject({ provider: "removebg" });
    expect(resolveRoute("identity_lock")).toMatchObject({ provider: "openai", model: "gpt-image-2" });
    expect(resolveRoute("professional_reshoot")).toMatchObject({ provider: "openai", model: "gpt-image-2" });
    expect(resolveRoute("clothing_try_on")).toMatchObject({ provider: "openai", model: "gpt-image-2", beta: true });
    expect(resolveRoute("placement_jewelry")).toMatchObject({ provider: "bfl", model: "flux-2-pro" });
    expect(resolveRoute("placement_home")).toMatchObject({ provider: "bfl", model: "flux-2-pro" });
    expect(resolveRoute("placement_vehicle")).toMatchObject({ provider: "bfl", model: "flux-2-pro" });
    expect(resolveRoute("standard_scene")).toMatchObject({ provider: "bfl", model: "flux-2-klein-9b" });
    expect(ROUTE_TABLE_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });

  it("negatif: profesyonel çekim FLUX'a gitmez", () => {
    const r = resolveRoute("professional_reshoot");
    expect(r.provider).not.toBe("bfl");
    expect(r.model).not.toMatch(/flux/);
  });

  it("negatif: takı/ev/araç Klein'a gitmez", () => {
    for (const key of ["placement_jewelry", "placement_home", "placement_vehicle"] as const) {
      expect(resolveRoute(key).model).not.toMatch(/klein/);
      expect(resolveRoute(key).model).toBe("flux-2-pro");
    }
  });

  it("negatif: kıyafet denemesi FLUX/FASHN'a gitmez, gpt-image-2'de kalır", () => {
    const r = resolveRoute("clothing_try_on");
    expect(r.provider).toBe("openai");
    expect(r.model).not.toMatch(/flux|fashn|tryon/i);
  });

  it("negatif: arka plan kesimi üretken modele gitmez", () => {
    const r = resolveRoute("background_remove");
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
    const noKeys = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "", BFL_API_KEY: "", REMOVE_BG_API_KEY: "" });
    expect(routeProviderConfigured(resolveRoute("clothing_try_on"), noKeys)).toBe(false);
    expect(routeProviderConfigured(resolveRoute("placement_jewelry"), noKeys)).toBe(false);
    expect(routeProviderConfigured(resolveRoute("background_remove"), noKeys)).toBe(false);

    const withKeys = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "o", BFL_API_KEY: "b", REMOVE_BG_API_KEY: "r" });
    expect(routeProviderConfigured(resolveRoute("clothing_try_on"), withKeys)).toBe(true);
    expect(routeProviderConfigured(resolveRoute("placement_home"), withKeys)).toBe(true);
  });

  it("V05: rezervasyon tutarı seçilen gerçek modele göre hesaplanır", () => {
    // flux-2-pro tek referansta ~0.045, iki referansta ~0.060 (PLAN fiyat tablosu).
    expect(estimateRouteCostUsd(resolveRoute("placement_home"), 2)).toBeCloseTo(0.06, 5);
    expect(estimateRouteCostUsd(resolveRoute("standard_scene"), 1)).toBeCloseTo(0.017, 5);
    expect(estimateRouteCostUsd(resolveRoute("clothing_try_on"), 2)).toBeGreaterThan(0);
  });
});
