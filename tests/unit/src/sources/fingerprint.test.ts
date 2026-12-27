import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SourcesSettings } from "../../../../src/config/types.js";
import {
  createFingerprint,
  findAppDir,
  fromSourcesJson,
  toSourcesJson,
} from "../../../../src/sources/fingerprint.js";
import { makeConfig, makeTempDir, writeFile } from "../../helpers.js";

let tmp: ReturnType<typeof makeTempDir>;
beforeEach(() => (tmp = makeTempDir()));
afterEach(() => tmp.cleanup());

const configOf = (sources?: SourcesSettings | false) => ({
  ...makeConfig({ sources }),
  root: tmp.dir,
});
const read = (route: string, locale = "en", sources?: SourcesSettings) =>
  createFingerprint(configOf(sources))({ route, locale })?.files.map(([file]) => file) ?? null;

describe("createFingerprint", () => {
  it("follows relative imports and aliases, however deep, page file first", () => {
    writeFile(
      tmp.dir,
      "tsconfig.json",
      `{ "compilerOptions": { /* alias */ "paths": { "@/*": ["./src/*"] } } }`,
    );
    writeFile(tmp.dir, "src/app/layout.tsx", `import "./globals.css";`);
    writeFile(tmp.dir, "src/app/globals.css", "");
    writeFile(tmp.dir, "src/app/page.tsx", `import { Card } from "@/components/card";`);
    writeFile(tmp.dir, "src/components/card.tsx", `import { price } from "../libs";`);
    writeFile(tmp.dir, "src/libs/index.ts", "");
    writeFile(tmp.dir, "src/libs/unused.ts", "");
    const files = read("/")!;
    expect(files[0]).toBe("src/app/page.tsx");
    expect([...files].sort()).toEqual([
      "src/app/globals.css",
      "src/app/layout.tsx",
      "src/app/page.tsx",
      "src/components/card.tsx",
      "src/libs/index.ts",
    ]);
  });

  it("survives an import cycle", () => {
    writeFile(tmp.dir, "src/app/page.tsx", `import "./a";`);
    writeFile(tmp.dir, "src/app/a.ts", `import "./page";`);
    expect(read("/")).toEqual(["src/app/page.tsx", "src/app/a.ts"]);
  });

  it("keeps only the messages of the page locale", () => {
    writeFile(tmp.dir, "src/app/page.tsx", "");
    writeFile(tmp.dir, "src/i18n/request.ts", "import(`../messages/${locale}.json`)");
    writeFile(tmp.dir, "src/messages/en.json", "{}");
    writeFile(tmp.dir, "src/messages/fr.json", "{}");
    expect(read("/", "fr")).toContain("src/messages/fr.json");
    expect(read("/", "fr")).not.toContain("src/messages/en.json");
  });

  it("never lists a .env file, even imported or included", () => {
    writeFile(tmp.dir, "src/app/page.tsx", `import "../../.env.local";`);
    writeFile(tmp.dir, ".env.local", "A=1");
    writeFile(tmp.dir, "content/.env", "A=1");
    writeFile(tmp.dir, "content/a.md", "");
    expect(read("/", "en", { include: ["content", ".env.local"] })).toEqual([
      "src/app/page.tsx",
      "content/a.md",
    ]);
  });

  it("gives null without a Next.js page, or with `sources: false`", () => {
    expect(read("/")).toBeNull();
    writeFile(tmp.dir, "src/app/page.tsx", "");
    expect(read("/missing")).toBeNull();
    expect(createFingerprint(configOf(false))({ route: "/", locale: "en" })).toBeNull();
  });
});

describe("loaded", () => {
  const codeOf = (route: string, since?: number) =>
    createFingerprint(configOf())({ route, locale: "en" }, since)!;
  const names = (sources: { files: Array<[string, ...unknown[]]> }) =>
    sources.files.map(([file]) => file);

  it("drops a lazy import that the browser never loaded, with all it imports", () => {
    writeFile(tmp.dir, "src/app/page.tsx", `import "../button"; () => import("../popup");`);
    writeFile(tmp.dir, "src/button.tsx", "");
    writeFile(tmp.dir, "src/popup.tsx", `import "./button"; import "./chart";`);
    writeFile(tmp.dir, "src/chart.tsx", "");
    const code = codeOf("/");
    const closed = new Set(["./src/app/page.tsx", "./src/button.tsx"]);
    expect(names(code.loaded(closed))).toEqual(["src/app/page.tsx", "src/button.tsx"]);
    const open = new Set([...closed, "./src/popup.tsx"]);
    expect(names(code.loaded(open))).toHaveLength(4);
    // Liste inconnue : tout compte.
    expect(names(code.loaded(null))).toHaveLength(4);
  });

  it("keeps a lazy import made by the server", () => {
    writeFile(tmp.dir, "src/app/page.tsx", `import("../data"); import("../en.json");`);
    writeFile(tmp.dir, "src/data.ts", "");
    writeFile(tmp.dir, "src/en.json", "{}");
    expect(names(codeOf("/").loaded(new Set(["./src/other.tsx"])))).toHaveLength(3);
    // Un fichier qui n'est pas un script n'est pas dans la liste du navigateur.
    const files = names(codeOf("/").loaded(new Set(["./src/app/page.tsx"])));
    expect(files).toEqual(["src/app/page.tsx", "src/en.json"]);
  });

  it("adds the code of the page shown after a redirect", () => {
    writeFile(tmp.dir, "src/app/a/page.tsx", "a");
    writeFile(tmp.dir, "src/app/b/page.tsx", "b");
    const shown = codeOf("/b", Date.now() + 60_000);
    const { route, files } = codeOf("/a").loaded(null, shown);
    expect(route).toBe("/a");
    expect(files).toEqual([
      ["src/app/a/page.tsx", expect.stringMatching(/^\w{16}$/)],
      ["src/app/b/page.tsx", expect.stringMatching(/^\w{16}$/)],
    ]);
    // Lu après l'image : un fichier modifié entre les deux ne passe pas pour celui de l'image.
    expect(codeOf("/b", 0).files).toEqual([["src/app/b/page.tsx", "changed"]]);
  });
});

describe("findAppDir", () => {
  it("takes the config, then src/app, then app", () => {
    writeFile(tmp.dir, "app/page.tsx", "");
    expect(findAppDir(configOf())).toBe(path.join(tmp.dir, "app"));
    writeFile(tmp.dir, "src/app/page.tsx", "");
    expect(findAppDir(configOf())).toBe(path.join(tmp.dir, "src/app"));
    expect(findAppDir(configOf({ appDir: "app" }))).toBe(path.join(tmp.dir, "app"));
    expect(findAppDir(configOf({ appDir: "nope" }))).toBeNull();
  });
});

describe("toSourcesJson", () => {
  it("writes a shared list once, and reads back the same pages", () => {
    const files: Array<[string, string]> = [["a.ts", "1"]];
    const pages = new Map([
      ["en/desktop/a", { route: "/a", locale: "en", files }],
      ["en/mobile/a", { route: "/a", locale: "en", files }],
    ]);
    const json = toSourcesJson(pages, { root: "..", appDir: "app" });
    expect(json).toMatchObject({ files, sets: [[0]] });
    expect(fromSourcesJson(json)).toEqual(pages);
  });
});
