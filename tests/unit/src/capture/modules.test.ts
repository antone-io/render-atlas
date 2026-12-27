import { EventEmitter } from "node:events";

import type { Page } from "playwright";
import { describe, expect, it } from "vitest";

import { chunkOf, moduleFile, watchModules } from "../../../../src/capture/modules.js";

const chunkUrl = (name: string) => `http://app.localhost/_next/static/chunks/${name}.js?v=1`;

/** Fausse page : morceaux demandés, puis liste gardée par webpack. */
class FakePage extends EventEmitter {
  chunks: Array<{ ids: string[]; modules: string[] }> = [];
  load(name: string, ...files: string[]) {
    this.ask(name);
    this.chunks.push({ ids: [name], modules: files.map((f) => `(app-pages-browser)/./${f}`) });
  }
  ask(name: string) {
    this.emit("request", { url: () => chunkUrl(encodeURI(name)) });
  }
  evaluate = async () => this.chunks;
}
const watch = () => {
  const page = new FakePage();
  return { page, modules: watchModules(page as unknown as Page) };
};

describe("chunkOf, moduleFile", () => {
  it("reads the name of an app chunk, not the runtime or another script", () => {
    expect(chunkOf(chunkUrl("app/%5Blocale%5D/page"))).toBe("app/[locale]/page");
    expect(chunkOf(chunkUrl("webpack"))).toBeNull();
    expect(chunkOf("http://app.localhost/script.js")).toBeNull();
    expect(chunkOf("blob:x")).toBeNull();
  });

  it("reads the file of a module, not an internal module", () => {
    expect(moduleFile("(app-pages-browser)/./src/a.tsx")).toBe("./src/a.tsx");
    expect(moduleFile("(app-pages-browser)/../ui/b.tsx?x")).toBe("../ui/b.tsx");
    expect(moduleFile("?1234")).toBeNull();
  });
});

describe("watchModules", () => {
  it("adds up the files loaded before and after a reload", async () => {
    const { page, modules } = watch();
    page.load("app/page", "src/page.tsx");
    page.load("menu", "src/menu.tsx");
    await modules.read();
    page.chunks = [];
    page.load("app/page", "src/page.tsx");
    await modules.read();
    expect([...modules.files()!]).toEqual(["./src/page.tsx", "./src/menu.tsx"]);
  });

  it("gives null when the list is not sure", async () => {
    const { page, modules } = watch();
    await modules.read();
    // Aucune liste : autre outil que webpack.
    expect(modules.files()).toBeNull();
    page.load("app/page", "src/page.tsx");
    page.ask("lost");
    await modules.read();
    expect(modules.files()).toBeNull();
  });
});
