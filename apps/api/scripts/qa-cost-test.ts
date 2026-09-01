import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readConfig } from "../src/config.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

/** One real gpt-image-2 medium-quality edit call, to measure actual cost via image_ai_usage telemetry. */
const config = readConfig();
const outputDirectory = path.resolve(process.cwd(), "qa-output", "cost-test");
await mkdir(outputDirectory, { recursive: true });

const testObject = await sharp({ create: { width: 900, height: 1100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{
    input: Buffer.from(
      '<svg width="900" height="1100">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#8a5a2e"/><stop offset="1" stop-color="#3c2a16"/></linearGradient></defs>' +
      '<rect x="220" y="150" width="460" height="780" rx="40" fill="url(#g)"/>' +
      '<rect x="260" y="230" width="380" height="120" rx="14" fill="#f4ead9"/>' +
      '<circle cx="450" cy="820" r="70" fill="#d8a24a"/>' +
      "</svg>"
    ),
    left: 0, top: 0
  }])
  .png()
  .toBuffer();

const sceneService = new SceneGenerationService(config);
const result = await sceneService.generate(testObject, "wood_table");

await Promise.all([
  writeFile(path.join(outputDirectory, "input.png"), testObject),
  writeFile(path.join(outputDirectory, "output.png"), result)
]);

console.log(JSON.stringify({ outputDirectory, model: config.OPENAI_IMAGE_MODEL, quality: config.OPENAI_IMAGE_QUALITY }, null, 2));
