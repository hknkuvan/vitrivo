import { randomUUID } from "node:crypto";
import postgres, { type Sql, type TransactionSql } from "postgres";
import type { AppConfig } from "./config.js";
import type { AuthIdentity, AuthProvider, AuthSession, CreditLedgerEntry, CreditLedgerEntryType, CreditTransaction, EmailVerificationToken, ImageJob, PasswordResetToken, User } from "./domain.js";

export interface Store {
  createUser(user: User): Promise<void>;
  findUserByEmail(email: string): Promise<User | undefined>;
  findUserById(userId: string): Promise<User | undefined>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  markEmailVerified(userId: string): Promise<void>;
  findAuthIdentity(provider: AuthProvider, providerSubject: string): Promise<AuthIdentity | undefined>;
  linkAuthIdentity(identity: AuthIdentity): Promise<void>;
  touchAuthIdentity(provider: AuthProvider, providerSubject: string): Promise<void>;
  listAuthProviders(userId: string): Promise<AuthProvider[]>;
  deleteUser(userId: string): Promise<void>;
  createSession(session: AuthSession): Promise<void>;
  isSessionActive(sessionId: string, userId: string): Promise<boolean>;
  revokeSession(sessionId: string, userId: string): Promise<void>;
  revokeAllSessions(userId: string): Promise<void>;
  createPasswordResetToken(token: PasswordResetToken): Promise<void>;
  consumePasswordResetToken(tokenHash: string): Promise<string | undefined>;
  createEmailVerificationToken(token: EmailVerificationToken): Promise<void>;
  consumeEmailVerificationToken(tokenHash: string): Promise<string | undefined>;
  creditBalance(userId: string): Promise<number>;
  /** V10: yönetici/dev/script kredi ekler ve `admin_grant` (varsayılan) defter kaydı yazar. */
  addCredits(userId: string, amount: number, ledger?: { entryType?: CreditLedgerEntryType; reference?: string; note?: string }): Promise<number>;
  consumeCredits(userId: string, amount: number): Promise<boolean>;
  grantPurchasedCredits(transaction: CreditTransaction): Promise<{ balance: number; credited: boolean }>;
  listCreditTransactions(userId: string): Promise<CreditTransaction[]>;
  /**
   * V10: iş geçmişinden bağımsız kredi defteri. Harcama/iade kayıtları ilgili
   * balance mutasyonuyla aynı transaction'da yazılır; satın alma/hoş geldin/Apple
   * iadesi `(entry_type, reference)` benzersiz indeksiyle idempotenttir.
   */
  listCreditLedger(userId: string, limit: number, beforeCreatedAt?: string): Promise<CreditLedgerEntry[]>;
  /**
   * V09: Apple imzalı iade/iptal bildirimi — krediyi düşer (0'ın altına inmez) ve tek
   * `apple_refund` defter kaydı yazar. Aynı transaction_id ikinci kez işlenmez.
   */
  applyAppleRefund(userId: string, transactionId: string, credits: number, note: string): Promise<{ applied: boolean; balance: number }>;
  /** V09: Apple işlem kimliğinden krediyi satın alan kullanıcıyı + verilen kredi miktarını bulur. */
  findPurchaseUserByTransaction(transactionId: string): Promise<{ userId: string; credits: number } | undefined>;
  registerObject(objectKey: string, userId: string): Promise<void>;
  listObjectsForUser(userId: string): Promise<string[]>;
  ownsObject(objectKey: string, userId: string): Promise<boolean>;
  saveJob(job: ImageJob): Promise<void>;
  getJob(jobId: string): Promise<ImageJob | undefined>;
  listJobsForUser(userId: string): Promise<ImageJob[]>;
  /** Madde 6: cursor tabanlı sayfa (created_at desc). `beforeCreatedAt` verilirse yalnız ondan eski işler. */
  listJobsPage(userId: string, limit: number, beforeCreatedAt?: string): Promise<ImageJob[]>;
  claimNextJob(workerId: string): Promise<ImageJob | undefined>;
  requestJobCancellation(jobId: string, userId: string): Promise<ImageJob | undefined>;
  refundJobCredit(jobId: string): Promise<boolean>;
  /**
   * Q07: kısmi iade — sales_pack teslim edilemeyen görsel başına. Tek ledger olayı
   * (`credit_refunded` bir kez set edilir); `amount` job.creditCost ile sınırlanır.
   */
  refundJobCreditAmount(jobId: string, amount: number): Promise<boolean>;
  countJobsSince(userId: string, since: string): Promise<number>;
  /** Tüm kullanıcılar toplamında, belirtilen zamandan beri oluşturulmuş iş sayısı — global bütçe kapağı için. */
  countAllJobsSince(since: string): Promise<number>;
  /** V04: kredi düşümü + iş kaydı atomik. false = yetersiz bakiye, kredi düşmedi, iş kaydedilmedi. */
  consumeCreditsAndSaveJob(userId: string, amount: number, job: ImageJob): Promise<boolean>;
  /** V04 batch: tek kredi düşümü + birden fazla iş kaydı, tümü ya da hiçbiri. */
  consumeCreditsAndSaveJobs(userId: string, amount: number, jobs: ImageJob[]): Promise<boolean>;
  /**
   * V05: ücretli bir sağlayıcı çağrısından ÖNCE atomik tahmini bütçe ayırır. `dailyCapUsd` aşılırsa
   * `reserved: false` döner (üretim hiç başlamaz). Sırlar/görseller değil, yalnız provider/operation
   * adı ve tahmini tutar kaydedilir.
   */
  reserveBudget(provider: string, operation: string, estimatedUsd: number, dailyCapUsd: number): Promise<{ reserved: boolean; reservationId?: string }>;
  /** Gerçek kullanım biliniyorsa rezervasyonu kesin tutara uzlaştırır (fazlası günlük toplamdan düşer). */
  settleBudget(reservationId: string, actualUsd: number): Promise<void>;
  /** Ücretli çağrı başlamadan iş kesildiyse rezervasyonu tamamen serbest bırakır. */
  releaseBudget(reservationId: string): Promise<void>;
  /** Deletes object-ownership rows past their retention window and terminal jobs older than it. Expired object keys are also enqueued for byte deletion (V11). */
  purgeExpired(): Promise<{ objectsDeleted: number; jobsDeleted: number }>;
  /**
   * V11: dayanıklı silme kuyruğu. Nesne baytları silinemezse (ağ/5xx/kota) kayıt
   * burada kalır; sweeper geri-çekilmeli yeniden dener. `enqueueDeletion` idempotenttir.
   */
  enqueueDeletion(objectKey: string, reason: string): Promise<void>;
  /** Zamanı gelmiş silmeleri alır; her birinin denemesini artırır ve backoff ile erteler. */
  claimDueDeletions(limit: number): Promise<Array<{ objectKey: string; attempts: number }>>;
  resolveDeletion(objectKey: string): Promise<void>;
  /** Hatayı kaydeder; 10 denemeden sonra kaydı düşürür (kalıcı hata — operatör logdan görür). */
  failDeletion(objectKey: string, error: string): Promise<void>;
  /**
   * V06: gerçekten hâlâ işlenmekte olan bir işin `updated_at`'ini tazeler — worker bunu uzun
   * süren üretimler sırasında periyodik çağırır ki stale-job eşiği (8 dk) yanlışlıkla başka bir
   * worker'ın aynı işi çift işlemesine yol açmasın. İş artık 'processing' değilse (iptal/tamamlanma) no-op.
   */
  touchJob(jobId: string): Promise<void>;
  /** Madde 7: cihaz Expo push token'ını kullanıcıya bağlar (aynı token varsa günceller). */
  savePushToken(userId: string, token: string, platform: string, language: string): Promise<void>;
  /** Cihaz çıkış yaptığında / token yenilendiğinde eski kaydı siler. */
  deletePushToken(token: string): Promise<void>;
  listPushTokensForUser(userId: string): Promise<PushToken[]>;
  /** Madde 7: iş başına tek bildirim — ilk çağrıda true (kayıt eklendi), sonrakilerde false. */
  markJobNotified(jobId: string, status: string): Promise<boolean>;
  /** V23: readiness kontrolü — deponun gerçekten erişilebilir olduğunu doğrular (Postgres'te `select 1`). */
  ping(): Promise<boolean>;
  /**
   * V04: idempotency anahtarını atomik rezerve eder. `fresh: true` → çağıran isteği
   * ilk kez işliyor. `fresh: false` → aynı (userId, key) daha önce görüldü; `pending`
   * ise henüz sonuç yok, aksi halde `status`/`body` saklı yanıttır.
   */
  beginIdempotent(userId: string, key: string, path: string): Promise<{ fresh: true } | { fresh: false; pending: boolean; status?: number; body?: unknown }>;
  finishIdempotent(userId: string, key: string, status: number, body: unknown): Promise<void>;
  abortIdempotent(userId: string, key: string): Promise<void>;
  /**
   * V24: parmak izi (normalize e-posta/subject SHA-256'sı) başına ömür boyu tek
   * hoş geldin kredisi. İlk çağrıda true (kayıt eklendi) — kredi verilir; hesap
   * silinip aynı kimlikle yeniden açılırsa false döner.
   */
  claimWelcomeGrant(fingerprint: string): Promise<boolean>;
}

