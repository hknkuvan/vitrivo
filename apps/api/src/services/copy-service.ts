import OpenAI from "openai";
import type { AppConfig } from "../config.js";

type CopyLanguage = "tr" | "en";
type CopyChannel = "marketplace" | "amazon" | "social";

function instructionsFor(language: CopyLanguage, channel: CopyChannel) {
  const channelRule = channel === "amazon"
    ? "Write a clear product title followed by five factual bullet points. Avoid promotional superlatives and emojis."
    : channel === "social"
      ? "Write a short hook, a compact caption, one call to action, and 3-5 relevant hashtags. Use at most 2 emojis."
      : "Write a searchable marketplace title followed by a concise 80-150 word description. Use at most 2 emojis.";
  return language === "tr"
    ? `Türkçe satış metni yaz. ${channelRule} Yalnızca verilen özellikleri kullan; doğrulanmamış özellik, indirim, garanti veya sağlık iddiası uydurma.`
    : `Write sales copy in English. ${channelRule} Use only supplied facts; never invent discounts, warranties, specifications, or health claims.`;
}

function fallbackCopy(productName: string, features: string[], language: CopyLanguage) {
  const featureText = features.length
    ? features.join(", ")
    : language === "tr" ? "günlük kullanıma uygun yapısı" : "its everyday-friendly design";
  if (language === "en") return `${productName} combines ${featureText} in a stylish, practical choice. Its thoughtful design fits naturally into everyday use and can be adapted to different looks or settings. Colors may vary slightly depending on screen and lighting conditions. Contact us for more details and place your order while stocks last. ✨`;
  return `${productName}, ${featureText} ile şık ve kullanışlı bir seçenek sunar. Özenle hazırlanan bu ürün, sade tasarımı ve kolay kullanımı sayesinde günlük ihtiyaçlarınıza rahatça uyum sağlar. Ürünü kendi tarzınızla birleştirerek farklı kombinlerde veya kullanım alanlarında değerlendirebilirsiniz. Görsellerdeki renkler ekran ve ışık koşullarına göre küçük farklılıklar gösterebilir. Detaylı bilgi için bize ulaşabilir, stoklar tükenmeden siparişinizi oluşturabilirsiniz. ✨`;
}

export class CopyService {
  constructor(private readonly config: AppConfig) {}

  /** Madde 6: yapılandırılmamışsa generate() hiç ücretli çağrı yapmaz (yerel şablona düşer) — çağıran taraf bütçe rezervasyonunu bu durumda atlayabilir. */
  isConfigured() {
    return Boolean(this.config.OPENAI_API_KEY);
  }

  async generate(productName: string, features: string[], language: CopyLanguage = "tr", channel: CopyChannel = "marketplace") {
    if (!this.config.OPENAI_API_KEY) return fallbackCopy(productName, features, language);

    const client = new OpenAI({ apiKey: this.config.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: this.config.OPENAI_MODEL,
      instructions: instructionsFor(language, channel),
      input: language === "tr"
        ? `Kanal: ${channel}\nÜrün adı: ${productName}\nÖzellikler: ${features.join(", ") || "Belirtilmedi"}\nSatışa hazır metni yaz.`
        : `Channel: ${channel}\nProduct name: ${productName}\nFeatures: ${features.join(", ") || "Not provided"}\nWrite sales-ready copy.`,
      max_output_tokens: 300,
      store: false
    });
    return response.output_text.trim() || fallbackCopy(productName, features, language);
  }
}
