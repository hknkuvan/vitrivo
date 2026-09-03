import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { readConfig } from "../src/config.js";
import type { SceneId } from "../src/domain.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

const argumentsWithoutFlags = process.argv.slice(2);
const sceneArgument = argumentsWithoutFlags.find((value) => value.startsWith("--scene="));
const sceneId = (sceneArgument?.split("=")[1] ?? "lifestyle_indoor") as SceneId;
const sourcePaths = argumentsWithoutFlags.filter((value) => !value.startsWith("--")).slice(0, 3).map((value) => path.resolve(value));
if (sourcePaths.length === 0) throw new Error("Kullanım: npm run qa:professional -- <görsel-1> [görsel-2] [görsel-3] --scene=lifestyle_indoor");
if (!(["white_studio", "wood_table", "lifestyle_indoor", "outdoor"] as string[]).includes(sceneId)) throw new Error(`Geçersiz sahne: ${sceneId}`);

const references = await Promise.all(sourcePaths.map((sourcePath) => readFile(sourcePath)));
const startedAt = Date.now();
const output = await new SceneGenerationService(readConfig()).generate(references, sceneId);
const outputDirectory = path.resolve(process.cwd(), "qa-output", `professional-${Date.now()}`);
await mkdir(outputDirectory, { recursive: true });
const outputPath = path.join(outputDirectory, "result.png");
await writeFile(outputPath, output);
const metadata = await sharp(output).metadata();

console.log(JSON.stringify({ outputPath, sceneId, referenceCount: references.length, elapsedSeconds: Math.round((Date.now() - startedAt) / 100) / 10, width: metadata.width, height: metadata.height }, null, 2));
