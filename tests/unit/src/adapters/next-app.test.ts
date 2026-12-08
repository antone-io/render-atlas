import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { nextAppRoutes, scanAppRoutes } from "../../../../src/adapters/next-app.js";
import { makeTempDir, writeFile } from "../../helpers.js";

describe("scanAppRoutes", () => {
  let cleanup = () => {};
  afterEach(() => cleanup());

  function setup(files: string[]) {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    for (const file of files) writeFile(tmp.dir, file);
    return tmp.dir;
  }

  it("finds the pages and ignores groups, private folders, slots, intercepts and api", () => {
    const app = setup([
      "page.tsx",
      "layout.tsx",
      "(marketing)/about/page.tsx",
      "(marketing)/page.tsx",
      "_components/page.tsx",
      "@modal/login/page.tsx",
      "(.)photos/[id]/page.tsx",
      "api/health/page.ts",
      "blog/[slug]/page.mdx",
      "dashboard/settings/page.jsx",
      "dashboard/route.ts",
    ]);
    expect(scanAppRoutes(app)).toEqual(["/", "/about", "/blog/[slug]", "/dashboard/settings"]);
  });

  it("throws when the folder does not exist", () => {
    expect(() => scanAppRoutes(path.join("/no", "such", "app"))).toThrow("App directory not found");
  });

  it("nextAppRoutes resolves appDir from the root", () => {
    const root = setup(["src/app/page.tsx", "src/app/contact/page.tsx"]);
    expect(nextAppRoutes()({ root })).toEqual([{ path: "/" }, { path: "/contact" }]);
  });
});
