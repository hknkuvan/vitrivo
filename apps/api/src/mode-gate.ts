import type { AppConfig } from "./config.js";

/**
 * Q08: mod bazlı server-side yayın kapısı.
 * - "on"   → genel kullanıma açık
 * - "beta" → açık ama sonuç "görsel önizleme (beta)" etiketiyle sunulur
 * - "off"  → 503, kredi düşmeden reddedilir
 * Kör QA eşiğini (≥%90 insan kabulü, 0 ağır kimlik hatası) geçmeyen mod Railway'den
 * "beta"/"off" yapılır.
 */
export type ModeGateValue = "on" | "beta" | "off";
export type GatedMode = "professional" | "clothing" | "jewelry" | "home" | "vehicle";

const RANK: Record<ModeGateValue, number> = { off: 0, beta: 1, on: 2 };

export function modeGate(config: AppConfig, mode: GatedMode): ModeGateValue {
  const fromRegistry = config.MODE_GATES[mode] ?? "on";
  if (mode === "clothing") {
    // Q05 CLOTHING_TRYON_MODE ile geriye uyum — daha kısıtlı olan kazanır.
    return RANK[fromRegistry] <= RANK[config.CLOTHING_TRYON_MODE] ? fromRegistry : config.CLOTHING_TRYON_MODE;
  }
  return fromRegistry;
}

/** /health için tüm modların etkin kapısı. */
export function allModeGates(config: AppConfig): Record<GatedMode, ModeGateValue> {
  return {
    professional: modeGate(config, "professional"),
    clothing: modeGate(config, "clothing"),
    jewelry: modeGate(config, "jewelry"),
    home: modeGate(config, "home"),
    vehicle: modeGate(config, "vehicle")
  };
}
