import { describe, expect, it } from "vitest";

import type { RunStatus } from "../../../../../src/server/launcher-types.js";
import {
  EMPTY_LOG,
  errorMessage,
  formatDuration,
  mergeLog,
  runDuration,
} from "../../../../../viewer/src/features/launcher/libs/run.js";

const status = (over: Partial<RunStatus> = {}): RunStatus => ({
  id: 1,
  state: "running",
  startedAt: "2026-12-08T10:00:00.000Z",
  command: "render-atlas capture",
  log: [],
  logStart: 0,
  logTotal: 0,
  ...over,
});

describe("mergeLog", () => {
  it("ajoute les nouvelles lignes et avance since", () => {
    const first = mergeLog(EMPTY_LOG, status({ log: ["a", "b"], logTotal: 2 }));
    const next = mergeLog(first, status({ log: ["c"], logStart: 2, logTotal: 3 }));
    expect(next).toEqual({ runId: 1, lines: ["a", "b", "c"], next: 3 });
  });

  it("ne double pas les lignes d'une réponse en recouvrement", () => {
    const prev = { runId: 1, lines: ["a", "b", "c"], next: 3 };
    expect(mergeLog(prev, status({ log: ["b", "c", "d"], logStart: 1 })).lines).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("repart de zéro pour un autre run", () => {
    const prev = { runId: 1, lines: ["a"], next: 1 };
    expect(mergeLog(prev, status({ id: 2, log: ["x"] }))).toEqual({
      runId: 2,
      lines: ["x"],
      next: 1,
    });
  });

  it("reprend un run déjà commencé (log partiel)", () => {
    expect(mergeLog(EMPTY_LOG, status({ log: ["k"], logStart: 10 })).next).toBe(11);
  });
});

describe("formatDuration", () => {
  it("formate secondes, minutes et heures", () => {
    expect(formatDuration(8_400)).toBe("8 s");
    expect(formatDuration(125_000)).toBe("2 min 05 s");
    expect(formatDuration(3_720_000)).toBe("1 h 02 min");
  });
});

describe("runDuration", () => {
  it("compte jusqu'à endedAt, sinon jusqu'à maintenant", () => {
    const now = Date.parse("2026-12-08T10:00:30.000Z");
    expect(runDuration(status(), now)).toBe(30_000);
    expect(runDuration(status({ endedAt: "2026-12-08T10:00:10.000Z" }), now)).toBe(10_000);
  });
});

describe("errorMessage", () => {
  it("lit le champ error d'un corps JSON", () => {
    expect(errorMessage(400, '{"error":"--scale: 1, 2 or 3"}')).toBe(
      "Invalid options: --scale: 1, 2 or 3",
    );
  });

  it("explique un 409", () => {
    expect(errorMessage(409, "")).toBe("A capture is already running.");
  });

  it("garde un corps texte", () => {
    expect(errorMessage(500, "boom")).toBe("Server error (500): boom");
  });
});
