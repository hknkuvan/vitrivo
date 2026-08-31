import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readConfig } from "../src/config.js";
import { HybridCompositionService } from "../src/services/hybrid-composition-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

const outputDirectory = path.resolve(process.cwd(), "qa-output");
await mkdir(outputDirectory, { recursive: true });
const product = await readFile(path.join(outputDirectory, "02-transparent.png"));
const config = readConfig({ IMAGE_COMPOSITION_MODE: "hybrid", OPENAI_BACKGROUND_QUALITY: "low" });
const backgroundPath = path.join(outputDirectory, "04-hybrid-background.png");
const background = await readFile(backgroundPath).catch(() => new SceneGenerationService(config).generateBackground("wood_table"));
const result = await new HybridCompositionService().compose(product, background, "wood_table");

await Promise.all([
  writeFile(backgroundPath, background),
  writeFile(path.join(outputDirectory, "05-hybrid-composite.png"), result)
]);
console.log(`Düşük maliyetli hibrit sahne üretildi: ${path.join(outputDirectory, "05-hybrid-composite.png")}`);
