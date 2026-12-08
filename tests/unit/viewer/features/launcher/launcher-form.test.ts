import { describe, expect, it } from "vitest";

import type { LauncherInfo } from "../../../../../src/server/launcher-types.js";
import {
  defaultViewports,
  formError,
  initialForm,
  toggleValue,
  toRunRequest,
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

describe("initialForm", () => {
  it("prend la première langue, desktop et les défauts du serveur", () => {
    expect(initialForm(info())).toEqual({
      only: "",
      locales: ["fr"],
      viewports: ["desktop"],
      workers: "4",
      scale: 2,
      states: false,
      statesMax: "40",
      statesTime: "120",
      scenarios: false,
    });
  });

  it("prend le premier écran sans desktop", () => {
    expect(defaultViewports(info({ viewports: ["phone", "tablet"] }))).toEqual(["phone"]);
  });
});

describe("toggleValue", () => {
  it("ajoute en gardant l'ordre de la config", () => {
    expect(toggleValue(["de"], "fr", ["fr", "en", "de"])).toEqual(["fr", "de"]);
  });

  it("retire une valeur cochée", () => {
    expect(toggleValue(["fr", "en"], "fr", ["fr", "en", "de"])).toEqual(["en"]);
  });
});

describe("formError", () => {
  const form = initialForm(info());

  it("accepte le formulaire par défaut", () => {
    expect(formError(form)).toBeNull();
  });

  it("refuse une liste de langues ou d'écrans vide", () => {
    expect(formError({ ...form, locales: [] })).toMatch(/locale/);
    expect(formError({ ...form, viewports: [] })).toMatch(/viewport/);
  });

  it("refuse des workers non entiers ou < 1", () => {
    expect(formError({ ...form, workers: "0" })).toMatch(/Workers/);
    expect(formError({ ...form, workers: "2.5" })).toMatch(/Workers/);
    expect(formError({ ...form, workers: "" })).toMatch(/Workers/);
  });

  it("vérifie les limites de states seulement si la case est cochée", () => {
    expect(formError({ ...form, statesTime: "2" })).toBeNull();
    expect(formError({ ...form, states: true, statesMax: "0" })).toMatch(/States max/);
    expect(formError({ ...form, states: true, statesTime: "4" })).toMatch(/States time/);
  });
});

describe("toRunRequest", () => {
  it("envoie langues, écrans, workers et scale", () => {
    expect(toRunRequest(initialForm(info()), info())).toEqual({
      locales: ["fr"],
      viewports: ["desktop"],
      workers: 4,
      scale: 2,
    });
  });

  it("ajoute only (sans espaces), states et ses limites, scenarios", () => {
    const form = {
      ...initialForm(info()),
      only: " /blog/* ",
      states: true,
      statesMax: "10",
      statesTime: "30",
      scenarios: true,
    };
    expect(toRunRequest(form, info())).toMatchObject({
      only: "/blog/*",
      states: true,
      statesMax: 10,
      statesTime: 30,
      scenarios: true,
    });
  });

  it("n'envoie pas les limites de states sans la case", () => {
    const request = toRunRequest({ ...initialForm(info()), statesMax: "10" }, info());
    expect(request).not.toHaveProperty("statesMax");
    expect(request).not.toHaveProperty("states");
  });

  it("ignore scenarios si la config n'en a pas", () => {
    const form = { ...initialForm(info()), scenarios: true };
    expect(toRunRequest(form, info({ scenarios: false }))).not.toHaveProperty("scenarios");
  });
});
