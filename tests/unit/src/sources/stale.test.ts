import { readFileSync, rmSync, statSync, utimesSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SourcesJson } from "../../../../src/report/sources-types.js";
import { createFingerprint, toSourcesJson } from "../../../../src/sources/fingerprint.js";
import { stalePages, staleReport } from "../../../../src/sources/stale.js";
import { makeConfig, makeTempDir, writeFile } from "../../helpers.js";

let tmp: ReturnType<typeof makeTempDir>;
let report: string;

/** Capture d'un petit projet : `/pricing` importe la carte, qui importe le prix. */
beforeEach(() => {
  tmp = makeTempDir();
  writeFile(tmp.dir, "tsconfig.json", `{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }`);
  writeFile(tmp.dir, "src/app/layout.tsx", "layout");
  writeFile(tmp.dir, "src/app/about/page.tsx", "about");
  writeFile(tmp.dir, "src/app/pricing/page.tsx", `import "@/components/card";`);
  writeFile(tmp.dir, "src/components/card.tsx", `import "../libs/price";`);
  writeFile(tmp.dir, "src/libs/price.ts", "10 EUR");
  report = path.join(tmp.dir, "reports/one");
  writeReport();
});
afterEach(() => tmp.cleanup());

function writeReport() {
  const fingerprint = createFingerprint({ ...makeConfig(), root: tmp.dir });
  const pages = new Map(
    ["about", "pricing"].map((key) => [
      `en/desktop/${key}`,
      fingerprint({ route: `/${key}`, locale: "en" })!,
    ]),
  );
  writeFile(report, "summary.json", "{}");
  writeFile(
    report,
    "sources.json",
    JSON.stringify(toSourcesJson(pages, { root: "../..", appDir: "src/app" })),
  );
}

