import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readConfig } from "../src/config.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";
import { measureAlphaCoverage, measureBorderWhiteness } from "../src/services/qa-metrics.js";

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
const resultMetadata = await sharp(result.buffer).metadata();
const preview = await sharp({
  create: {
    width: resultMetadata.width ?? 900,
    height: resultMetadata.height ?? 900,
    channels: 3,
    background: "#ffffff"
  }
})
  .composite([{ input: result.buffer, blend: "over" }])
  .png()
  .toBuffer();

// Madde 9: insan gözünün yanına nesnel, tekrarlanabilir bir ölçüm katmanı —
// çıktıyı (result.buffer) hiçbir şekilde değiştirmez, yalnız üzerinde ölçüm yapar.
const alphaCoverage = await measureAlphaCoverage(result.buffer);
const borderWhiteness = await measureBorderWhiteness(preview);
const measurements = {
  generatedAt: new Date().toISOString(),
  mode: result.mode,
  alphaCoverage,
  previewBorderWhiteness: borderWhiteness
};

await Promise.all([
  writeFile(path.join(outputDirectory, "01-source.png"), source),
  writeFile(path.join(outputDirectory, "02-transparent.png"), result.buffer),
  writeFile(path.join(outputDirectory, "03-preview.png"), preview),
  writeFile(path.join(outputDirectory, "measurements.json"), JSON.stringify(measurements, null, 2))
]);

console.log(`Arka plan QA tamamlandı (${result.mode}): ${outputDirectory}`);
console.log(`Ölçüm: opak=%${(alphaCoverage.opaquePixelRatio * 100).toFixed(1)} yumuşak-kenar=%${(alphaCoverage.softEdgePixelRatio * 100).toFixed(1)} şeffaf=%${(alphaCoverage.transparentPixelRatio * 100).toFixed(1)} · önizleme kenar-beyazlık-sapması=${borderWhiteness.deviationFromWhite}`);