export type PushToken = { token: string; language: string };

/** Yalnız consumeCreditsAndSaveJob(s) transaction'ını rollback'e sokmak için kullanılan yerel sinyal. */
class InsufficientCreditsError extends Error {}

/**
 * V06: bir 'processing' işin, hâlâ aktif işlendiği varsayılmadan önce ne kadar süre sessiz
 * kalabileceği. PostgresStore.claimNextJob'daki `interval '8 minutes'` ile SENKRON tutulmalı —
 * biri değişirse diğeri de değişmeli. Worker bu eşiği aşmadan `touchJob` ile updated_at'i tazeler.
 */
const STALE_PROCESSING_MS = 8 * 60 * 1000;

export class MemoryStore implements Store {
  constructor(private readonly retentionDays = 30) {}
  private readonly users = new Map<string, User>();
  private readonly userIdsByEmail = new Map<string, string>();
  private readonly credits = new Map<string, number>();
  private readonly jobs = new Map<string, ImageJob>();
  private readonly objectOwners = new Map<string, string>();
  private readonly objectExpiresAt = new Map<string, number>();
  private readonly sessions = new Map<string, AuthSession & { revokedAt?: string }>();
  private readonly passwordResetTokens = new Map<string, PasswordResetToken & { usedAt?: string }>();
  private readonly emailVerificationTokens = new Map<string, EmailVerificationToken & { usedAt?: string }>();
  private readonly authIdentities = new Map<string, AuthIdentity>();
  private readonly creditTransactions = new Map<string, CreditTransaction>();
  private readonly creditLedger: CreditLedgerEntry[] = [];
  private readonly pushTokens = new Map<string, { userId: string; platform: string; language: string }>();

  private appendLedger(userId: string, entryType: CreditLedgerEntryType, amount: number, reference?: string, note?: string) {
    // Grant türlerinde (entry_type, reference) idempotent — Postgres benzersiz indeksiyle eşdeğer.
    if (reference && (entryType === "purchase" || entryType === "welcome" || entryType === "apple_refund")) {
      if (this.creditLedger.some((entry) => entry.entryType === entryType && entry.reference === reference)) return;
    }
    this.creditLedger.push({
      id: randomUUID(), userId, entryType, amount, reference, note,
      balanceAfter: this.credits.get(userId) ?? 0,
      createdAt: new Date().toISOString()
    });
  }
  private readonly jobNotifications = new Set<string>();

  async createUser(user: User) {
    this.users.set(user.id, user);
    this.userIdsByEmail.set(user.email, user.id);
    this.credits.set(user.id, 0);
  }

  async findUserByEmail(email: string) {
    const id = this.userIdsByEmail.get(email);
    return id ? this.users.get(id) : undefined;
  }

  async findUserById(userId: string) {
    return this.users.get(userId);
  }

  async updatePassword(userId: string, passwordHash: string) {
    const user = this.users.get(userId);
    if (!user) throw new Error("Kullanıcı bulunamadı.");
    this.users.set(userId, { ...user, passwordHash });
  }

  async markEmailVerified(userId: string) {
    const user = this.users.get(userId);
    if (!user) throw new Error("Kullanıcı bulunamadı.");
    this.users.set(userId, { ...user, emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString() });
  }

  async findAuthIdentity(provider: AuthProvider, providerSubject: string) {
    return this.authIdentities.get(`${provider}:${providerSubject}`);
  }

  async linkAuthIdentity(identity: AuthIdentity) {
    this.authIdentities.set(`${identity.provider}:${identity.providerSubject}`, identity);
  }

  async touchAuthIdentity(provider: AuthProvider, providerSubject: string) {
    const key = `${provider}:${providerSubject}`;
    const identity = this.authIdentities.get(key);
    if (identity) this.authIdentities.set(key, { ...identity, lastLoginAt: new Date().toISOString() });
  }

  async listAuthProviders(userId: string) {
    return [...this.authIdentities.values()].filter((identity) => identity.userId === userId).map((identity) => identity.provider);
  }

  async deleteUser(userId: string) {
    const user = this.users.get(userId);
    if (!user) return;
    this.users.delete(userId);
    this.userIdsByEmail.delete(user.email);
    this.credits.delete(userId);
    for (const [id, session] of this.sessions) if (session.userId === userId) this.sessions.delete(id);
    for (const [hash, token] of this.passwordResetTokens) if (token.userId === userId) this.passwordResetTokens.delete(hash);
    for (const [hash, token] of this.emailVerificationTokens) if (token.userId === userId) this.emailVerificationTokens.delete(hash);
    for (const [key, identity] of this.authIdentities) if (identity.userId === userId) this.authIdentities.delete(key);
    for (const [id, job] of this.jobs) if (job.userId === userId) this.jobs.delete(id);
    for (const [key, owner] of this.objectOwners) if (owner === userId) this.objectOwners.delete(key);
    for (const [token, entry] of this.pushTokens) if (entry.userId === userId) this.pushTokens.delete(token);
  }

  async createSession(session: AuthSession) {
    this.sessions.set(session.id, session);
  }

  async isSessionActive(sessionId: string, userId: string) {
    const session = this.sessions.get(sessionId);
    return Boolean(session && session.userId === userId && !session.revokedAt && new Date(session.expiresAt) > new Date());
  }

  async revokeSession(sessionId: string, userId: string) {
    const session = this.sessions.get(sessionId);
    if (session?.userId === userId) this.sessions.set(sessionId, { ...session, revokedAt: new Date().toISOString() });
  }

  async revokeAllSessions(userId: string) {
    for (const [id, session] of this.sessions) {
      if (session.userId === userId) this.sessions.set(id, { ...session, revokedAt: new Date().toISOString() });
    }
  }

  async createPasswordResetToken(token: PasswordResetToken) {
    this.passwordResetTokens.set(token.tokenHash, token);
  }

  async consumePasswordResetToken(tokenHash: string) {
    const token = this.passwordResetTokens.get(tokenHash);
    if (!token || token.usedAt || new Date(token.expiresAt) <= new Date()) return undefined;
    this.passwordResetTokens.set(tokenHash, { ...token, usedAt: new Date().toISOString() });
    return token.userId;
  }

  async createEmailVerificationToken(token: EmailVerificationToken) {
    for (const [hash, existing] of this.emailVerificationTokens) {
      if (existing.userId === token.userId && !existing.usedAt) this.emailVerificationTokens.set(hash, { ...existing, usedAt: new Date().toISOString() });
    }
    this.emailVerificationTokens.set(token.tokenHash, token);
  }

