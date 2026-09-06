export const sceneIds = ["white_studio", "wood_table", "lifestyle_indoor", "outdoor"] as const;
export type SceneId = (typeof sceneIds)[number];
export type CompositionStrategy = "hybrid" | "perspective";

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

export type ImageJob = {
  id: string;
  userId: string;
  objectKey: string;
  referenceObjectKeys?: string[];
  bgRemovedObjectKey?: string;
  resultObjectKey?: string;
  finalUrl?: string;
  sceneId?: SceneId;
  angleVariant?: AngleVariant;
  kind: "remove_background" | "compose" | "angle_variant";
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
  qualityNotice?: string;
  freeCorrectionSuggested?: boolean;
  error?: string;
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
