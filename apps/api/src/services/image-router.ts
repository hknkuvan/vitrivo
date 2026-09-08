import type { AppConfig } from "../config.js";
import type { VisualizationMode } from "../domain.js";
import { GPT_IMAGE_2_ESTIMATED_USD, GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD } from "./pricing.js";

/**
 * V26/V31: mod bazlı, sunucu tarafında sabit sağlayıcı/model tablosu. İstek gövdesi model
 * seçimini değiştiremez; her iş bu tablonun sürümünü metadata'da saklar.
 *
 * V31 kararı: üretken modlar OpenAI `gpt-image-2` motorunda birleşti. Sahne modları
 * production'da `quality=medium`; kullanıcının onayladığı nihai beyaz-fon temizliği
 * `quality=low`. Dahili alfa kesimi ise üretken olmayan sağlayıcı rotasında kalır.
 */
export const ROUTE_TABLE_VERSION = "2026-09-08-r5";

export type RouteKey =
  | "background_remove"
  | "background_cutout"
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
  // Kullanıcıya sunulan arka plan temizleme artık nihai beyaz-fon GPT edit'idir.
  // Dahili sahne kompoziti için gereken alfa kesimi ayrı ve üretken olmayan rotada kalır.
  background_remove: { provider: "openai", model: "gpt-image-2", beta: false },
  background_cutout: { provider: "removebg", model: "removebg-product", beta: false },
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
  if (route.key === "background_remove") return GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD;
  if (route.provider === "openai") return GPT_IMAGE_2_ESTIMATED_USD;
  return 0;
}