  async consumeEmailVerificationToken(tokenHash: string) {
    const token = this.emailVerificationTokens.get(tokenHash);
    if (!token || token.usedAt || new Date(token.expiresAt) <= new Date()) return undefined;
    this.emailVerificationTokens.set(tokenHash, { ...token, usedAt: new Date().toISOString() });
    return token.userId;
  }

  async creditBalance(userId: string) {
    return this.credits.get(userId) ?? 0;
  }

  async addCredits(userId: string, amount: number, ledger?: { entryType?: CreditLedgerEntryType; reference?: string; note?: string }) {
    const entryType = ledger?.entryType ?? "admin_grant";
    // Grant türlerinde (entry_type, reference) idempotent — ikinci kez bakiyeyi de artırmaz.
    if (ledger?.reference && (entryType === "purchase" || entryType === "welcome" || entryType === "apple_refund")
      && this.creditLedger.some((entry) => entry.entryType === entryType && entry.reference === ledger.reference)) {
      return this.creditBalance(userId);
    }
    const balance = (await this.creditBalance(userId)) + amount;
    this.credits.set(userId, balance);
    if (amount !== 0) this.appendLedger(userId, entryType, amount, ledger?.reference, ledger?.note);
    return balance;
  }

  async consumeCredits(userId: string, amount: number) {
    const balance = await this.creditBalance(userId);
    if (amount < 1 || balance < amount) return false;
    this.credits.set(userId, balance - amount);
    return true;
  }

  async grantPurchasedCredits(transaction: CreditTransaction) {
    if (this.creditTransactions.has(transaction.transactionId)) {
      return { balance: await this.creditBalance(transaction.userId), credited: false };
    }
    this.creditTransactions.set(transaction.transactionId, transaction);
    // addCredits'i ATLAR (yoksa çift defter kaydı) — bakiyeyi doğrudan artırır, defterе purchase/welcome yazar.
    const balance = (await this.creditBalance(transaction.userId)) + transaction.creditsAdded;
    this.credits.set(transaction.userId, balance);
    this.appendLedger(transaction.userId, transaction.productId === "welcome" ? "welcome" : "purchase", transaction.creditsAdded, transaction.transactionId, transaction.productId);
    return { balance, credited: true };
  }

