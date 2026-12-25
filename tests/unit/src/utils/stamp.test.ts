import path from "node:path";

import { describe, expect, it } from "vitest";

import { createReportDir } from "../../../../src/utils/stamp.js";
import { makeTempDir, writeFile } from "../../helpers.js";

describe("createReportDir", () => {
  const date = new Date(2026, 0, 5, 9, 7);

  it("creates <date>_<slug>, and never takes an existing directory", () => {
    const { dir, cleanup } = makeTempDir();
    const outDir = path.join(dir, "new/reports");
    const create = (name?: string) => path.relative(outDir, createReportDir(outDir, date, name));
    expect(create()).toBe("2026-01-05_0907");
    expect(create("Été : v2")).toBe("2026-01-05_0907_ete-v2");
    expect(create()).toBe("2026-01-05_0907-2");
    expect(create("Été, v2")).toBe("2026-01-05_0907_ete-v2-2");
    // Un fichier de ce nom compte aussi comme pris.
    writeFile(outDir, "2026-01-05_0907-3");
    expect(create()).toBe("2026-01-05_0907-4");
    cleanup();
  });
});
