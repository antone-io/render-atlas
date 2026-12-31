import { describe, expect, it } from "vitest";

import { scenarioSummary } from "../../../../../viewer/src/features/scenarios/libs/summary.js";

describe("scenarioSummary", () => {
  it("compte scénarios, échecs, captures et écritures bloquées distinctes", () => {
    expect(
      scenarioSummary([
        { status: "ok", shots: [1, 2], blocked: ["POST /api/a"] },
        { status: "failed", shots: [3], blocked: ["POST /api/a", "PUT /api/b"] },
        { status: "unknown", shots: [], blocked: [] },
      ]),
    ).toEqual({ scenarios: 3, ok: 1, failed: 2, captures: 3, blocked: 2 });
  });

  it("ne compte pas un scénario en cours comme un échec", () => {
    const row = { status: "running", shots: [1], blocked: [] };
    expect(scenarioSummary([row])).toMatchObject({ scenarios: 1, ok: 0, failed: 0, captures: 1 });
  });

  it("vaut zéro sans ligne", () => {
    expect(scenarioSummary([])).toEqual({
      scenarios: 0,
      ok: 0,
      failed: 0,
      captures: 0,
      blocked: 0,
    });
  });
});
