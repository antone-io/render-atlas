import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { writeAtlasData, writeReportPages } from "../../../../src/report/write-pages.js";
import { makeTempDir, writeFile } from "../../helpers.js";

/** Faux export de la visionneuse : une page par vue et un fichier JS. */
function fakeViewer(): string {
  const { dir } = makeTempDir();
  for (const page of ["index.html", "states/index.html", "scenarios/index.html", "canvas/index.html"]) {
    writeFile(dir, page, `<html>${page}</html>`);
  }
  writeFile(dir, "_next/static/chunks/app.js", "console.log(1)");
  return dir;
}

describe("writeReportPages", () => {
  it("writes the pages, _next and atlas-data.js for the JSON files present", () => {
    const viewer = fakeViewer();
    const { dir: report } = makeTempDir();
    writeFile(report, "summary.json", JSON.stringify({ version: 1, note: "</script>" }));
    writeFile(report, "states.json", JSON.stringify({ items: [] }));
    const written = writeReportPages(report, viewer).map((f) => path.basename(f));
    expect(written).toEqual(["index.html", "states.html", "canvas.html"]);
    expect(readFileSync(path.join(report, "states.html"), "utf8")).toContain("states/index.html");
    expect(existsSync(path.join(report, "scenarios.html"))).toBe(false);
    expect(existsSync(path.join(report, "_next/static/chunks/app.js"))).toBe(true);
    const data = readFileSync(path.join(report, "atlas-data.js"), "utf8");
    expect(data).toMatch(/^window\.__ATLAS_DATA__ = /);
    // Un texte de page ne peut pas fermer la balise script.
    expect(data).not.toContain("</script>");
    expect(data).toContain('"states.json"');
  });

  it("writes live data from memory, marked __live, without JSON files on disk", () => {
    const { dir: report } = makeTempDir();
    const written = writeReportPages(report, fakeViewer(), { "summary.json": { version: 1 }, "states.json": { items: [] } });
    expect(written.map((f) => path.basename(f))).toEqual(["index.html", "states.html", "canvas.html"]);
    expect(existsSync(path.join(report, "summary.json"))).toBe(false);
    expect(readFileSync(path.join(report, "atlas-data.js"), "utf8")).toContain('"__live":true');
  });

  it("rewrites atlas-data.js in place, without __live at the end of the run", () => {
    const { dir: report } = makeTempDir();
    writeAtlasData(report, { "summary.json": { n: 1 } }, true);
    writeAtlasData(report, { "summary.json": { n: 2 } }, false);
    const data = readFileSync(path.join(report, "atlas-data.js"), "utf8");
    expect(data).toContain('"n":2');
    expect(data).not.toContain("__live");
    expect(existsSync(path.join(report, "atlas-data.js.tmp"))).toBe(false);
  });

  it("fails without summary.json or without the viewer", () => {
    const { dir: report } = makeTempDir();
    expect(() => writeReportPages(report, fakeViewer())).toThrow("No summary.json");
    expect(() => writeReportPages(report, makeTempDir().dir)).toThrow("Viewer is missing");
  });
});