  async listCreditTransactions(userId: string) {
    return [...this.creditTransactions.values()]
      .filter((transaction) => transaction.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listCreditLedger(userId: string, limit: number, beforeCreatedAt?: string) {
    return this.creditLedger
      .filter((entry) => entry.userId === userId && (!beforeCreatedAt || entry.createdAt < beforeCreatedAt))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .slice(0, Math.max(0, limit));
  }

  async findPurchaseUserByTransaction(transactionId: string) {
    const entry = this.creditLedger.find((item) => item.entryType === "purchase" && item.reference === transactionId);
    return entry ? { userId: entry.userId, credits: entry.amount } : undefined;
  }

  async applyAppleRefund(userId: string, transactionId: string, credits: number, note: string) {
    if (this.creditLedger.some((entry) => entry.entryType === "apple_refund" && entry.reference === transactionId)) {
      return { applied: false, balance: await this.creditBalance(userId) };
    }
    const current = this.credits.get(userId) ?? 0;
    const deducted = Math.min(current, Math.max(0, Math.round(credits)));
    this.credits.set(userId, current - deducted);
    this.appendLedger(userId, "apple_refund", -deducted, transactionId, note);
    return { applied: true, balance: current - deducted };
  }

  async registerObject(objectKey: string, userId: string) {
    this.objectOwners.set(objectKey, userId);
    this.objectExpiresAt.set(objectKey, Date.now() + this.retentionDays * 86_400_000);
  }

  async ownsObject(objectKey: string, userId: string) {
    const expiresAt = this.objectExpiresAt.get(objectKey);
    if (expiresAt !== undefined && expiresAt <= Date.now()) return false;
    return this.objectOwners.get(objectKey) === userId;
  }

  async listObjectsForUser(userId: string) {
    const now = Date.now();
    return [...this.objectOwners.entries()]
      .filter(([key, owner]) => owner === userId && (this.objectExpiresAt.get(key) ?? Infinity) > now)
      .map(([key]) => key);
  }

  async saveJob(job: ImageJob) {
    this.jobs.set(job.id, job);
  }

  async getJob(jobId: string) {
    return this.jobs.get(jobId);
  }

  async listJobsForUser(userId: string) {
    return [...this.jobs.values()]
      .filter((job) => job.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listJobsPage(userId: string, limit: number, beforeCreatedAt?: string) {
    return [...this.jobs.values()]
      .filter((job) => job.userId === userId && (!beforeCreatedAt || job.createdAt < beforeCreatedAt))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, Math.max(0, limit));
  }

  async claimNextJob(_workerId: string) {
    const now = new Date();
    const job = [...this.jobs.values()].find((candidate) =>
      (candidate.status === "pending" && (!candidate.nextAttemptAt || new Date(candidate.nextAttemptAt) <= now)) ||
      (candidate.status === "processing" && new Date(candidate.updatedAt).getTime() < now.getTime() - STALE_PROCESSING_MS)
    );
    if (!job) return undefined;
    const claimed = { ...job, status: "processing" as const, attempts: job.attempts + 1, updatedAt: now.toISOString() };
    this.jobs.set(job.id, claimed);
    return claimed;
  }

  async touchJob(jobId: string) {
    const job = this.jobs.get(jobId);
    if (job && job.status === "processing") this.jobs.set(jobId, { ...job, updatedAt: new Date().toISOString() });
  }

  async savePushToken(userId: string, token: string, platform: string, language: string) {
    this.pushTokens.set(token, { userId, platform, language });
  }

  async deletePushToken(token: string) {
    this.pushTokens.delete(token);
  }

  async listPushTokensForUser(userId: string) {
    return [...this.pushTokens.entries()]
      .filter(([, entry]) => entry.userId === userId)
      .map(([token, entry]) => ({ token, language: entry.language }));
  }

  async markJobNotified(jobId: string, _status: string) {
    if (this.jobNotifications.has(jobId)) return false;
    this.jobNotifications.add(jobId);
    return true;
  }

  async ping() {
    return true;
  }

  private readonly idempotency = new Map<string, { path: string; status?: number; body?: unknown; createdAt: number }>();

  async beginIdempotent(userId: string, key: string, path: string) {
    const mapKey = `${userId}:${key}`;
    const existing = this.idempotency.get(mapKey);
    if (existing) return { fresh: false as const, pending: existing.status === undefined, status: existing.status, body: existing.body };
    this.idempotency.set(mapKey, { path, createdAt: Date.now() });
    return { fresh: true as const };
  }

  async finishIdempotent(userId: string, key: string, status: number, body: unknown) {
    const mapKey = `${userId}:${key}`;
    const existing = this.idempotency.get(mapKey);
    if (existing) this.idempotency.set(mapKey, { ...existing, status, body });
  }

  async abortIdempotent(userId: string, key: string) {
    const mapKey = `${userId}:${key}`;
    if (this.idempotency.get(mapKey)?.status === undefined) this.idempotency.delete(mapKey);
  }

  private readonly welcomeGrants = new Set<string>();

  async claimWelcomeGrant(fingerprint: string) {
    if (this.welcomeGrants.has(fingerprint)) return false;
    this.welcomeGrants.add(fingerprint);
    return true;
  }

  private readonly pendingDeletions = new Map<string, { reason: string; attempts: number; lastError?: string; nextAttemptAt: number }>();

  async enqueueDeletion(objectKey: string, reason: string) {
    if (!this.pendingDeletions.has(objectKey)) this.pendingDeletions.set(objectKey, { reason, attempts: 0, nextAttemptAt: Date.now() });
  }

  async claimDueDeletions(limit: number) {
    const now = Date.now();
    const due = [...this.pendingDeletions.entries()]
      .filter(([, entry]) => entry.nextAttemptAt <= now)
      .sort((a, b) => a[1].nextAttemptAt - b[1].nextAttemptAt)
      .slice(0, Math.max(0, limit));
    return due.map(([objectKey, entry]) => {
      const attempts = entry.attempts + 1;
      this.pendingDeletions.set(objectKey, { ...entry, attempts, nextAttemptAt: now + Math.min(attempts, 8) * 15 * 60_000 });
      return { objectKey, attempts };
    });
  }

  async resolveDeletion(objectKey: string) {
    this.pendingDeletions.delete(objectKey);
  }

  async failDeletion(objectKey: string, error: string) {
    const entry = this.pendingDeletions.get(objectKey);
    if (!entry) return;
    if (entry.attempts >= 10) this.pendingDeletions.delete(objectKey);
    else this.pendingDeletions.set(objectKey, { ...entry, lastError: error.slice(0, 500) });
  }

  async requestJobCancellation(jobId: string, userId: string) {
    const job = this.jobs.get(jobId);
    if (!job || job.userId !== userId) return undefined;
    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") return job;
    const updated = { ...job, cancellationRequested: true, status: job.status === "pending" ? "cancelled" as const : job.status, updatedAt: new Date().toISOString() };
    this.jobs.set(jobId, updated);
    return updated;
  }

  async refundJobCredit(jobId: string) {
    const job = this.jobs.get(jobId);
    if (!job || job.creditCost < 1 || job.creditRefunded) return false;
    this.credits.set(job.userId, (this.credits.get(job.userId) ?? 0) + job.creditCost);
    this.jobs.set(jobId, { ...job, creditRefunded: true, updatedAt: new Date().toISOString() });
    this.appendLedger(job.userId, "refund", job.creditCost, jobId);
    return true;
  }

  async refundJobCreditAmount(jobId: string, amount: number) {
    const job = this.jobs.get(jobId);
    const refund = Math.min(Math.max(0, Math.round(amount)), job?.creditCost ?? 0);
    if (!job || refund < 1 || job.creditRefunded) return false;
    this.credits.set(job.userId, (this.credits.get(job.userId) ?? 0) + refund);
    this.jobs.set(jobId, { ...job, creditRefunded: true, updatedAt: new Date().toISOString() });
    this.appendLedger(job.userId, "refund", refund, jobId);
    return true;
  }

  async countJobsSince(userId: string, since: string) {
    const start = new Date(since);
    return [...this.jobs.values()].filter((job) => job.userId === userId && new Date(job.createdAt) >= start).length;
  }

  // MemoryStore işlemleri arasında await yok — tek event-loop tur içinde zaten atomik,
  // ama Postgres varyantıyla aynı davranışı (false = kredi düşmedi) garanti etmek için
  // yine de consumeCredits+saveJob birincil metodlarını kullanır.
  async consumeCreditsAndSaveJob(userId: string, amount: number, job: ImageJob) {
    if (!(await this.consumeCredits(userId, amount))) return false;
    await this.saveJob(job);
    if (amount > 0) this.appendLedger(userId, "spend", -amount, job.id);
    return true;
  }

  async consumeCreditsAndSaveJobs(userId: string, amount: number, jobs: ImageJob[]) {
    if (!(await this.consumeCredits(userId, amount))) return false;
    for (const job of jobs) await this.saveJob(job);
    if (amount > 0 && jobs[0]) this.appendLedger(userId, "spend", -amount, jobs[0].id, `batch:${jobs.length}`);
    return true;
  }

  private readonly budgetReservations = new Map<string, { estimatedUsd: number; actualUsd?: number; status: "reserved" | "settled" | "released"; createdAt: number }>();

  private todaysBudgetTotal() {
    const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);
    let total = 0;
    for (const reservation of this.budgetReservations.values()) {
      if (reservation.status === "released" || reservation.createdAt < startOfDay.getTime()) continue;
      total += reservation.status === "settled" ? (reservation.actualUsd ?? 0) : reservation.estimatedUsd;
    }
    return total;
  }

  async reserveBudget(_provider: string, _operation: string, estimatedUsd: number, dailyCapUsd: number) {
    if (this.todaysBudgetTotal() + estimatedUsd > dailyCapUsd) return { reserved: false };
    const reservationId = randomUUID();
    this.budgetReservations.set(reservationId, { estimatedUsd, status: "reserved", createdAt: Date.now() });
    return { reserved: true, reservationId };
  }

  async settleBudget(reservationId: string, actualUsd: number) {
    const reservation = this.budgetReservations.get(reservationId);
    if (!reservation) return;
    this.budgetReservations.set(reservationId, { ...reservation, status: "settled", actualUsd });
  }

  async releaseBudget(reservationId: string) {
    const reservation = this.budgetReservations.get(reservationId);
    if (!reservation) return;
    this.budgetReservations.set(reservationId, { ...reservation, status: "released" });
  }

  async countAllJobsSince(since: string) {
    const start = new Date(since);
    return [...this.jobs.values()].filter((job) => new Date(job.createdAt) >= start).length;
  }

  async purgeExpired() {
    const now = Date.now();
    let objectsDeleted = 0;
    for (const [key, expiresAt] of this.objectExpiresAt) {
      if (expiresAt > now) continue;
      void this.enqueueDeletion(key, "retention-expired");
      this.objectExpiresAt.delete(key);
      this.objectOwners.delete(key);
      objectsDeleted += 1;
    }
    for (const [mapKey, entry] of this.idempotency) {
      if (now - entry.createdAt > 2 * 86_400_000) this.idempotency.delete(mapKey);
    }
    const cutoff = now - this.retentionDays * 86_400_000;
    const terminalStatuses = new Set(["completed", "failed", "cancelled"]);
    let jobsDeleted = 0;
    for (const [id, job] of this.jobs) {
      if (terminalStatuses.has(job.status) && new Date(job.createdAt).getTime() < cutoff) {
        this.jobs.delete(id);
        jobsDeleted += 1;
      }
    }
    return { objectsDeleted, jobsDeleted };
  }
}

type UserRow = { id: string; email: string; password_hash: string | null; email_verified_at: Date | string | null; created_at: Date | string };
type CreditLedgerRow = { id: string; user_id: string; entry_type: CreditLedgerEntryType; amount: number; balance_after: number | null; reference: string | null; note: string | null; created_at: Date | string };
type AuthIdentityRow = { provider: AuthProvider; provider_subject: string; user_id: string; provider_email: string | null; created_at: Date | string; last_login_at: Date | string };
type JobRow = {
  id: string;
  user_id: string;
  object_key: string;
  reference_object_keys: string[] | null;
  bg_removed_object_key: string | null;
  result_object_key: string | null;
  thumbnail_object_key: string | null;
  final_url: string | null;
  scene_id: ImageJob["sceneId"] | null;
  status: ImageJob["status"];
  kind: ImageJob["kind"];
  attempts: number;
  max_attempts: number;
  next_attempt_at: Date | string | null;
  cancellation_requested: boolean;
  credit_cost: number;
  credit_refunded: boolean;
  processing_mode: string | null;
  quality_notice: string | null;
  error: string | null;
  error_code: string | null;
  route: string | null;
  route_version: string | null;
  placement_target: ImageJob["placementTarget"] | null;
  stages: ImageJob["stages"] | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export class PostgresStore implements Store {
  constructor(private readonly sql: Sql, private readonly retentionDays: number) {}

  async createUser(user: User) {
    await this.sql`
      insert into app_users (id, email, password_hash, email_verified_at, credit_balance, created_at)
      values (${user.id}, ${user.email}, ${user.passwordHash ?? null}, ${user.emailVerifiedAt ?? null}, 0, ${user.createdAt})
    `;
  }

  async findUserByEmail(email: string) {
    const rows = await this.sql<UserRow[]>`
      select id, email, password_hash, email_verified_at, created_at from app_users where email = ${email} limit 1
    `;
    return rows[0] ? mapUser(rows[0]) : undefined;
  }

  async findUserById(userId: string) {
    const rows = await this.sql<UserRow[]>`
      select id, email, password_hash, email_verified_at, created_at from app_users where id = ${userId} limit 1
    `;
    return rows[0] ? mapUser(rows[0]) : undefined;
  }

  async updatePassword(userId: string, passwordHash: string) {
    await this.sql`update app_users set password_hash = ${passwordHash} where id = ${userId}`;
  }

  async markEmailVerified(userId: string) {
    await this.sql`update app_users set email_verified_at = coalesce(email_verified_at, now()) where id = ${userId}`;
  }

  async findAuthIdentity(provider: AuthProvider, providerSubject: string) {
    const rows = await this.sql<AuthIdentityRow[]>`
      select provider, provider_subject, user_id, provider_email, created_at, last_login_at
      from auth_identities where provider = ${provider} and provider_subject = ${providerSubject} limit 1
    `;
    const row = rows[0];
    return row ? { provider: row.provider, providerSubject: row.provider_subject, userId: row.user_id, providerEmail: row.provider_email ?? undefined, createdAt: new Date(row.created_at).toISOString(), lastLoginAt: new Date(row.last_login_at).toISOString() } : undefined;
  }

  async linkAuthIdentity(identity: AuthIdentity) {
    await this.sql`
      insert into auth_identities (provider, provider_subject, user_id, provider_email, created_at, last_login_at)
      values (${identity.provider}, ${identity.providerSubject}, ${identity.userId}, ${identity.providerEmail ?? null}, ${identity.createdAt}, ${identity.lastLoginAt})
      on conflict (provider, provider_subject) do update set last_login_at = excluded.last_login_at
    `;
  }

  async touchAuthIdentity(provider: AuthProvider, providerSubject: string) {
    await this.sql`update auth_identities set last_login_at = now() where provider = ${provider} and provider_subject = ${providerSubject}`;
  }

  async listAuthProviders(userId: string) {
    const rows = await this.sql<Array<{ provider: AuthProvider }>>`select provider from auth_identities where user_id = ${userId} order by provider`;
    return rows.map((row) => row.provider);
  }

  async deleteUser(userId: string) {
    await this.sql`delete from app_users where id = ${userId}`;
  }

  async createSession(session: AuthSession) {
    await this.sql`
      insert into auth_sessions (id, user_id, expires_at, created_at)
      values (${session.id}, ${session.userId}, ${session.expiresAt}, ${session.createdAt})
    `;
  }

  async isSessionActive(sessionId: string, userId: string) {
    const rows = await this.sql<Array<{ active: boolean }>>`
      select exists(
        select 1 from auth_sessions
        where id = ${sessionId} and user_id = ${userId} and revoked_at is null and expires_at > now()
      ) as active
    `;
    return rows[0]?.active ?? false;
  }

  async revokeSession(sessionId: string, userId: string) {
    await this.sql`
      update auth_sessions set revoked_at = now()
      where id = ${sessionId} and user_id = ${userId} and revoked_at is null
    `;
  }

  async revokeAllSessions(userId: string) {
    await this.sql`
      update auth_sessions set revoked_at = now()
      where user_id = ${userId} and revoked_at is null
    `;
  }

  async createPasswordResetToken(token: PasswordResetToken) {
    await this.sql`
      insert into password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
      values (${token.id}, ${token.userId}, ${token.tokenHash}, ${token.expiresAt}, ${token.createdAt})
    `;
  }

  async consumePasswordResetToken(tokenHash: string) {
    const rows = await this.sql<Array<{ user_id: string }>>`
      update password_reset_tokens set used_at = now()
      where token_hash = ${tokenHash} and used_at is null and expires_at > now()
      returning user_id
    `;
    return rows[0]?.user_id;
  }

  async createEmailVerificationToken(token: EmailVerificationToken) {
    await this.sql.begin(async (sql) => {
      await sql`update email_verification_tokens set used_at = now() where user_id = ${token.userId} and used_at is null`;
      await sql`
        insert into email_verification_tokens (id, user_id, token_hash, expires_at, created_at)
        values (${token.id}, ${token.userId}, ${token.tokenHash}, ${token.expiresAt}, ${token.createdAt})
      `;
    });
  }

  async consumeEmailVerificationToken(tokenHash: string) {
    const rows = await this.sql<Array<{ user_id: string }>>`
      update email_verification_tokens set used_at = now()
      where token_hash = ${tokenHash} and used_at is null and expires_at > now()
      returning user_id
    `;
    return rows[0]?.user_id;
  }

  async creditBalance(userId: string) {
    const rows = await this.sql<Array<{ credit_balance: number }>>`
      select credit_balance from app_users where id = ${userId} limit 1
    `;
    return rows[0]?.credit_balance ?? 0;
  }

  async addCredits(userId: string, amount: number, ledger?: { entryType?: CreditLedgerEntryType; reference?: string; note?: string }) {
    return this.sql.begin(async (sql) => {
      const entryType = ledger?.entryType ?? "admin_grant";
      const dedupable = Boolean(ledger?.reference) && (entryType === "purchase" || entryType === "welcome" || entryType === "apple_refund");
      if (dedupable) {
        const exists = await sql<Array<{ one: number }>>`
          select 1 as one from credit_ledger where entry_type = ${entryType} and reference = ${ledger!.reference!} limit 1
        `;
        if (exists[0]) {
          const current = await sql<Array<{ credit_balance: number }>>`select credit_balance from app_users where id = ${userId} limit 1`;
          return current[0]?.credit_balance ?? 0;
        }
      }
      const rows = await sql<Array<{ credit_balance: number }>>`
        update app_users set credit_balance = credit_balance + ${amount}
        where id = ${userId} returning credit_balance
      `;
      if (!rows[0]) throw new Error("Kullanıcı bulunamadı.");
      if (amount !== 0) {
        await sql`
          insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference, note)
          values (${randomUUID()}, ${userId}, ${entryType}, ${amount}, ${rows[0].credit_balance}, ${ledger?.reference ?? null}, ${ledger?.note ?? null})
        `;
      }
      return rows[0].credit_balance;
    });
  }

  async consumeCredits(userId: string, amount: number) {
    const rows = await this.sql<Array<{ credit_balance: number }>>`
      update app_users set credit_balance = credit_balance - ${amount}
      where id = ${userId} and ${amount} >= 1 and credit_balance >= ${amount} returning credit_balance
    `;
    return Boolean(rows[0]);
  }

  async grantPurchasedCredits(transaction: CreditTransaction) {
    return this.sql.begin(async (sql) => {
      const inserted = await sql<Array<{ inserted: boolean }>>`
        insert into credit_transactions (id, user_id, product_id, transaction_id, credits_added, created_at)
        values (${transaction.id}, ${transaction.userId}, ${transaction.productId}, ${transaction.transactionId}, ${transaction.creditsAdded}, ${transaction.createdAt})
        on conflict (transaction_id) do nothing
        returning true as inserted
      `;
      if (inserted[0]?.inserted) {
        const bumped = await sql<Array<{ credit_balance: number }>>`
          update app_users set credit_balance = credit_balance + ${transaction.creditsAdded}
          where id = ${transaction.userId} returning credit_balance
        `;
        // V10: transaction dedup zaten tek kez geçtiği için ledger de tek kez yazılır.
        await sql`
          insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference, note)
          values (${randomUUID()}, ${transaction.userId}, ${transaction.productId === "welcome" ? "welcome" : "purchase"},
            ${transaction.creditsAdded}, ${bumped[0]?.credit_balance ?? null}, ${transaction.transactionId}, ${transaction.productId})
        `;
      }
      const rows = await sql<Array<{ credit_balance: number }>>`
        select credit_balance from app_users where id = ${transaction.userId} limit 1
      `;
      if (!rows[0]) throw new Error("Kullanıcı bulunamadı.");
      return { balance: rows[0].credit_balance, credited: Boolean(inserted[0]?.inserted) };
    });
  }

  async listCreditTransactions(userId: string) {
    const rows = await this.sql<Array<{ id: string; user_id: string; product_id: string; transaction_id: string; credits_added: number; created_at: Date | string }>>`
      select id, user_id, product_id, transaction_id, credits_added, created_at
      from credit_transactions where user_id = ${userId} order by created_at desc limit 100
    `;
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      productId: row.product_id,
      transactionId: row.transaction_id,
      creditsAdded: row.credits_added,
      createdAt: new Date(row.created_at).toISOString()
    }));
  }

