export const sceneIds = ["white_studio", "wood_table", "lifestyle_indoor", "outdoor"] as const;
export type SceneId = (typeof sceneIds)[number];
export type CompositionStrategy = "hybrid" | "perspective";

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
