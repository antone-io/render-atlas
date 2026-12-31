import { existsSync, readdirSync, readFileSync, utimesSync } from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { readLiveData, readLiveJson, recoverReport } from "../../../../src/report/read-report.js";
import { makeTempDir, writeFile } from "../../helpers.js";

const tmp = makeTempDir();
afterAll(() => tmp.cleanup());

const LIVE = `window.__ATLAS_DATA__ = ${JSON.stringify({
  "summary.json": { version: 1, results: [] },
  "states.json": { items: [] },
  __live: true,
})};\n`;

describe("readLiveData", () => {
  it("reads the data of atlas-data.js, null when the file is missing or broken", () => {
    const dir = path.join(tmp.dir, "live-read");
    writeFile(dir, "atlas-data.js", 'window.__ATLAS_DATA__ = {"summary.json":{"version":1}};\n');
    expect(readLiveData(dir)).toEqual({ "summary.json": { version: 1 } });
    expect(readLiveData(path.join(tmp.dir, "nowhere"))).toBeNull();
    writeFile(dir, "atlas-data.js", "window.__ATLAS_DATA__ = {broken");
    expect(readLiveData(dir)).toBeNull();
  });
});

describe("readLiveJson", () => {
  it("marks the summary interrupted, unless the capture is running", () => {
    const dir = path.dirname(writeFile(tmp.dir, "json/atlas-data.js", LIVE));
    expect(readLiveJson(dir, "summary.json", false)).toMatchObject({ interrupted: true });
    expect(readLiveJson(dir, "summary.json", true)).toEqual({ version: 1, results: [] });
    expect(readLiveJson(dir, "states.json", false)).toEqual({ items: [] });
    expect(readLiveJson(dir, "scenarios.json", false)).toBeUndefined();
  });

  it("ends the scenario that was playing when the capture was killed", () => {
    const playing = { name: "s", status: "failed", running: true, steps: [] };
    const data = { "scenarios.json": { version: 1, scenarios: [playing] }, __live: true };
    const text = `window.__ATLAS_DATA__ = ${JSON.stringify(data)};`;
    const dir = path.dirname(writeFile(tmp.dir, "playing/atlas-data.js", text));
    expect(readLiveJson(dir, "scenarios.json", true)).toEqual({ version: 1, scenarios: [playing] });
    expect(readLiveJson(dir, "scenarios.json", false)).toEqual({
      version: 1,
      scenarios: [{ name: "s", status: "failed", steps: [], error: "stopped before its end" }],
    });
  });
});

describe("recoverReport", () => {
  it("refuses a capture that is still writing, and touches nothing", () => {
    const dir = path.dirname(writeFile(tmp.dir, "running/atlas-data.js", LIVE));
    expect(() => recoverReport(dir)).toThrow("still writing");
    expect(readdirSync(dir)).toEqual(["atlas-data.js"]);
  });

  it("writes the JSON files of a killed capture", () => {
    const file = writeFile(tmp.dir, "killed/atlas-data.js", LIVE);
    const dir = path.dirname(file);
    const old = new Date(Date.now() - 60_000);
    utimesSync(file, old, old);
    recoverReport(dir);
    const summary = readFileSync(path.join(dir, "summary.json"), "utf8");
    expect(JSON.parse(summary)).toEqual({ version: 1, results: [], interrupted: true });
    expect(existsSync(path.join(dir, "states.json"))).toBe(true);
    expect(existsSync(path.join(dir, "scenarios.json"))).toBe(false);
  });

  it("leaves a finished report as it is", () => {
    const dir = path.dirname(writeFile(tmp.dir, "finished/summary.json", "{}"));
    recoverReport(dir);
    expect(readdirSync(dir)).toEqual(["summary.json"]);
  });
});