  async listCreditLedger(userId: string, limit: number, beforeCreatedAt?: string) {
    const rows = beforeCreatedAt
      ? await this.sql<CreditLedgerRow[]>`
          select id, user_id, entry_type, amount, balance_after, reference, note, created_at
          from credit_ledger where user_id = ${userId} and created_at < ${beforeCreatedAt}
          order by created_at desc, id desc limit ${limit}
        `
      : await this.sql<CreditLedgerRow[]>`
          select id, user_id, entry_type, amount, balance_after, reference, note, created_at
          from credit_ledger where user_id = ${userId}
          order by created_at desc, id desc limit ${limit}
        `;
    return rows.map(mapCreditLedgerEntry);
  }

  async findPurchaseUserByTransaction(transactionId: string) {
    const rows = await this.sql<Array<{ user_id: string; amount: number }>>`
      select user_id, amount from credit_ledger where entry_type = 'purchase' and reference = ${transactionId} limit 1
    `;
    return rows[0] ? { userId: rows[0].user_id, credits: rows[0].amount } : undefined;
  }

  async applyAppleRefund(userId: string, transactionId: string, credits: number, note: string) {
    return this.sql.begin(async (sql) => {
      const existing = await sql<Array<{ id: string }>>`
        select id from credit_ledger where entry_type = 'apple_refund' and reference = ${transactionId} limit 1
      `;
      if (existing[0]) {
        const current = await sql<Array<{ credit_balance: number }>>`select credit_balance from app_users where id = ${userId} limit 1`;
        return { applied: false, balance: current[0]?.credit_balance ?? 0 };
      }
      const deduct = Math.max(0, Math.round(credits));
      // Bakiye 0'ın altına inmez — tüketilmiş kredi negatif bakiyeye dönüşmez.
      const rows = await sql<Array<{ credit_balance: number }>>`
        update app_users set credit_balance = greatest(0, credit_balance - ${deduct})
        where id = ${userId} returning credit_balance
      `;
      if (!rows[0]) return { applied: false, balance: 0 };
      await sql`
        insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference, note)
        values (${randomUUID()}, ${userId}, 'apple_refund', ${-deduct}, ${rows[0].credit_balance}, ${transactionId}, ${note})
      `;
      return { applied: true, balance: rows[0].credit_balance };
    });
  }

