import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readConfig } from "../src/config.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";

const outputDirectory = path.resolve(process.cwd(), "qa-output");
await mkdir(outputDirectory, { recursive: true });

const product = Buffer.from(`
  <svg width="900" height="900" xmlns="http://www.w3.org/2000/svg">
    <rect width="900" height="900" fill="#f7f7f5"/>
    <ellipse cx="450" cy="765" rx="190" ry="36" fill="#d8d8d4"/>
    <rect x="342" y="154" width="216" height="90" rx="20" fill="#193b73"/>
    <rect x="300" y="220" width="300" height="550" rx="90" fill="#2878c8"/>
    <rect x="329" y="404" width="242" height="205" rx="24" fill="#ffffff"/>
    <text x="450" y="486" text-anchor="middle" font-family="Arial" font-size="36" font-weight="700" fill="#193b73">MAVİ</text>
    <text x="450" y="536" text-anchor="middle" font-family="Arial" font-size="26" fill="#2878c8">ÜRÜN</text>
  </svg>
`);

const inputPath = process.argv[2];
const source = inputPath ? await readFile(path.resolve(inputPath)) : await sharp(product).png().toBuffer();
const requestedMode = process.argv[3] === "local-ai" ? "local-ai" : "local-basic";
const modelPath = path.resolve(process.cwd(), "..", "..", "models", "u2netp.onnx");
const service = new BackgroundRemovalService(readConfig({ BACKGROUND_REMOVAL_MODE: requestedMode, LOCAL_BG_MODEL_PATH: modelPath }));
const result = await service.remove(source, "qa-product.png");
const previewBackground = Buffer.from(`
  <svg width="900" height="900" xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse">
      <rect width="80" height="80" fill="#ffd7e5"/>
      <rect width="40" height="40" fill="#7b61ff"/>
      <rect x="40" y="40" width="40" height="40" fill="#7b61ff"/>
    </pattern></defs>
    <rect width="900" height="900" fill="url(#grid)"/>
  </svg>
`);
const resultMetadata = await sharp(result.buffer).metadata();
const preview = await sharp(previewBackground)
  .resize(resultMetadata.width, resultMetadata.height)
  .composite([{ input: result.buffer, blend: "over" }])
  .png()
  .toBuffer();

await Promise.all([
  writeFile(path.join(outputDirectory, "01-source.png"), source),
  writeFile(path.join(outputDirectory, "02-transparent.png"), result.buffer),
  writeFile(path.join(outputDirectory, "03-preview.png"), preview)
]);

console.log(`Arka plan QA tamamlandı (${result.mode}): ${outputDirectory}`);
