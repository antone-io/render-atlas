import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findRouteFiles } from "../../../../src/sources/route-files.js";
import { makeTempDir, writeFile } from "../../helpers.js";

const tmp = makeTempDir();
const app = path.join(tmp.dir, "src/app");
const files = (route: string, locale = "en") =>
  findRouteFiles(app, route, locale)
    ?.map((file) => path.relative(app, file))
    .sort() ?? null;

beforeAll(() => {
  for (const file of [
    "layout.tsx",
    "page.tsx",
    "(site)/layout.tsx",
    "(site)/about/page.tsx",
    "projects/layout.tsx",
    "projects/[slug]/page.tsx",
    "projects/new/page.tsx",
    "docs/[...path]/page.tsx",
  ])
    writeFile(app, file);
});
afterAll(() => tmp.cleanup());

describe("findRouteFiles", () => {
  it("gives the page and every parent layout", () => {
    expect(files("/")).toEqual(["layout.tsx", "page.tsx"]);
    expect(files("/projects/new")).toEqual([
      "layout.tsx",
      "projects/layout.tsx",
      "projects/new/page.tsx",
    ]);
  });

  it("goes through route groups and dynamic segments", () => {
    expect(files("/about")).toEqual(["(site)/about/page.tsx", "(site)/layout.tsx", "layout.tsx"]);
    expect(files("/projects/[slug]")).toContain("projects/[slug]/page.tsx");
    expect(files("/docs/[...path]")).toContain("docs/[...path]/page.tsx");
  });

  it("gives null for a route without a page", () => {
    expect(files("/nope")).toBeNull();
  });
});
