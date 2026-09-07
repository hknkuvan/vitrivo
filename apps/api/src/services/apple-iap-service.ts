import { readFile } from "node:fs/promises";
import path from "node:path";
import { Environment, SignedDataVerifier, type JWSTransactionDecodedPayload } from "@apple/app-store-server-library";
import type { AppConfig } from "../config.js";

export const CREDIT_PRODUCTS = {
  "com.hakankuvan.vitrivo.credits.10": 10,
  "com.hakankuvan.vitrivo.credits.30": 30,
  "com.hakankuvan.vitrivo.credits.100": 100
} as const;

export type CreditProductId = keyof typeof CREDIT_PRODUCTS;

export class AppleIapError extends Error {
  constructor(message: string, readonly code: string, readonly statusCode = 400) {
    super(message);
  }
}

export class AppleIapService {
  private rootCertificates?: Promise<Buffer[]>;

  constructor(private readonly config: AppConfig) {}

  isConfigured() {
    return Boolean(this.config.APPLE_APP_ID);
  }

  products() {
    return Object.entries(CREDIT_PRODUCTS).map(([productId, credits]) => ({ product_id: productId, credits }));
  }

  async verify(signedTransactionInfo: string, expectedUserId: string): Promise<{
    transactionId: string;
    productId: CreditProductId;
    credits: number;
    environment: string;
  }> {
    if (!this.config.APPLE_APP_ID) {
      throw new AppleIapError("Apple uygulama kimliği sunucu ortamına eklenmemiş.", "IAP_NOT_CONFIGURED", 503);
    }

    const roots = await (this.rootCertificates ??= this.loadRootCertificates());
    let decoded: JWSTransactionDecodedPayload | undefined;
    let lastError: unknown;
    for (const environment of [Environment.PRODUCTION, Environment.SANDBOX]) {
      try {
        decoded = await new SignedDataVerifier(
          roots,
          true,
          environment,
          this.config.APPLE_BUNDLE_ID,
          environment === Environment.PRODUCTION ? this.config.APPLE_APP_ID : undefined
        ).verifyAndDecodeTransaction(signedTransactionInfo);
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!decoded) {
      console.warn("Apple transaction verification failed", lastError instanceof Error ? lastError.message : "unknown error");
      throw new AppleIapError("Apple satın alma imzası doğrulanamadı.", "INVALID_APPLE_TRANSACTION", 422);
    }
    if (!decoded.transactionId || !decoded.productId) throw new AppleIapError("Apple işlem bilgileri eksik.", "INVALID_APPLE_TRANSACTION", 422);
    if (!(decoded.productId in CREDIT_PRODUCTS)) throw new AppleIapError("Bilinmeyen kredi paketi.", "UNKNOWN_IAP_PRODUCT", 422);
    if (decoded.revocationDate) throw new AppleIapError("Bu satın alma Apple tarafından iade edilmiş.", "REVOKED_APPLE_TRANSACTION", 422);
    if (decoded.appAccountToken?.toLowerCase() !== expectedUserId.toLowerCase()) {
      throw new AppleIapError("Satın alma bu Vitrivo hesabına ait değil.", "IAP_ACCOUNT_MISMATCH", 403);
    }
    const productId = decoded.productId as CreditProductId;
    return {
      transactionId: decoded.transactionId,
      productId,
      credits: CREDIT_PRODUCTS[productId] * Math.max(1, decoded.quantity ?? 1),
      environment: String(decoded.environment ?? "Unknown")
    };
  }

  private async loadRootCertificates() {
    const root = path.resolve(process.cwd(), "src/assets/apple-root-certs");
    return Promise.all([
      readFile(path.join(root, "AppleRootCA-G2.cer")),
      readFile(path.join(root, "AppleRootCA-G3.cer"))
    ]);
  }
}
