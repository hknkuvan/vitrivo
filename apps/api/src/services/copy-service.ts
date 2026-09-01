import OpenAI from "openai";
import type { AppConfig } from "../config.js";

type CopyLanguage = "tr" | "en";

function instructionsFor(language: CopyLanguage) {
  return language === "tr"
    ? "Sen Türk e-ticaret ve Instagram butikleri için satış odaklı ürün açıklaması yazan bir asistansın. Kısa, net, ikna edici ve samimi bir Türkçe kullan. 80-150 kelime yaz, en fazla 3 emoji kullan ve doğrulanmamış özellik uydurma."
    : "You write sales-focused product descriptions for ecommerce stores and social media boutiques. Use concise, persuasive, friendly English. Write 80-150 words, use no more than 3 emoji, and never invent unverified product features.";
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

  async generate(productName: string, features: string[], language: CopyLanguage = "tr") {
    if (!this.config.OPENAI_API_KEY) return fallbackCopy(productName, features, language);

    const client = new OpenAI({ apiKey: this.config.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: this.config.OPENAI_MODEL,
      instructions: instructionsFor(language),
      input: language === "tr"
        ? `Ürün adı: ${productName}\nÖzellikler: ${features.join(", ") || "Belirtilmedi"}\nSatışa hazır Türkçe ilan açıklamasını yaz.`
        : `Product name: ${productName}\nFeatures: ${features.join(", ") || "Not provided"}\nWrite a sales-ready English listing description.`,
      max_output_tokens: 300,
      store: false
    });
    return response.output_text.trim() || fallbackCopy(productName, features, language);
  }
}
