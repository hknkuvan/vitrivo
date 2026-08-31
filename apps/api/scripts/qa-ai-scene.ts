import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readConfig } from "../src/config.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

const outputDirectory = path.resolve(process.cwd(), "qa-output");
await mkdir(outputDirectory, { recursive: true });
const product = await readFile(path.join(outputDirectory, "02-transparent.png"));
const service = new SceneGenerationService(readConfig({ IMAGE_COMPOSITION_MODE: "openai", OPENAI_IMAGE_QUALITY: "medium" }));
const result = await service.generate(product, "wood_table");
const outputPath = path.join(outputDirectory, "04-ai-wood-table.png");
await writeFile(outputPath, result);
console.log(`Orta kalite AI sahne üretildi: ${outputPath}`);
