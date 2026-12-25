import { describe, expect, it } from "vitest";

import type { LauncherInfo } from "../../../../../src/server/launcher-types.js";
import {
  buildCommand,
  shellArg,
} from "../../../../../viewer/src/features/launcher/libs/command.js";
import {
  initialForm,
  wholeAppForm,
} from "../../../../../viewer/src/features/launcher/libs/form.js";

const info = (over: Partial<LauncherInfo> = {}): LauncherInfo => ({
  version: 1,
  configFile: "render-atlas.config.ts",
  locales: ["fr", "en", "de"],
  viewports: ["mobile", "desktop"],
  scenarios: true,
  defaults: { workers: 4, scale: 2, statesMax: 40, statesTime: 120 },
  run: null,
  latestReport: null,
  ...over,
});

describe("buildCommand", () => {
  it("rend la commande nue avec les défauts", () => {
    expect(buildCommand(initialForm(info()), info())).toBe("render-atlas capture");
  });

  it("ajoute le $ final de --only quand les pages enfants sont décochées", () => {
    const form = { ...initialForm(info()), only: "/parametres", children: false };
    expect(buildCommand(form, info())).toBe("render-atlas capture --only '/parametres$'");
  });

  it("met --locale all quand toutes les langues sont cochées", () => {
    const form = { ...initialForm(info()), locales: ["fr", "en", "de"] };
    expect(buildCommand(form, info())).toBe("render-atlas capture --locale all");
  });

  it("liste les langues et écrans choisis", () => {
    const form = { ...initialForm(info()), locales: ["en", "de"], viewports: ["mobile"] };
    expect(buildCommand(form, info())).toBe(
      "render-atlas capture --locale en,de --viewport mobile",
    );
  });

  it("ajoute only (entre apostrophes), workers et scale s'ils changent", () => {
    const form = { ...initialForm(info()), only: "/blog/*", workers: "2", scale: 3 as const };
    expect(buildCommand(form, info())).toBe(
      "render-atlas capture --only '/blog/*' --workers 2 --scale 3",
    );
  });

  it("ajoute --states et seulement les limites changées", () => {
    const form = { ...initialForm(info()), states: true, statesTime: "60" };
    expect(buildCommand(form, info())).toBe("render-atlas capture --states --states-time 60");
  });

  it("ajoute --scenarios seulement si la config en a", () => {
    const form = { ...initialForm(info()), scenarios: true };
    expect(buildCommand(form, info())).toBe("render-atlas capture --scenarios");
    expect(buildCommand(form, info({ scenarios: false }))).toBe("render-atlas capture");
  });
});

describe("shellArg", () => {
  it("laisse nu un argument sûr", () => {
    expect(shellArg("/blog/post,/about")).toBe("/blog/post,/about");
  });

  it("échappe les apostrophes", () => {
    expect(shellArg("it's here")).toBe("'it'\\''s here'");
  });
});

describe("buildCommand --persona", () => {
  const withPersonas = info({
    personas: [
      { id: "admin", label: "admin" },
      { id: "free", label: "Free" },
      { id: "agence", label: "Agence" },
    ],
  });

  it("omet la persona par défaut, écrit all ou la liste sinon", () => {
    const form = initialForm(withPersonas);
    expect(buildCommand(form, withPersonas)).toBe("render-atlas capture");
    expect(buildCommand({ ...form, personas: ["admin", "free", "agence"] }, withPersonas)).toBe(
      "render-atlas capture --persona all",
    );
    expect(buildCommand({ ...form, personas: ["free", "agence"] }, withPersonas)).toBe(
      "render-atlas capture --persona free,agence",
    );
  });
});

describe("buildCommand --name and --all", () => {
  it("quotes the name, and leaves a blank one out", () => {
    const form = initialForm(info());
    expect(buildCommand({ ...form, name: " Mobile redesign " }, info())).toBe(
      "render-atlas capture --name 'Mobile redesign'",
    );
    expect(buildCommand({ ...form, name: " " }, info())).toBe("render-atlas capture");
  });

  it("writes --all for the whole app, with the other changed options", () => {
    const form = wholeAppForm(initialForm(info()), info());
    expect(buildCommand(form, info())).toBe("render-atlas capture --all");
    expect(buildCommand({ ...form, locales: ["en"], statesMax: "10" }, info())).toBe(
      "render-atlas capture --all --locale en --states-max 10",
    );
  });

  it("writes the long flags as soon as one part is missing", () => {
    const form = wholeAppForm(initialForm(info()), info());
    expect(buildCommand({ ...form, scenarios: false }, info())).toBe(
      "render-atlas capture --viewport all --states",
    );
  });
});
