export const sceneIds = ["white_studio", "wood_table", "lifestyle_indoor", "outdoor"] as const;
export type SceneId = (typeof sceneIds)[number];
export type CompositionStrategy = "hybrid" | "perspective";

export type User = {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
};

export type ImageJob = {
  id: string;
  userId: string;
  objectKey: string;
  bgRemovedObjectKey?: string;
  resultObjectKey?: string;
  finalUrl?: string;
  sceneId?: SceneId;
  kind: "remove_background" | "compose";
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  attempts: number;
  maxAttempts: number;
  nextAttemptAt?: string;
  cancellationRequested: boolean;
  creditCost: number;
  creditRefunded: boolean;
  processingMode?: string;
  qualityNotice?: string;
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
