import type { ImageJob } from "../domain.js";
import type { PushToken } from "../store.js";

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";

/** Expo push token biçimi: `ExponentPushToken[...]` veya `ExpoPushToken[...]`. */
export function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token.trim());
}

type PushMessage = {
  to: string;
  title: string;
  body: string;
  sound: "default";
  priority: "high";
  data: { jobId: string; status: string };
};

/** İşin durumu ve diline göre bildirim metni. */
export function messageForJob(job: ImageJob, language: string): { title: string; body: string } {
  const tr = language !== "en";
  if (job.status === "completed") {
    return tr
      ? { title: "Görseliniz hazır", body: "Ürün görseliniz oluşturuldu. Görüntülemek için dokunun." }
      : { title: "Your image is ready", body: "Your product image is ready. Tap to view it." };
  }
  return tr
    ? { title: "Görsel oluşturulamadı", body: "İşlem tamamlanamadı. Kullanılan kredi otomatik iade edildi." }
    : { title: "Image could not be created", body: "The job did not complete. The used credit was refunded automatically." };
}

/**
 * Madde 7: Expo push gönderimi. Bağımlılık yok — Expo'nun public push API'sine
 * doğrudan `fetch`. Gönderim hatası ASLA fırlatmaz (worker'da iş completed
 * olmaktan / kredi iadesinden alıkoyulmamalı); yalnız loglanır.
 */
export class PushNotificationService {
  constructor(
    private readonly accessToken?: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async send(tokens: PushToken[], job: ImageJob): Promise<{ sent: number }> {
    const messages: PushMessage[] = tokens
      .filter((entry) => isExpoPushToken(entry.token))
      .map((entry) => ({
        to: entry.token,
        ...messageForJob(job, entry.language),
        sound: "default",
        priority: "high",
        data: { jobId: job.id, status: job.status }
      }));
    if (messages.length === 0) return { sent: 0 };

    let sent = 0;
    // Expo istek başına en fazla 100 mesaj kabul eder.
    for (let index = 0; index < messages.length; index += 100) {
      const chunk = messages.slice(index, index + 100);
      try {
        const response = await this.fetchImpl(EXPO_PUSH_ENDPOINT, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {})
          },
          body: JSON.stringify(chunk),
          signal: AbortSignal.timeout(15_000)
        });
        if (!response.ok) {
          console.error(`Expo push gönderilemedi (${response.status}).`);
          continue;
        }
        sent += chunk.length;
      } catch (error) {
        console.error("Expo push isteği başarısız:", error instanceof Error ? error.message : error);
      }
    }
    return { sent };
  }
}
