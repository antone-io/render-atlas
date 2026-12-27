import { describe, expect, it } from "vitest";

import type { LauncherInfo } from "../../../../../src/server/launcher-types.js";
import { buildCommand } from "../../../../../viewer/src/features/launcher/libs/command.js";
import {
  initialForm,
  toRunRequest,
  wholeAppForm,
} from "../../../../../viewer/src/features/launcher/libs/form.js";
import {
  parseCommand,
  splitCommand,
} from "../../../../../viewer/src/features/launcher/libs/parse-command.js";

const info: LauncherInfo = {
  version: 1,
  configFile: "render-atlas.config.mjs",
  locales: ["fr", "en"],
  viewports: ["desktop", "tablet", "mobile"],
  scenarios: true,
  personas: [
    { id: "admin", label: "Admin" },
    { id: "free", label: "Free" },
  ],
  defaults: { workers: 4, scale: 2, statesMax: 40, statesTime: 120 },
  run: null,
  latestReport: null,
};
const parse = (text: string) => parseCommand(text, info);

describe("splitCommand", () => {
  it("reads quotes, escapes and line continuations like a shell", () => {
    expect(splitCommand(`a 'b c' "d \\"e\\"" f\\ g ''`)).toEqual(["a", "b c", 'd "e"', "f g", ""]);
    expect(splitCommand("a \\\n  --b 'it'\\''s'")).toEqual(["a", "--b", "it's"]);
  });

  it("never replaces a variable, and refuses an open quote", () => {
    expect(splitCommand('$HOME "$(id)" *')).toEqual(["$HOME", "$(id)", "*"]);
    expect(() => splitCommand("a 'b")).toThrow("Missing closing '");
  });
});

describe("parseCommand", () => {
  it("reads a command pasted from a terminal", () => {
    const form = parse(
      "npx render-atlas --viewport all --name annotations-projets --no-serve --only '/projects$,/comments/[slug]$'",
    );
    expect(form).toMatchObject({
      name: "annotations-projets",
      only: "/projects,/comments/[slug]",
      children: false,
      viewports: info.viewports,
      states: false,
    });
    expect(toRunRequest(form, info)).toMatchObject({
      name: "annotations-projets",
      only: "/projects$,/comments/[slug]$",
      viewports: info.viewports,
      locales: ["fr"],
      personas: ["admin"],
    });
  });

  it("gives back the command of any form", () => {
    const start = initialForm(info);
    for (const form of [
      start,
      wholeAppForm(start, info),
      { ...start, name: "it's mine", only: "/a,projects", locales: ["en"], scale: 3 as const },
      { ...start, states: true, statesMax: "5", statesTime: "60", workers: "2" },
      { ...start, only: "/a,/b/[slug]", children: false, personas: ["admin", "free"] },
    ]) {
      const command = buildCommand(form, info);
      expect(buildCommand(parse(command), info)).toBe(command);
      expect(toRunRequest(parse(command), info)).toEqual(toRunRequest(form, info));
    }
  });

  it("lets a flag win over --all, and takes the defaults for the others", () => {
    expect(parse("render-atlas capture --all --viewport=mobile --locale all")).toEqual({
      ...wholeAppForm(initialForm(info), info),
      viewports: ["mobile"],
      locales: ["fr", "en"],
    });
  });

  it("keeps a text filter, or a mix of exact and wide paths, as written", () => {
    expect(parse("--only '/a$,/b'")).toMatchObject({ only: "/a$,/b", children: true });
    expect(parse("--only projects")).toMatchObject({ only: "projects", children: true });
  });

  it("says what is wrong", () => {
    for (const [text, message] of [
      ["", "Write a render-atlas command."],
      ["ender-atlas capture --all", "starts with render-atlas"],
      ["rm -rf x render-atlas", "Unexpected before render-atlas: rm"],
      ["render-atlas view", "not view"],
      ["render-atlas --all && rm x", "Unexpected: &&"],
      ["render-atlas --nope", "Unknown option: --nope"],
      ["render-atlas --variants hover", "only with render-atlas refresh"],
      ["render-atlas --only", "--only needs a value"],
      ["render-atlas --viewport watch", "--viewport: desktop, tablet, mobile or all"],
      ["render-atlas --scale 4", "--scale: 1, 2 or 3"],
      ["render-atlas --workers x", "Workers: integer >= 1."],
      ["render-atlas --config other.mjs", "this launcher uses render-atlas.config.mjs"],
    ] as const)
      expect(() => parse(text), text).toThrow(message);
    expect(() => parseCommand("render-atlas --scenarios", { ...info, scenarios: false })).toThrow(
      "no scenarios in the config",
    );
  });
});
