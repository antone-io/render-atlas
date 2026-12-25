import { describe, expect, it } from "vitest";

import type { LauncherInfo } from "../../../../../src/server/launcher-types.js";
import {
  defaultPersonas,
  defaultViewports,
  formError,
  initialForm,
  isWholeApp,
  onlyValue,
  parseScale,
  SCALE_OPTIONS,
  toggleValue,
  toRunRequest,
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

describe("initialForm", () => {
  it("prend les défauts de la config quand ils existent, dans l'ordre des cases", () => {
    const base = info();
    const defaults = { ...base.defaults, scale: 1, locales: ["en", "fr"], viewports: ["mobile"] };
    expect(initialForm(info({ defaults }))).toMatchObject({
      locales: ["fr", "en"],
      viewports: ["mobile"],
      scale: 1,
    });
  });

  it("prend la première langue, desktop et les défauts du serveur", () => {
    expect(initialForm(info())).toEqual({
      name: "",
      only: "",
      children: true,
      locales: ["fr"],
      viewports: ["desktop"],
      workers: "4",
      scale: 2,
      states: false,
      statesMax: "40",
      statesTime: "120",
      scenarios: false,
      personas: [],
    });
  });

  it("prend la première persona, ou aucune", () => {
    const personas = [
      { id: "admin", label: "admin" },
      { id: "free", label: "Free" },
    ];
    expect(initialForm(info({ personas })).personas).toEqual(["admin"]);
    expect(defaultPersonas(info())).toEqual([]);
  });

  it("prend le premier écran sans desktop", () => {
    expect(defaultViewports(info({ viewports: ["phone", "tablet"] }))).toEqual(["phone"]);
  });
});

describe("parseScale", () => {
  it("relit la valeur d'un segment", () => {
    expect(SCALE_OPTIONS.map((o) => parseScale(o.value))).toEqual([1, 2, 3]);
    expect(SCALE_OPTIONS.map((o) => o.label)).toEqual(["1x", "2x", "3x"]);
  });

  it("retombe sur 2 pour une valeur inconnue", () => {
    expect(parseScale("4")).toBe(2);
    expect(parseScale("")).toBe(2);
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

describe("onlyValue", () => {
  it("keeps the filter as typed with child pages (default)", () => {
    expect(onlyValue({ only: " /parametres ", children: true })).toBe("/parametres");
  });

  it("adds a final $ to each path or URL without child pages, never to a text filter", () => {
    expect(
      onlyValue({ only: "http://app.localhost/a/b/, /about, /team$, projects", children: false }),
    ).toBe("http://app.localhost/a/b/$,/about$,/team$,projects");
    expect(onlyValue({ only: "", children: false })).toBe("");
  });

  it("is what toRunRequest sends", () => {
    const form = { ...initialForm(info()), only: "/parametres", children: false };
    expect(toRunRequest(form, info()).only).toBe("/parametres$");
  });
});

describe("personas du formulaire", () => {
  const withPersonas = info({
    personas: [
      { id: "admin", label: "admin" },
      { id: "agence", label: "Agence" },
    ],
  });

  it("exige au moins une persona si la config en a", () => {
    const form = initialForm(withPersonas);
    expect(formError(form, withPersonas)).toBeNull();
    expect(formError({ ...form, personas: [] }, withPersonas)).toMatch(/account/);
    expect(formError({ ...initialForm(info()) }, info())).toBeNull();
  });

  it("envoie les personas choisies, rien sans persona", () => {
    const form = { ...initialForm(withPersonas), personas: ["admin", "agence"] };
    expect(toRunRequest(form, withPersonas).personas).toEqual(["admin", "agence"]);
    expect(toRunRequest(initialForm(info()), info())).not.toHaveProperty("personas");
  });
});

describe("whole app", () => {
  const form = {
    ...initialForm(info()),
    name: "v2",
    only: "/blog",
    locales: ["en"],
    workers: "2",
  };

  it("takes every page and viewport, states and scenarios, and keeps the rest", () => {
    expect(wholeAppForm(form, info())).toEqual({
      ...form,
      only: "",
      viewports: ["mobile", "desktop"],
      states: true,
      scenarios: true,
    });
    expect(wholeAppForm(form, info({ scenarios: false })).scenarios).toBe(false);
  });

  it("knows when the form already covers it", () => {
    const whole = wholeAppForm(form, info());
    expect(isWholeApp(form, info())).toBe(false);
    expect(isWholeApp(whole, info())).toBe(true);
    expect(isWholeApp({ ...whole, only: "/blog" }, info())).toBe(false);
    expect(isWholeApp({ ...whole, viewports: ["mobile"] }, info())).toBe(false);
    expect(isWholeApp({ ...whole, scenarios: false }, info())).toBe(false);
  });
});

describe("version name", () => {
  it("is sent trimmed, and left out when blank", () => {
    const form = initialForm(info());
    expect(toRunRequest({ ...form, name: " Mobile redesign " }, info()).name).toBe(
      "Mobile redesign",
    );
    expect(toRunRequest({ ...form, name: "  " }, info())).not.toHaveProperty("name");
  });
});
