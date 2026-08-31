import OpenAI from "openai";
import type { AppConfig } from "../config.js";

const instructions = [
  "Sen Türk e-ticaret ve Instagram butikleri için satış odaklı ürün açıklaması yazan bir asistansın.",
  "Kısa, net, ikna edici ve samimi bir Türkçe kullan.",
  "80-150 kelime yaz, en fazla 3 emoji kullan ve doğrulanmamış özellik uydurma."
].join(" ");

function fallbackCopy(productName: string, features: string[]) {
  const featureText = features.length
    ? features.join(", ")
    : "günlük kullanıma uygun yapısı";
  return `${productName}, ${featureText} ile şık ve kullanışlı bir seçenek sunar. Özenle hazırlanan bu ürün, sade tasarımı ve kolay kullanımı sayesinde günlük ihtiyaçlarınıza rahatça uyum sağlar. Ürünü kendi tarzınızla birleştirerek farklı kombinlerde veya kullanım alanlarında değerlendirebilirsiniz. Görsellerdeki renkler ekran ve ışık koşullarına göre küçük farklılıklar gösterebilir. Detaylı bilgi için bize ulaşabilir, stoklar tükenmeden siparişinizi oluşturabilirsiniz. ✨`;
}

export class CopyService {
  constructor(private readonly config: AppConfig) {}

  async generate(productName: string, features: string[]) {
    if (!this.config.OPENAI_API_KEY) return fallbackCopy(productName, features);

    const client = new OpenAI({ apiKey: this.config.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: this.config.OPENAI_MODEL,
      instructions,
      input: `Ürün adı: ${productName}\nÖzellikler: ${features.join(", ") || "Belirtilmedi"}\nSatışa hazır Türkçe ilan açıklamasını yaz.`,
      max_output_tokens: 300,
      store: false
    });
    return response.output_text.trim() || fallbackCopy(productName, features);
  }
}

