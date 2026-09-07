import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // API tests import the dependency-free mobile auth helpers. A clean API-only
  // install has no Expo tsconfig; transform those helpers with the API settings.
  esbuild: {
    tsconfigRaw: JSON.stringify({ compilerOptions: { target: "ES2022", useDefineForClassFields: true } })
  },
  test: {
    // Legacy integration suites share storage/ and delete it during teardown.
    fileParallelism: false,
    // Test configurations provide their own credentials; don't load a developer's
    // production .env and accidentally send email or call real image providers.
    env: { DOTENV_CONFIG_PATH: fileURLToPath(new URL("./tests/.env.unused", import.meta.url)) }
  }
});
