import { describe, expect, it } from "vitest";

import { importsFrom, parseImports, parseLazyImports } from "../../../../src/sources/imports.js";

describe("importsFrom", () => {
  it("reads scripts and styles, nothing else", () => {
    expect(importsFrom("a.tsx")).toBe("script");
    expect(importsFrom("a.module.css")).toBe("style");
    expect(importsFrom("a.png")).toBeNull();
  });
});

describe("parseImports", () => {
  it("finds static, dynamic and re-exported modules", () => {
    const found = parseImports(
      "a.tsx",
      `import a from "./a";
import { b, type B } from '@/b';
import "./side.css";
export * from "./c";
export { d } from "./d";
const e = () => import("./e");`,
    );
    expect([...found].sort()).toEqual(["./a", "./c", "./d", "./e", "./side.css", "@/b"]);
  });

  it("ignores type-only imports: they change nothing on the page", () => {
    expect(
      parseImports("a.ts", `import type { A } from "./a";\nexport type { B } from "./b";`),
    ).toEqual([]);
    expect(parseImports("a.ts", `import { type A, type B } from "./a";`)).toEqual([]);
    expect(parseImports("a.ts", `import { type A, b } from "./a";`)).toEqual(["./a"]);
  });

  it("tells apart what is loaded only on demand", () => {
    const code = `import "./both"; import("./both"); lazy(() => import("./menu")); require("./now");`;
    expect([...parseLazyImports("a.tsx", code)]).toEqual(["./menu"]);
  });

  it("finds imports and files of a style", () => {
    const found = parseImports(
      "a.css",
      `@import "./base.css"; .a { background: url("./bg.png"); composes: b from "./b.css"; }`,
    );
    expect(found).toEqual(expect.arrayContaining(["./base.css", "./bg.png", "./b.css"]));
  });
});
