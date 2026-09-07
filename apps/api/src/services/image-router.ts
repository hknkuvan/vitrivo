import type { AppConfig } from "../config.js";
import type { VisualizationMode } from "../domain.js";
import { GPT_IMAGE_2_ESTIMATED_USD } from "./pricing.js";

/**
 * V26/V31: mod bazlı, sunucu tarafında sabit sağlayıcı/model tablosu. İstek gövdesi model
 * seçimini değiştiremez; her iş bu tablonun sürümünü metadata'da saklar.
 *
 * V31 kararı: arka plan kaldırma dışındaki BÜTÜN üretken modlar tek motorda birleşti —
 * OpenAI `gpt-image-2`, production'da sabit `quality=medium`. FLUX/BFL ve Azure MAI
 * rotaları kaldırıldı; premium rotalar sağlayıcı yoksa açık 503 döner, sessiz fallback yok.
 */
export const ROUTE_TABLE_VERSION = "2026-09-07-r3";

export type RouteKey =
  | "background_remove"
  | "identity_lock"
  | "professional_reshoot"
  | "clothing_try_on"
  | "placement_jewelry"
  | "placement_home"
  | "placement_vehicle"
  | "angle_variant_supported"
  | "standard_scene";

export type RouteProvider = "removebg" | "openai" | "local";

export type ResolvedRoute = {
  key: RouteKey;
  provider: RouteProvider;
  model: string;
  /** true = ilk sürüm beta kalitesi; kullanıcıya "önizleme" olarak sunulur. */
  beta: boolean;
};

const GENERATIVE = { provider: "openai", model: "gpt-image-2" } as const;

const TABLE: Record<RouteKey, Omit<ResolvedRoute, "key">> = {
  background_remove: { provider: "removebg", model: "removebg-product", beta: false },
  identity_lock: { ...GENERATIVE, beta: false },
  professional_reshoot: { ...GENERATIVE, beta: false },
  clothing_try_on: { ...GENERATIVE, beta: true },
  placement_jewelry: { ...GENERATIVE, beta: false },
  placement_home: { ...GENERATIVE, beta: false },
  placement_vehicle: { ...GENERATIVE, beta: false },
  angle_variant_supported: { ...GENERATIVE, beta: false },
  standard_scene: { ...GENERATIVE, beta: false }
};

export function resolveRoute(key: RouteKey): ResolvedRoute {
  return { key, ...TABLE[key] };
}

export function routeForVisualization(mode: VisualizationMode): RouteKey {
  switch (mode) {
    case "clothing":
      return "clothing_try_on";
    case "jewelry":
      return "placement_jewelry";
    case "home":
      return "placement_home";
    case "vehicle":
      return "placement_vehicle";
  }
}

/** Bu rotanın sağlayıcısı gerçekten yapılandırılmış mı? Değilse çağıran açık 503 döndürmeli. */
export function routeProviderConfigured(route: ResolvedRoute, config: AppConfig): boolean {
  switch (route.provider) {
    case "removebg":
      return Boolean(config.REMOVE_BG_API_KEY);
    case "openai":
      return Boolean(config.OPENAI_API_KEY);
    case "local":
      return true;
  }
}

/** V05: seçilen gerçek modele ve referans sayısına göre atomik rezervasyon tutarı. */
export function estimateRouteCostUsd(route: ResolvedRoute, _referenceCount: number): number {
  if (route.provider === "openai") return GPT_IMAGE_2_ESTIMATED_USD;
  return 0;
}
