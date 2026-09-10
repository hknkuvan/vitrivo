import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AppConfig } from "../config.js";

export interface ObjectStorage {
  mode(): "local" | "r2";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  signedGetUrl(key: string): Promise<string>;
  signedPutUrl(key: string, contentType: string, expiresIn: number): Promise<string>;
}

export class LocalObjectStorage implements ObjectStorage {
  private readonly root = path.resolve(process.cwd(), "storage");
  constructor(private readonly config: AppConfig) {}
  mode() { return "local" as const; }

  async put(key: string, body: Buffer) {
    const target = this.safePath(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body);
  }

  async get(key: string) {
    return readFile(this.safePath(key));
  }

  async delete(key: string) {
    await rm(this.safePath(key), { force: true });
  }

  async signedGetUrl(key: string) {
    const encodedPath = key.split("/").map(encodeURIComponent).join("/");
    return `${this.config.PUBLIC_BASE_URL}/storage/${encodedPath}`;
  }

  async signedPutUrl(_key: string, _contentType: string, _expiresIn: number): Promise<string> {
    throw new Error("Doğrudan yükleme yalnız R2 depolamada kullanılabilir.");
  }

  private safePath(key: string) {
    if (!/^[a-zA-Z0-9._/-]+$/.test(key) || key.includes("..")) throw new Error("Geçersiz dosya anahtarı.");
    const resolved = path.resolve(this.root, key);
    if (resolved !== this.root && !resolved.startsWith(`${this.root}${path.sep}`)) throw new Error("Geçersiz dosya yolu.");
    return resolved;
  }
}

export class R2ObjectStorage implements ObjectStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  constructor(private readonly config: AppConfig) {
    if (!config.R2_ACCOUNT_ID || !config.R2_ACCESS_KEY_ID || !config.R2_SECRET_ACCESS_KEY || !config.R2_BUCKET) {
      throw new Error("R2 depolama seçili ancak bağlantı bilgileri eksik.");
    }
    this.bucket = config.R2_BUCKET;
    this.client = createR2Client(config);
  }
  mode() { return "r2" as const; }

  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async get(key: string) {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!response.Body) throw new Error("Görsel depolamadan okunamadı.");
    return Buffer.from(await response.Body.transformToByteArray());
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async signedGetUrl(key: string) {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: this.config.R2_SIGNED_URL_TTL_SECONDS });
  }

  async signedPutUrl(key: string, contentType: string, expiresIn: number) {
    return getSignedUrl(this.client, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }), { expiresIn });
  }
}

export function createObjectStorage(config: AppConfig): ObjectStorage {
  const configured = Boolean(config.R2_ACCOUNT_ID && config.R2_ACCESS_KEY_ID && config.R2_SECRET_ACCESS_KEY && config.R2_BUCKET);
  if (config.STORAGE_MODE === "r2" || (config.STORAGE_MODE === "auto" && configured)) return new R2ObjectStorage(config);
  return new LocalObjectStorage(config);
}

export function createR2Client(config: AppConfig) {
  if (!config.R2_ACCOUNT_ID || !config.R2_ACCESS_KEY_ID || !config.R2_SECRET_ACCESS_KEY) throw new Error("R2 bağlantı bilgileri eksik.");
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.R2_ACCESS_KEY_ID, secretAccessKey: config.R2_SECRET_ACCESS_KEY }
  });
}
