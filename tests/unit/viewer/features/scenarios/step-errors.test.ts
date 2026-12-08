import { describe, expect, it } from "vitest";

import type { ScenarioStepRecord } from "../../../../../src/report/scenarios-types.js";
import {
  ERRORS,
  errorsLabel,
  matchesStatus,
  shownErrors,
  stepErrorCount,
} from "../../../../../viewer/src/features/scenarios/libs/step-errors.js";

const step = (errors?: string[]): ScenarioStepRecord => ({
  action: "click",
  label: "click",
  status: "ok",
  ...(errors ? { errors } : {}),
});

describe("stepErrorCount", () => {
  it("additionne les erreurs de toutes les étapes", () => {
    expect(stepErrorCount([step(["a", "b"]), step(), step(["c"])])).toBe(3);
  });

  it("vaut 0 sans champ errors (ancien rapport)", () => {
    expect(stepErrorCount([step(), step([])])).toBe(0);
  });
});

describe("shownErrors", () => {
  it("garde 3 erreurs au plus et compte le reste", () => {
    expect(shownErrors(["a", "b", "c", "d", "e"])).toEqual({ shown: ["a", "b", "c"], more: 2 });
  });

  it("montre tout sous la limite", () => {
    expect(shownErrors(["a"])).toEqual({ shown: ["a"], more: 0 });
  });

  it("rend une liste vide sans erreurs", () => {
    expect(shownErrors(undefined)).toEqual({ shown: [], more: 0 });
  });
});

describe("matchesStatus", () => {
  const okClean = { status: "ok", steps: [step()] };
  const okErrors = { status: "ok", steps: [step(["TypeError"])] };
  const failedErrors = { status: "failed", steps: [step(["500 /api"])] };

  it("laisse tout passer avec all", () => {
    expect(matchesStatus(okClean, "all", "all")).toBe(true);
  });

  it("filtre sur le statut du scénario", () => {
    expect(matchesStatus(okErrors, "ok", "all")).toBe(true);
    expect(matchesStatus(failedErrors, "ok", "all")).toBe(false);
  });

  it("errors garde les scénarios avec erreurs d'étape, ok ou failed", () => {
    expect(matchesStatus(okClean, ERRORS, "all")).toBe(false);
    expect(matchesStatus(okErrors, ERRORS, "all")).toBe(true);
    expect(matchesStatus(failedErrors, ERRORS, "all")).toBe(true);
  });
});

describe("errorsLabel", () => {
  it("accorde le pluriel", () => {
    expect(errorsLabel(1)).toBe("1 error");
    expect(errorsLabel(4)).toBe("4 errors");
  });
});