  async registerObject(objectKey: string, userId: string) {
    await this.sql`
      insert into image_objects (object_key, user_id, expires_at)
      values (${objectKey}, ${userId}, now() + make_interval(days => ${this.retentionDays}))
      on conflict (object_key) do update set user_id = excluded.user_id, expires_at = excluded.expires_at
    `;
  }

  async ownsObject(objectKey: string, userId: string) {
    const rows = await this.sql<Array<{ owned: boolean }>>`
      select exists(select 1 from image_objects where object_key = ${objectKey} and user_id = ${userId} and (expires_at is null or expires_at > now())) as owned
    `;
    return rows[0]?.owned ?? false;
  }

  async listObjectsForUser(userId: string) {
    const rows = await this.sql<Array<{ object_key: string }>>`
      select object_key from image_objects where user_id = ${userId} and (expires_at is null or expires_at > now())
    `;
    return rows.map((row) => row.object_key);
  }

  async saveJob(job: ImageJob, sql: Sql | TransactionSql = this.sql) {
    await sql`
      insert into image_jobs (
        id, user_id, object_key, reference_object_keys, bg_removed_object_key, result_object_key, thumbnail_object_key, final_url, scene_id, kind, status,
        attempts, max_attempts, next_attempt_at, cancellation_requested, credit_cost, credit_refunded,
        processing_mode, quality_notice, error, error_code, route, route_version, placement_target, stages, created_at, updated_at
      ) values (
        ${job.id}, ${job.userId}, ${job.objectKey}, ${sql.json(job.referenceObjectKeys ?? [])}, ${job.bgRemovedObjectKey ?? null},
        ${job.resultObjectKey ?? null}, ${job.thumbnailObjectKey ?? null}, ${job.finalUrl ?? null}, ${job.sceneId ?? null}, ${job.kind}, ${job.status},
        ${job.attempts}, ${job.maxAttempts}, ${job.nextAttemptAt ?? null}, ${job.cancellationRequested}, ${job.creditCost}, ${job.creditRefunded},
        ${job.processingMode ?? null}, ${job.qualityNotice ?? null}, ${job.error ?? null}, ${job.errorCode ?? null},
        ${job.route ?? null}, ${job.routeVersion ?? null}, ${job.placementTarget ? sql.json(job.placementTarget) : null},
        ${job.stages ? sql.json(job.stages) : null},
        ${job.createdAt}, ${job.updatedAt}
      )
      on conflict (id) do update set
        bg_removed_object_key = excluded.bg_removed_object_key,
        reference_object_keys = excluded.reference_object_keys,
        result_object_key = excluded.result_object_key,
        thumbnail_object_key = excluded.thumbnail_object_key,
        final_url = excluded.final_url,
        scene_id = excluded.scene_id,
        kind = excluded.kind,
        status = excluded.status,
        attempts = excluded.attempts,
        max_attempts = excluded.max_attempts,
        next_attempt_at = excluded.next_attempt_at,
        cancellation_requested = excluded.cancellation_requested,
        credit_cost = excluded.credit_cost,
        credit_refunded = excluded.credit_refunded,
        processing_mode = excluded.processing_mode,
        quality_notice = excluded.quality_notice,
        error = excluded.error,
        error_code = excluded.error_code,
        route = excluded.route,
        route_version = excluded.route_version,
        placement_target = excluded.placement_target,
        stages = excluded.stages,
        updated_at = excluded.updated_at
    `;
  }

  /**
   * V04: kredi düşümü + iş kaydı tek Postgres transaction'ında. Eskiden `consumeCredits` ve
   * `saveJob` ayrı çağrılıyordu — aradaki bir hata (ağ kopması, INSERT hatası) krediyi düşüp
   * iş kaydı bırakmadan başarısız olabiliyordu. Yetersiz bakiyede transaction rollback olur,
   * kredi hiç düşmez.
   */
  async consumeCreditsAndSaveJob(userId: string, amount: number, job: ImageJob) {
    try {
      await this.sql.begin(async (sql) => {
        const rows = await sql<Array<{ credit_balance: number }>>`
          update app_users set credit_balance = credit_balance - ${amount}
          where id = ${userId} and ${amount} >= 1 and credit_balance >= ${amount} returning credit_balance
        `;
        if (!rows[0]) throw new InsufficientCreditsError();
        await this.saveJob(job, sql);
        if (amount > 0) {
          await sql`
            insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference)
            values (${randomUUID()}, ${userId}, 'spend', ${-amount}, ${rows[0].credit_balance}, ${job.id})
          `;
        }
      });
      return true;
    } catch (error) {
      if (error instanceof InsufficientCreditsError) return false;
      throw error;
    }
  }

