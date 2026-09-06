import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const apiKey = process.env.BFL_API_KEY;
if (!apiKey) throw new Error("BFL_API_KEY eksik.");

const model = "flux-2-klein-9b";
const outputDirectory = path.resolve(process.cwd(), "qa-output", `klein-9b-mode-gallery-${Date.now()}`);
await mkdir(outputDirectory, { recursive: true });

const modes = [
  {
    id: "01-white-studio",
    title: "Beyaz Stüdyo",
    prompt: "Premium ecommerce product photograph of a minimalist cream leather sneaker, exact full product visible, centered on a seamless pure white background, high-key softbox lighting, subtle realistic contact shadow, sharp catalog detail, square composition, no text, no logo, no props."
  },
  {
    id: "02-wood-table",
    title: "Ahşap Masa",
    prompt: "Premium ecommerce product photograph of a minimalist cream leather sneaker on a warm oak tabletop in a refined artisan studio, soft directional window light, neutral blurred wall, realistic contact shadow, exact full product visible, sharp catalog detail, square composition, no text, no logo."
  },
  {
    id: "03-indoor-lifestyle",
    title: "Lifestyle İç Mekân",
    prompt: "Premium lifestyle ecommerce photograph of a minimalist cream leather sneaker displayed as the hero product in an elegant contemporary interior, warm neutral materials, soft daylight, shallow depth of field, believable scale and grounded shadow, exact full product visible, square composition, no text, no logo."
  },
  {
    id: "04-outdoor",
    title: "Açık Hava",
    prompt: "Premium outdoor editorial ecommerce photograph of a minimalist cream leather sneaker on a pale stone pedestal, natural golden daylight, subtle greenery in soft bokeh, realistic grounded contact shadow, exact full product visible and sharply focused, square composition, no text, no logo."
  },
  {
    id: "05-clothing-try-on",
    title: "Kıyafet Deneme",
    prompt: "Photorealistic virtual try-on result showing one adult fashion model facing the camera in a natural relaxed pose, wearing a tailored emerald green blazer over a neutral outfit, accurate garment drape, seams, sleeves, fabric texture and body occlusion, clean boutique studio, realistic skin and hands, full upper body visible, square ecommerce composition, no text, no logo."
  },
  {
    id: "06-jewelry-try-on",
    title: "Takı Deneme",
    prompt: "Photorealistic luxury jewelry try-on result, close portrait crop of an adult model wearing one delicate gold necklace with a small emerald pendant, anatomically correct placement and believable scale, exact chain geometry, realistic metal reflections, natural skin texture and soft studio lighting, premium ecommerce photograph, square composition, no text, no logo."
  },
  {
    id: "07-home-placement",
    title: "Ev ve Yaşam",
    prompt: "Photorealistic interior placement preview of one sculptural beige lounge chair placed in an available corner of a real modern living room, correct floor perspective, believable physical scale, coherent window lighting, contact shadow and occlusion, existing room preserved, premium interior ecommerce photograph, square composition, no text, no logo."
  },
  {
    id: "08-vehicle-placement",
    title: "Araç",
    prompt: "Photorealistic vehicle placement preview of one modern dark blue compact car parked naturally on a clean coastal overlook, correct road perspective and physical scale, realistic tire contact, reflections and late afternoon lighting, premium automotive commercial photograph, entire car visible, square composition, no text, no logo, no license plate text."
  }
] as const;

async function credits() {
  const response = await fetch("https://api.bfl.ai/v1/credits", { headers: { "x-key": apiKey!, accept: "application/json" } });
  if (!response.ok) throw new Error(`BFL bakiye sorgusu başarısız (${response.status}).`);
  return (await response.json() as { credits: number }).credits;
}

async function generate(mode: typeof modes[number]) {
  const submitted = await fetch(`https://api.bfl.ai/v1/${model}`, {
    method: "POST",
    headers: { "x-key": apiKey!, accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: mode.prompt, width: 1024, height: 1024, output_format: "jpeg", safety_tolerance: 2 })
  });
  if (!submitted.ok) throw new Error(`${mode.title} gönderilemedi (${submitted.status}): ${await submitted.text()}`);
  const task = await submitted.json() as { id: string; polling_url: string; cost?: number };
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    const response = await fetch(task.polling_url, { headers: { "x-key": apiKey!, accept: "application/json" } });
    if (!response.ok) throw new Error(`${mode.title} sonucu sorgulanamadı (${response.status}).`);
    const result = await response.json() as { status: string; result?: { sample?: string } };
    if (result.status === "Ready" && result.result?.sample) {
      const imageResponse = await fetch(result.result.sample);
      if (!imageResponse.ok) throw new Error(`${mode.title} görseli indirilemedi (${imageResponse.status}).`);
      const outputPath = path.join(outputDirectory, `${mode.id}.jpg`);
      await writeFile(outputPath, Buffer.from(await imageResponse.arrayBuffer()));
      return { id: mode.id, title: mode.title, outputPath, requestId: task.id, costCredits: task.cost ?? null };
    }
    if (["Error", "Failed", "Request Moderated", "Content Moderated", "Task not found"].includes(result.status)) {
      throw new Error(`${mode.title} tamamlanamadı (${result.status}).`);
    }
  }
  throw new Error(`${mode.title} zaman aşımına uğradı.`);
}

const before = await credits();
const results: Awaited<ReturnType<typeof generate>>[] = [];
for (let index = 0; index < modes.length; index += 2) {
  results.push(...await Promise.all(modes.slice(index, index + 2).map(generate)));
}
const after = await credits();
const report = { model, outputDirectory, creditsBefore: before, creditsAfter: after, creditsSpent: before - after, results };
await writeFile(path.join(outputDirectory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
