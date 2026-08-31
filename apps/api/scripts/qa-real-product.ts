import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readConfig } from "../src/config.js";
import type { SceneId } from "../src/domain.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";
import { HybridCompositionService } from "../src/services/hybrid-composition-service.js";
import { ImageQualityService } from "../src/services/image-quality-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

const sourceArgument = process.argv[2];
const requestedScene = process.argv[3] ?? "white_studio";
const validScenes = new Set<SceneId>(["white_studio", "wood_table", "lifestyle_indoor", "outdoor"]);

if (!sourceArgument) {
  throw new Error("Kullanım: npm run qa:real-product -- <görsel-yolu> [white_studio|wood_table|lifestyle_indoor|outdoor]");
}
if (!validScenes.has(requestedScene as SceneId)) {
  throw new Error(`Geçersiz sahne: ${requestedScene}`);
}

const sourcePath = path.resolve(sourceArgument);
const sceneId = requestedScene as SceneId;
const outputDirectory = path.resolve(process.cwd(), "qa-output", `${path.parse(sourcePath).name}-${sceneId}`);
await mkdir(outputDirectory, { recursive: true });

const config = readConfig();
const source = await readFile(sourcePath);
const qualityService = new ImageQualityService();
const quality = await qualityService.analyze(source);
const removal = await new BackgroundRemovalService(config).remove(source, path.basename(sourcePath));
const sceneService = new SceneGenerationService(config);
const background = await sceneService.generateBackground(sceneId);
const finalImage = await new HybridCompositionService().compose(removal.buffer, background, sceneId);

const cutoutPreview = await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: "#e8e8e8" }
})
  .composite([{ input: removal.buffer, gravity: "centre" }])
  .png()
  .toBuffer();

const report = {
  source: sourcePath,
  scene: sceneId,
  backgroundRemovalMode: removal.mode,
  compositionMode: sceneService.activeMode(),
  quality
};

await Promise.all([
  writeFile(path.join(outputDirectory, "01-source.jpg"), source),
  writeFile(path.join(outputDirectory, "02-cutout.png"), removal.buffer),
  writeFile(path.join(outputDirectory, "03-cutout-preview.png"), cutoutPreview),
  writeFile(path.join(outputDirectory, "04-background.png"), background),
  writeFile(path.join(outputDirectory, "05-final.png"), finalImage),
  writeFile(path.join(outputDirectory, "report.json"), `${JSON.stringify(report, null, 2)}\n`)
]);

console.log(JSON.stringify({ outputDirectory, ...report }, null, 2));
