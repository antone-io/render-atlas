import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/cli.ts"],
  format: ["esm"],
  target: "node22",
  dts: { entry: "src/index.ts" },
  clean: false,
  sourcemap: true,
  // Playwright reste chez l'hôte (peerDependency) : jamais dans le paquet.
  external: ["playwright"],
});
