import type { AppConfig } from "../config.js";
import type { VisualizationMode } from "../domain.js";
import { estimateBflCostUsd, GPT_IMAGE_2_ESTIMATED_USD } from "./pricing.js";

/**
 * V26: tek global `BFL_IMAGE_MODEL` yerine mod bazlı, sunucu tarafında sabit sağlayıcı/model
 * tablosu. İstek gövdesi model seçimini değiştiremez; her iş bu tablonun sürümünü metadata'da
 * saklar. Premium rotalar sağlayıcı yoksa açık 503 döner — asla sessiz fallback yapmaz.
 */
export const ROUTE_TABLE_VERSION = "2026-09-06-r1";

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

export type RouteProvider = "removebg" | "openai" | "bfl" | "local";

export type ResolvedRoute = {
  key: RouteKey;
  provider: RouteProvider;
  model: string;
  /** true = ilk sürüm beta kalitesi; kullanıcıya "önizleme" olarak sunulur. */
  beta: boolean;
};

const TABLE: Record<RouteKey, Omit<ResolvedRoute, "key">> = {
  background_remove: { provider: "removebg", model: "removebg-product", beta: false },
  identity_lock: { provider: "openai", model: "gpt-image-2", beta: false },
  professional_reshoot: { provider: "openai", model: "gpt-image-2", beta: false },
  clothing_try_on: { provider: "openai", model: "gpt-image-2", beta: true },
  placement_jewelry: { provider: "bfl", model: "flux-2-pro", beta: false },
  placement_home: { provider: "bfl", model: "flux-2-pro", beta: false },
  placement_vehicle: { provider: "bfl", model: "flux-2-pro", beta: false },
  angle_variant_supported: { provider: "bfl", model: "flux-2-pro", beta: false },
  standard_scene: { provider: "bfl", model: "flux-2-klein-9b", beta: false }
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
    case "bfl":
      return Boolean(config.BFL_API_KEY);
    case "local":
      return true;
  }
}

/** V05: seçilen gerçek modele ve referans sayısına göre atomik rezervasyon tutarı. */
export function estimateRouteCostUsd(route: ResolvedRoute, referenceCount: number): number {
  if (route.provider === "bfl") return estimateBflCostUsd(route.model as never, referenceCount);
  if (route.provider === "openai") return GPT_IMAGE_2_ESTIMATED_USD;
  return 0;
}
