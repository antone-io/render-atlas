import { describe, expect, it } from "vitest";

import type { LauncherInfo } from "../../../../../src/server/launcher-types.ts";
import { initialForm } from "../../../../../viewer/src/features/launcher/libs/form.ts";
import {
  formStorageKey,
  loadForm,
  restoreForm,
  saveForm,
  type FormStorage,
} from "../../../../../viewer/src/features/launcher/libs/form-storage.ts";

const info: LauncherInfo = {
  version: 1,
  configFile: "render-atlas.config.mjs",
  locales: ["fr", "en"],
  viewports: ["desktop", "mobile"],
  scenarios: true,
  defaults: { workers: 4, scale: 2, statesMax: 40, statesTime: 120 },
  run: null,
  latestReport: null,
};

function memoryStorage(): FormStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

describe("launcher form storage", () => {
  it("gives back the saved choices of the same config", () => {
    const storage = memoryStorage();
    const form = {
      ...initialForm(info),
      name: "Mobile redesign",
      only: "http://app.localhost/projects/acme",
      children: false,
      locales: ["en", "fr"],
      viewports: ["mobile"],
      workers: "2",
      scale: 3 as const,
      states: true,
      statesMax: "10",
      scenarios: true,
    };
    saveForm(info, form, storage);
    expect([...storage.data.keys()]).toEqual([formStorageKey(info)]);
    // Ordre de la config gardé pour les langues.
    expect(loadForm(info, storage)).toEqual({ ...form, locales: ["fr", "en"] });
  });

  it("keeps only the locales and viewports that the config still has", () => {
    const restored = restoreForm(info, { locales: ["de", "en"], viewports: ["tablet"] });
    expect(restored.locales).toEqual(["en"]);
    expect(restored.viewports).toEqual(["desktop"]);
  });

  it("drops scenarios when the config has none, and fields of a wrong type", () => {
    const restored = restoreForm(
      { ...info, scenarios: false },
      { scenarios: true, workers: 8, states: "yes", scale: 7 },
    );
    expect(restored).toMatchObject({ scenarios: false, workers: "4", states: false, scale: 2 });
  });

  it("gives the defaults without storage, with broken JSON, or when storage throws", () => {
    const broken = memoryStorage();
    broken.data.set(formStorageKey(info), "{nope");
    const throwing: FormStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(loadForm(info, null)).toEqual(initialForm(info));
    expect(loadForm(info, broken)).toEqual(initialForm(info));
    expect(loadForm(info, throwing)).toEqual(initialForm(info));
    expect(() => saveForm(info, initialForm(info), throwing)).not.toThrow();
  });
});

describe("launcher form storage personas", () => {
  const withPersonas: LauncherInfo = {
    ...info,
    personas: [
      { id: "admin", label: "admin" },
      { id: "free", label: "Free" },
    ],
  };

  it("keeps known personas, falls back to the first one", () => {
    expect(restoreForm(withPersonas, { personas: ["free", "gone"] }).personas).toEqual(["free"]);
    expect(restoreForm(withPersonas, { personas: ["gone"] }).personas).toEqual(["admin"]);
    expect(restoreForm(info, { personas: ["admin"] }).personas).toEqual([]);
  });
});
