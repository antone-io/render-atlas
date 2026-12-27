import { existsSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  beginStep,
  cancelStep,
  MAX_STEPS,
  moveStep,
  undoState,
} from "../../../../src/report/undo.js";
import { makeTempDir, writeFile } from "../../helpers.js";

describe("undo of a report", () => {
  let tmp: ReturnType<typeof makeTempDir>;
  const file = (name: string) => path.join(tmp.dir, name);
  const read = (name: string) => readFileSync(file(name), "utf8");
  /** Une action qui réécrit le rapport. */
  const act = (label: string, summary: string, states?: string) => {
    const step = beginStep(tmp.dir, label);
    writeFile(tmp.dir, "summary.json", summary);
    if (states) writeFile(tmp.dir, "states.json", states);
    return step;
  };
  beforeEach(() => {
    tmp = makeTempDir();
    writeFile(tmp.dir, "summary.json", "s0");
  });
  afterEach(() => tmp.cleanup());

  it("goes back and forth, and removes a file that was not there before", () => {
    act("one", "s1", "t1");
    act("two", "s2", "t2");
    expect(undoState(tmp.dir)).toEqual({ undo: "two", redo: null });
    expect(moveStep(tmp.dir, "undo")?.label).toBe("two");
    expect([read("summary.json"), read("states.json")]).toEqual(["s1", "t1"]);
    expect(undoState(tmp.dir)).toEqual({ undo: "one", redo: "two" });
    moveStep(tmp.dir, "undo");
    expect(read("summary.json")).toBe("s0");
    expect(existsSync(file("states.json"))).toBe(false);
    expect(moveStep(tmp.dir, "undo")).toBeNull();
    moveStep(tmp.dir, "redo");
    moveStep(tmp.dir, "redo");
    expect([read("summary.json"), read("states.json")]).toEqual(["s2", "t2"]);
    expect(moveStep(tmp.dir, "redo")).toBeNull();
  });

  it("changes the date of the summary: the gallery reads the report again", () => {
    utimesSync(file("summary.json"), 1, 1);
    beginStep(tmp.dir, "one");
    moveStep(tmp.dir, "undo");
    expect(statSync(file("summary.json")).mtimeMs).toBeGreaterThan(1000);
  });

  it("forgets the undone actions when a new one starts", () => {
    act("one", "s1");
    moveStep(tmp.dir, "undo");
    act("other", "s9");
    expect(undoState(tmp.dir)).toEqual({ undo: "other", redo: null });
    expect(readdirSync(file("_undo"))).toHaveLength(2);
  });

  it("forgets an action that changed nothing", () => {
    cancelStep(tmp.dir, beginStep(tmp.dir, "one"));
    expect(undoState(tmp.dir)).toEqual({ undo: null, redo: null });
    expect(readdirSync(file("_undo"))).toEqual(["steps.json"]);
  });

  it("keeps the latest actions only", () => {
    for (let i = 0; i < MAX_STEPS + 2; i++) {
      act(`n${i}`, `s${i}`);
    }
    let count = 0;
    while (moveStep(tmp.dir, "undo")) count++;
    expect(count).toBe(MAX_STEPS);
    expect(read("summary.json")).toBe("s1");
  });

  it("changes nothing when the saved report is missing, or the list is broken", () => {
    writeFile(tmp.dir, "_undo/steps.json", '{"done":[{"id":"gone","label":"one"}],"undone":[]}');
    expect(() => moveStep(tmp.dir, "undo")).toThrow("missing");
    expect(read("summary.json")).toBe("s0");
    writeFile(tmp.dir, "_undo/steps.json", "{nope");
    expect(undoState(tmp.dir)).toEqual({ undo: null, redo: null });
  });
});
