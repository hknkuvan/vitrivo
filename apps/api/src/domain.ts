export const sceneIds = ["white_studio", "wood_table", "lifestyle_indoor", "outdoor"] as const;
export type SceneId = (typeof sceneIds)[number];
export const visualizationModes = ["clothing", "jewelry", "home", "vehicle"] as const;
export type VisualizationMode = (typeof visualizationModes)[number];

export const visualizationSubtypes = {
  clothing: ["top", "bottom", "dress", "outerwear"],
  jewelry: ["earring", "necklace", "bracelet", "ring"],
  home: ["seating", "table", "lighting", "rug", "wall_art", "decor"],
  vehicle: ["car", "motorcycle", "bicycle", "other"]
} as const;

export type VisualizationSubtype = (typeof visualizationSubtypes)[VisualizationMode][number];

export function parseVisualizationProcessingMode(value?: string) {
  const match = /^visualize:(clothing|jewelry|home|vehicle):([a-z_]+)$/.exec(value ?? "");
  if (!match) return undefined;
  const mode = match[1] as VisualizationMode;
  const subtype = match[2] as VisualizationSubtype;
  if (!(visualizationSubtypes[mode] as readonly string[]).includes(subtype)) return undefined;
  return { mode, subtype };
}

export const angleVariants = ["three_quarter_left", "high_angle", "close_up"] as const;
export type AngleVariant = (typeof angleVariants)[number];

/**
 * Q02: her modun düzenleyeceği alan farklı. İstemci ücretli çağrıdan önce tip güvenli
 * hedef metadata'sı gönderir; backend doğrulamadan üretime başlamaz.
 * - clothing/jewelry → `bodyPart` (yanlış organ reddi)
 * - home → `surface` = floor|wall|table (yanlış oda yüzeyi reddi)
 * - vehicle → `surface` = road|ground (yolsuz araç sahnesi reddi)
 * - jewelry → `anchor` (yerleştirme noktası)
 */
export const placementSurfaces = ["floor", "wall", "table", "ground", "road", "body"] as const;
export type PlacementSurface = (typeof placementSurfaces)[number];

export const bodyParts = ["ear", "neck", "wrist", "finger", "torso", "legs", "full"] as const;
export type BodyPart = (typeof bodyParts)[number];

export type PlacementTarget = {
  region: { x: number; y: number; width: number; height: number };
  surface?: PlacementSurface;
  anchor?: { x: number; y: number };
  bodyPart?: BodyPart;
  /** Q06: isteğe bağlı gerçek ölçü (mm). Yoksa "yaklaşık ölçek" — kesin sığma iddiası yapılmaz. */
  realMeasureMm?: number;
};

/** Q02: modun alttürüne göre beklenen organ; istemci göndermezse güvenli varsayılan, yanlış gönderirse ret. */
export const EXPECTED_BODY_PART: Partial<Record<`${VisualizationMode}:${string}`, BodyPart>> = {
  "jewelry:earring": "ear",
  "jewelry:necklace": "neck",
  "jewelry:bracelet": "wrist",
  "jewelry:ring": "finger",
  "clothing:top": "torso",
  "clothing:bottom": "legs",
  "clothing:dress": "full",
  "clothing:outerwear": "torso"
};

export type User = {
  id: string;
  email: string;
  passwordHash?: string;
  emailVerifiedAt?: string;
  createdAt: string;
};

export type AuthProvider = "apple" | "google";

export type AuthIdentity = {
  provider: AuthProvider;
  providerSubject: string;
  userId: string;
  providerEmail?: string;
  createdAt: string;
  lastLoginAt: string;
};

export type EmailVerificationToken = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
};

/** Q07: sunucu-yönetimli üçlü satış paketinin dayanıklı alt aşamaları. */
export const packStageKeys = ["hero", "scene_lifestyle", "scene_warm"] as const;
export type PackStageKey = (typeof packStageKeys)[number];
export type PackStage = {
  key: PackStageKey;
  status: "pending" | "in_progress" | "completed" | "failed";
  attempts: number;
  resultObjectKey?: string;
  providerTaskId?: string;
  error?: string;
};
export const PACK_STAGE_MAX_ATTEMPTS = 2;
/** Kullanıcıya teslim edilen üç üretken satış görseli. */
export const PACK_DELIVERABLE_STAGES: PackStageKey[] = ["hero", "scene_lifestyle", "scene_warm"];

export type ImageJob = {
  id: string;
  userId: string;
  objectKey: string;
  referenceObjectKeys?: string[];
  bgRemovedObjectKey?: string;
  resultObjectKey?: string;
  thumbnailObjectKey?: string;
  finalUrl?: string;
  sceneId?: SceneId;
  angleVariant?: AngleVariant;
  kind: "remove_background" | "compose" | "angle_variant" | "sales_pack";
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  attempts: number;
  maxAttempts: number;
  nextAttemptAt?: string;
  cancellationRequested: boolean;
  creditCost: number;
  creditRefunded: boolean;
  processingMode?: string;
  /** V26: bu işi üreten mod bazlı router rota anahtarı ve tablo sürümü (gözlemlenebilirlik). */
  route?: string;
  routeVersion?: string;
  /** Q06: ücretli üretimden önce doğrulanmış yerleştirme hedefi (ankraj/ölçek/zemin). */
  placementTarget?: PlacementTarget;
  /** Q07: sales_pack işinin dayanıklı alt aşama durumu. */
  stages?: PackStage[];
  qualityNotice?: string;
  freeCorrectionSuggested?: boolean;
  error?: string;
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
};

export type CreditTransaction = {
  id: string;
  userId: string;
  productId: string;
  transactionId: string;
  creditsAdded: number;
  createdAt: string;
};

/** V10: iş geçmişinden bağımsız, append-only kredi defteri kaydı. */
export const creditLedgerEntryTypes = ["purchase", "welcome", "admin_grant", "spend", "refund", "apple_refund"] as const;
export type CreditLedgerEntryType = (typeof creditLedgerEntryTypes)[number];
export type CreditLedgerEntry = {
  id: string;
  userId: string;
  entryType: CreditLedgerEntryType;
  /** İşaretli: kredi eklenince +, harcanınca -. */
  amount: number;
  balanceAfter?: number;
  /** job_id / Apple transaction_id / product_id. */
  reference?: string;
  note?: string;
  createdAt: string;
};

export type AuthSession = {
  id: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
};

export type PasswordResetToken = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
};