describe("staleReport", () => {
  it("has every tracked page, up to date just after the capture", () => {
    expect(staleReport(report)).toMatchObject({
      report: "one",
      pages: { "en/desktop/about": { total: 0 }, "en/desktop/pricing": { total: 0 } },
      causes: [],
    });
  });

  it("sees a changed page file, only for this page", () => {
    writeFile(tmp.dir, "src/app/about/page.tsx", "about 2");
    expect(stalePages(report)).toEqual(["en/desktop/about"]);
  });

  it("sees a file imported by an imported file, and names it", () => {
    writeFile(tmp.dir, "src/libs/price.ts", "25 EUR");
    expect(stalePages(report)).toEqual(["en/desktop/pricing"]);
    expect(staleReport(report).pages["en/desktop/pricing"]).toEqual({
      total: 1,
      changes: [{ file: "src/libs/price.ts", change: "changed" }],
    });
  });

  it("forgets a file put back as it was", () => {
    writeFile(tmp.dir, "src/libs/price.ts", "25 EUR");
    expect(stalePages(report)).toHaveLength(1);
    writeFile(tmp.dir, "src/libs/price.ts", "10 EUR");
    expect(stalePages(report)).toEqual([]);
  });

  it("compares the content, not the date", () => {
    const later = new Date(Date.now() + 60_000);
    utimesSync(path.join(tmp.dir, "src/libs/price.ts"), later, later);
    expect(stalePages(report)).toEqual([]);
  });

  it("sees a change that keeps the size and the date", () => {
    const file = path.join(tmp.dir, "src/libs/price.ts");
    expect(stalePages(report)).toEqual([]);
    const { atime, mtime } = statSync(file);
    writeFile(tmp.dir, "src/libs/price.ts", "20 EUR");
    utimesSync(file, atime, mtime);
    expect(stalePages(report)).toEqual(["en/desktop/pricing"]);
  });

  it("sees a deleted file", () => {
    rmSync(path.join(tmp.dir, "src/components/card.tsx"));
    expect(staleReport(report).pages["en/desktop/pricing"]?.changes).toEqual([
      { file: "src/components/card.tsx", change: "deleted" },
    ]);
  });

  it("makes every page outdated for a parent layout, and gives this cause", () => {
    writeFile(tmp.dir, "src/app/layout.tsx", "layout 2");
    writeFile(tmp.dir, "src/libs/price.ts", "25 EUR");
    expect(stalePages(report)).toHaveLength(2);
    expect(staleReport(report).causes).toEqual([
      { file: "src/app/layout.tsx", change: "changed", pages: 2 },
      { file: "src/libs/price.ts", change: "changed", pages: 1 },
    ]);
  });

  it("sees a layout added since the capture", () => {
    writeFile(tmp.dir, "src/app/about/layout.tsx", "new");
    expect(staleReport(report).pages["en/desktop/about"]?.changes).toEqual([
      { file: "src/app/about/layout.tsx", change: "added" },
    ]);
  });

  it("never calls outdated a capture without fingerprint, or a moved project", () => {
    writeFile(tmp.dir, "src/app/layout.tsx", "layout 2");
    writeFile(tmp.dir, "reports/old/summary.json", "{}");
    expect(staleReport(path.join(tmp.dir, "reports/old"))).toMatchObject({ pages: {}, causes: [] });
    writeFile(tmp.dir, "reports/broken/sources.json", "{nope");
    expect(stalePages(path.join(tmp.dir, "reports/broken"))).toEqual([]);
    rmSync(path.join(tmp.dir, "src/app"), { recursive: true });
    expect(staleReport(report).pages).toEqual({});
  });

  describe("shared files", () => {
    const css = (more = "") =>
      `@import "./extra.css"; .card { top: 0 } .about { top: 1px } ${more}`;
    const texts = (card: string, about: string) => JSON.stringify({ card, about });
    /** Une feuille et des textes pour toutes les pages, puis une capture. */
    const capture = () => {
      writeFile(tmp.dir, "src/app/layout.tsx", `import "./globals.css"; import "./en.json";`);
      writeFile(tmp.dir, "src/app/globals.css", css());
      writeFile(tmp.dir, "src/app/extra.css", ".extra { top: 0 }");
      writeFile(tmp.dir, "src/app/en.json", texts("Card", "About"));
      writeFile(tmp.dir, "src/app/about/page.tsx", `<p className="about">{t("about")}</p>`);
      writeFile(tmp.dir, "src/components/card.tsx", `<p className="card">{t("card")}</p>`);
      writeReport();
    };

    it("marks only the pages that use the changed rule or text", () => {
      capture();
      expect(stalePages(report)).toEqual([]);
      writeFile(tmp.dir, "src/app/globals.css", css().replace("1px", "2px"));
      expect(stalePages(report)).toEqual(["en/desktop/about"]);
      expect(staleReport(report).causes).toEqual([
        { file: "src/app/globals.css", change: "changed", pages: 1 },
      ]);
      writeFile(tmp.dir, "src/app/globals.css", css());
      writeFile(tmp.dir, "src/app/en.json", texts("New card", "About"));
      expect(stalePages(report)).toEqual(["en/desktop/pricing"]);
    });

    it("marks no page for an unused rule, and all of them for a global one", () => {
      capture();
      writeFile(tmp.dir, "src/app/globals.css", css(".unused { top: 0 }"));
      expect(stalePages(report)).toEqual([]);
      writeFile(tmp.dir, "src/app/globals.css", css("body { top: 0 }"));
      expect(stalePages(report)).toHaveLength(2);
    });

    it("follows an imported sheet added or removed", () => {
      capture();
      writeFile(tmp.dir, "src/app/globals.css", css().replace(/@import [^;]+;/, ""));
      expect(stalePages(report)).toEqual([]);
      writeFile(tmp.dir, "src/app/new.css", ".about { left: 0 }");
      writeFile(tmp.dir, "src/app/globals.css", `@import "./new.css"; ${css()}`);
      expect(stalePages(report)).toEqual(["en/desktop/about"]);
    });

    it("ignores the order of the texts", () => {
      capture();
      writeFile(tmp.dir, "src/app/en.json", JSON.stringify({ about: "About", card: "Card" }));
      expect(stalePages(report)).toEqual([]);
    });

    it("counts the whole file when it is broken, or in an older report", () => {
      capture();
      writeFile(tmp.dir, "src/app/globals.css", ".card {");
      expect(stalePages(report)).toHaveLength(2);
      writeFile(tmp.dir, "src/app/globals.css", css(".unused { top: 0 }"));
      const file = path.join(report, "sources.json");
      const json = JSON.parse(readFileSync(file, "utf8")) as SourcesJson;
      json.files = json.files.map(([name, hash]) => [name, hash]);
      writeFile(report, "sources.json", JSON.stringify(json));
      expect(stalePages(report)).toHaveLength(2);
    });
  });
});