  /** V04 batch varyantı: tek kredi düşümü + birden fazla iş kaydı tek transaction'da, tümü ya da hiçbiri. */
  async consumeCreditsAndSaveJobs(userId: string, amount: number, jobs: ImageJob[]) {
    try {
      await this.sql.begin(async (sql) => {
        const rows = await sql<Array<{ credit_balance: number }>>`
          update app_users set credit_balance = credit_balance - ${amount}
          where id = ${userId} and ${amount} >= 1 and credit_balance >= ${amount} returning credit_balance
        `;
        if (!rows[0]) throw new InsufficientCreditsError();
        for (const job of jobs) await this.saveJob(job, sql);
        if (amount > 0 && jobs[0]) {
          await sql`
            insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference, note)
            values (${randomUUID()}, ${userId}, 'spend', ${-amount}, ${rows[0].credit_balance}, ${jobs[0].id}, ${`batch:${jobs.length}`})
          `;
        }
      });
      return true;
    } catch (error) {
      if (error instanceof InsufficientCreditsError) return false;
      throw error;
    }
  }

  async getJob(jobId: string) {
    const rows = await this.sql<JobRow[]>`
      select id, user_id, object_key, reference_object_keys, bg_removed_object_key, result_object_key, final_url, scene_id, kind, status,
        attempts, max_attempts, next_attempt_at, cancellation_requested, credit_cost, credit_refunded,
        processing_mode, quality_notice, error, route, route_version, placement_target, stages, created_at, updated_at
      from image_jobs where id = ${jobId} limit 1
    `;
    return rows[0] ? mapJob(rows[0]) : undefined;
  }

  async listJobsForUser(userId: string) {
    const rows = await this.sql<JobRow[]>`
      select id, user_id, object_key, reference_object_keys, bg_removed_object_key, result_object_key, final_url, scene_id, kind, status,
        attempts, max_attempts, next_attempt_at, cancellation_requested, credit_cost, credit_refunded,
        processing_mode, quality_notice, error, route, route_version, placement_target, stages, created_at, updated_at
      from image_jobs where user_id = ${userId} order by created_at desc limit 100
    `;
    return rows.map(mapJob);
  }

  async listJobsPage(userId: string, limit: number, beforeCreatedAt?: string) {
    // image_jobs_user_created_idx (user_id, created_at desc) tarafından karşılanır.
    const rows = beforeCreatedAt
      ? await this.sql<JobRow[]>`
          select id, user_id, object_key, reference_object_keys, bg_removed_object_key, result_object_key, final_url, scene_id, kind, status,
            attempts, max_attempts, next_attempt_at, cancellation_requested, credit_cost, credit_refunded,
            processing_mode, quality_notice, error, route, route_version, placement_target, stages, created_at, updated_at
          from image_jobs where user_id = ${userId} and created_at < ${beforeCreatedAt}
          order by created_at desc limit ${limit}
        `
      : await this.sql<JobRow[]>`
          select id, user_id, object_key, reference_object_keys, bg_removed_object_key, result_object_key, final_url, scene_id, kind, status,
            attempts, max_attempts, next_attempt_at, cancellation_requested, credit_cost, credit_refunded,
            processing_mode, quality_notice, error, route, route_version, placement_target, stages, created_at, updated_at
          from image_jobs where user_id = ${userId}
          order by created_at desc limit ${limit}
        `;
    return rows.map(mapJob);
  }

  async claimNextJob(workerId: string) {
    const rows = await this.sql<JobRow[]>`
      with candidate as (
        select id from image_jobs
        where (status = 'pending' and (next_attempt_at is null or next_attempt_at <= now()))
           or (status = 'processing' and updated_at < now() - interval '8 minutes')
        order by created_at asc
        for update skip locked
        limit 1
      )
      update image_jobs j set status = 'processing', attempts = attempts + 1,
        worker_id = ${workerId}, started_at = now(), updated_at = now()
      from candidate where j.id = candidate.id
      returning j.id, j.user_id, j.object_key, j.reference_object_keys, j.bg_removed_object_key, j.result_object_key, j.final_url,
        j.scene_id, j.kind, j.status, j.attempts, j.max_attempts, j.next_attempt_at,
        j.cancellation_requested, j.credit_cost, j.credit_refunded, j.processing_mode,
        j.quality_notice, j.error, j.route, j.route_version, j.placement_target, j.stages, j.created_at, j.updated_at
    `;
    return rows[0] ? mapJob(rows[0]) : undefined;
  }

  async requestJobCancellation(jobId: string, userId: string) {
    const rows = await this.sql<JobRow[]>`
      update image_jobs set cancellation_requested = true,
        status = case when status = 'pending' then 'cancelled' else status end,
        updated_at = now()
      where id = ${jobId} and user_id = ${userId}
      returning id, user_id, object_key, reference_object_keys, bg_removed_object_key, result_object_key, final_url,
        scene_id, kind, status, attempts, max_attempts, next_attempt_at, cancellation_requested,
        credit_cost, credit_refunded, processing_mode, quality_notice, error, route, route_version, placement_target, stages, created_at, updated_at
    `;
    return rows[0] ? mapJob(rows[0]) : undefined;
  }

  async refundJobCredit(jobId: string) {
    const rows = await this.sql<Array<{ refunded: boolean }>>`
      with refundable as (
        update image_jobs set credit_refunded = true, updated_at = now()
        where id = ${jobId} and credit_cost > 0 and credit_refunded = false
        returning user_id, credit_cost
      ), credited as (
        update app_users u set credit_balance = credit_balance + r.credit_cost
        from refundable r where u.id = r.user_id returning u.id as user_id, u.credit_balance
      ), ledgered as (
        insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference)
        select gen_random_uuid(), c.user_id, 'refund', r.credit_cost, c.credit_balance, ${jobId}
        from refundable r cross join credited c
      )
      select exists(select 1 from credited) as refunded
    `;
    return rows[0]?.refunded ?? false;
  }

  async refundJobCreditAmount(jobId: string, amount: number) {
    const safeAmount = Math.max(0, Math.round(amount));
    const rows = await this.sql<Array<{ refunded: boolean }>>`
      with refundable as (
        update image_jobs set credit_refunded = true, updated_at = now()
        where id = ${jobId} and credit_cost > 0 and credit_refunded = false and ${safeAmount} >= 1
        returning user_id, least(${safeAmount}, credit_cost) as refund_amount
      ), credited as (
        update app_users u set credit_balance = credit_balance + r.refund_amount
        from refundable r where u.id = r.user_id returning u.id as user_id, u.credit_balance
      ), ledgered as (
        insert into credit_ledger (id, user_id, entry_type, amount, balance_after, reference)
        select gen_random_uuid(), c.user_id, 'refund', r.refund_amount, c.credit_balance, ${jobId}
        from refundable r cross join credited c
      )
      select exists(select 1 from credited) as refunded
    `;
    return rows[0]?.refunded ?? false;
  }

