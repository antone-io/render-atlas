// Copie l'export statique de la visionneuse (viewer/out) dans dist/viewer, livré dans le paquet.
import { cpSync, existsSync, rmSync } from "node:fs";

if (!existsSync("viewer/out/index.html")) {
  throw new Error("viewer/out/index.html is missing: run next build viewer first");
}
rmSync("dist/viewer", { recursive: true, force: true });
cpSync("viewer/out", "dist/viewer", { recursive: true });
console.log("[render-atlas] viewer copied to dist/viewer");