  async countJobsSince(userId: string, since: string) {
    const rows = await this.sql<Array<{ count: string }>>`
      select count(*)::text as count from image_jobs where user_id = ${userId} and created_at >= ${since}
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async countAllJobsSince(since: string) {
    const rows = await this.sql<Array<{ count: string }>>`
      select count(*)::text as count from image_jobs where created_at >= ${since}
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async touchJob(jobId: string) {
    // Not: STALE_PROCESSING_MS (8 dk) ile senkron kalmalı — burada değiştirilirse orada da değiştirilmeli.
    await this.sql`update image_jobs set updated_at = now() where id = ${jobId} and status = 'processing'`;
  }

  async savePushToken(userId: string, token: string, platform: string, language: string) {
    await this.sql`
      insert into push_tokens (token, user_id, platform, language, updated_at)
      values (${token}, ${userId}, ${platform}, ${language}, now())
      on conflict (token) do update set
        user_id = excluded.user_id, platform = excluded.platform,
        language = excluded.language, updated_at = now()
    `;
  }

  async deletePushToken(token: string) {
    await this.sql`delete from push_tokens where token = ${token}`;
  }

  async listPushTokensForUser(userId: string) {
    const rows = await this.sql<Array<{ token: string; language: string }>>`
      select token, language from push_tokens where user_id = ${userId}
    `;
    return rows.map((row) => ({ token: row.token, language: row.language }));
  }

  async markJobNotified(jobId: string, status: string) {
    const rows = await this.sql<Array<{ inserted: boolean }>>`
      with ins as (
        insert into job_notifications (job_id, status) values (${jobId}, ${status})
        on conflict (job_id) do nothing
        returning job_id
      )
      select exists(select 1 from ins) as inserted
    `;
    return rows[0]?.inserted ?? false;
  }

  async ping() {
    try {
      await this.sql`select 1`;
      return true;
    } catch {
      return false;
    }
  }

  async beginIdempotent(userId: string, key: string, path: string) {
    const reserved = await this.sql<Array<{ user_id: string }>>`
      insert into idempotency_keys (user_id, idempotency_key, request_path)
      values (${userId}, ${key}, ${path})
      on conflict (user_id, idempotency_key) do nothing
      returning user_id
    `;
    if (reserved[0]) return { fresh: true as const };
    const existing = await this.sql<Array<{ response_status: number | null; response_body: unknown }>>`
      select response_status, response_body from idempotency_keys where user_id = ${userId} and idempotency_key = ${key} limit 1
    `;
    return {
      fresh: false as const,
      pending: existing[0]?.response_status == null,
      status: existing[0]?.response_status ?? undefined,
      body: existing[0]?.response_body ?? undefined
    };
  }

  async finishIdempotent(userId: string, key: string, status: number, body: unknown) {
    await this.sql`
      update idempotency_keys set response_status = ${status}, response_body = ${this.sql.json(body as never)}
      where user_id = ${userId} and idempotency_key = ${key}
    `;
  }

  async abortIdempotent(userId: string, key: string) {
    await this.sql`
      delete from idempotency_keys where user_id = ${userId} and idempotency_key = ${key} and response_status is null
    `;
  }

  async claimWelcomeGrant(fingerprint: string) {
    const rows = await this.sql<Array<{ fingerprint: string }>>`
      insert into welcome_grants (fingerprint) values (${fingerprint})
      on conflict (fingerprint) do nothing
      returning fingerprint
    `;
    return Boolean(rows[0]);
  }

  async enqueueDeletion(objectKey: string, reason: string) {
    await this.sql`
      insert into pending_deletions (object_key, reason) values (${objectKey}, ${reason})
      on conflict (object_key) do nothing
    `;
  }

  async claimDueDeletions(limit: number) {
    const rows = await this.sql<Array<{ object_key: string; attempts: number }>>`
      update pending_deletions p set attempts = p.attempts + 1,
        next_attempt_at = now() + make_interval(mins => least(p.attempts + 1, 8) * 15)
      from (
        select object_key from pending_deletions
        where next_attempt_at <= now()
        order by next_attempt_at asc
        for update skip locked
        limit ${limit}
      ) due
      where p.object_key = due.object_key
      returning p.object_key, p.attempts
    `;
    return rows.map((row) => ({ objectKey: row.object_key, attempts: row.attempts }));
  }

  async resolveDeletion(objectKey: string) {
    await this.sql`delete from pending_deletions where object_key = ${objectKey}`;
  }

  async failDeletion(objectKey: string, error: string) {
    await this.sql`
      update pending_deletions set last_error = ${error.slice(0, 500)} where object_key = ${objectKey}
    `;
    await this.sql`delete from pending_deletions where object_key = ${objectKey} and attempts >= 10`;
  }

  async reserveBudget(provider: string, operation: string, estimatedUsd: number, dailyCapUsd: number) {
    return this.sql.begin(async (sql) => {
      // Aynı UTC gün için tüm eşzamanlı rezervasyonları serialize eder; transaction bitince otomatik serbest kalır.
      await sql`select pg_advisory_xact_lock(hashtext('ai_budget:' || to_char(now() at time zone 'utc', 'YYYY-MM-DD')))`;
      const rows = await sql<Array<{ total: string }>>`
        select coalesce(sum(case when status = 'settled' then coalesce(actual_usd, 0) else estimated_usd end), 0)::text as total
        from ai_budget_reservations
        where status in ('reserved', 'settled') and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
      `;
      const total = Number(rows[0]?.total ?? 0);
      if (total + estimatedUsd > dailyCapUsd) return { reserved: false };
      const reservationId = randomUUID();
      await sql`
        insert into ai_budget_reservations (id, provider, operation, estimated_usd, status, created_at)
        values (${reservationId}, ${provider}, ${operation}, ${estimatedUsd}, 'reserved', now())
      `;
      return { reserved: true, reservationId };
    });
  }

  async settleBudget(reservationId: string, actualUsd: number) {
    await this.sql`
      update ai_budget_reservations set status = 'settled', actual_usd = ${actualUsd}, settled_at = now()
      where id = ${reservationId}
    `;
  }

  async releaseBudget(reservationId: string) {
    await this.sql`
      update ai_budget_reservations set status = 'released', actual_usd = 0, settled_at = now()
      where id = ${reservationId}
    `;
  }

  async purgeExpired() {
    // V04: 2 günden eski idempotency kayıtları — retry penceresi çoktan kapandı.
    await this.sql`delete from idempotency_keys where created_at < now() - interval '2 days'`;
    // V11: süresi dolan nesnelerin baytları da silinsin — kuyruğa al, sonra sahiplik satırını sil.
    await this.sql`
      insert into pending_deletions (object_key, reason)
      select object_key, 'retention-expired' from image_objects where expires_at < now()
      on conflict (object_key) do nothing
    `;
    const objects = await this.sql<Array<{ object_key: string }>>`
      delete from image_objects where expires_at < now() returning object_key
    `;
    const jobs = await this.sql<Array<{ id: string }>>`
      delete from image_jobs
      where status in ('completed', 'failed', 'cancelled')
        and created_at < now() - make_interval(days => ${this.retentionDays})
      returning id
    `;
    return { objectsDeleted: objects.length, jobsDeleted: jobs.length };
  }
}

export function createStore(config: AppConfig): Store {
  if (!config.DATABASE_URL) return new MemoryStore(config.DATA_RETENTION_DAYS);
  return new PostgresStore(postgres(config.DATABASE_URL, { ssl: "require", prepare: false, max: 10 }), config.DATA_RETENTION_DAYS);
}

function mapCreditLedgerEntry(row: CreditLedgerRow): CreditLedgerEntry {
  return {
    id: row.id,
    userId: row.user_id,
    entryType: row.entry_type,
    amount: row.amount,
    balanceAfter: row.balance_after ?? undefined,
    reference: row.reference ?? undefined,
    note: row.note ?? undefined,
    createdAt: new Date(row.created_at).toISOString()
  };
}

function mapUser(row: UserRow): User {
  return { id: row.id, email: row.email, passwordHash: row.password_hash ?? undefined, emailVerifiedAt: row.email_verified_at ? new Date(row.email_verified_at).toISOString() : undefined, createdAt: new Date(row.created_at).toISOString() };
}

function mapJob(row: JobRow): ImageJob {
  return {
    id: row.id,
    userId: row.user_id,
    objectKey: row.object_key,
    referenceObjectKeys: row.reference_object_keys ?? [],
    bgRemovedObjectKey: row.bg_removed_object_key ?? undefined,
    resultObjectKey: row.result_object_key ?? undefined,
    thumbnailObjectKey: row.thumbnail_object_key ?? undefined,
    finalUrl: row.final_url ?? undefined,
    sceneId: row.scene_id ?? undefined,
    kind: row.kind,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    nextAttemptAt: row.next_attempt_at ? new Date(row.next_attempt_at).toISOString() : undefined,
    cancellationRequested: row.cancellation_requested,
    creditCost: row.credit_cost,
    creditRefunded: row.credit_refunded,
    processingMode: row.processing_mode ?? undefined,
    qualityNotice: row.quality_notice ?? undefined,
    error: row.error ?? undefined,
    errorCode: row.error_code ?? undefined,
    route: row.route ?? undefined,
    routeVersion: row.route_version ?? undefined,
    placementTarget: row.placement_target ?? undefined,
    stages: row.stages ?? undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}
