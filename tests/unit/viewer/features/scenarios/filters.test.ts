import { describe, expect, it } from "vitest";

import type { ScenarioStepRecord } from "../../../../../src/report/scenarios-types.js";
import {
  ALL,
  EMPTY_FILTERS,
  fieldChoices,
  filterRows,
  groupRows,
  routeLabel,
  statusChoices,
  uniqueValues,
  type FilterableRow,
} from "../../../../../viewer/src/features/scenarios/libs/filters.js";
import { ERRORS } from "../../../../../viewer/src/features/scenarios/libs/step-errors.js";

const step = (errors?: string[]): ScenarioStepRecord => ({
  action: "click",
  label: "click",
  status: "ok",
  ...(errors ? { errors } : {}),
});

const row = (over: Partial<FilterableRow>): FilterableRow => ({
  routeKey: "index",
  status: "ok",
  viewport: "desktop",
  locale: "en",
  name: "menu",
  title: "Open menu",
  steps: [step()],
  ...over,
});

const ROWS = [
  row({ name: "menu" }),
  row({ name: "login", status: "failed", locale: "fr" }),
  row({ routeKey: "blog", viewport: "mobile", steps: [step(["TypeError"])] }),
];

describe("filterRows", () => {
  it("garde tout sans filtre", () => {
    expect(filterRows(ROWS, EMPTY_FILTERS)).toHaveLength(3);
  });

  it("combine page, statut, écran et langue", () => {
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, page: "index", locale: "fr" })).toEqual([ROWS[1]]);
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, viewport: "mobile" })).toEqual([ROWS[2]]);
  });

  it("cherche dans le nom, le titre et la route, sans casse", () => {
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, query: " LOGIN " })).toEqual([ROWS[1]]);
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, query: "blog" })).toEqual([ROWS[2]]);
  });

  it("skip ignore le filtre nommé", () => {
    const filters = { ...EMPTY_FILTERS, status: "failed" };
    expect(filterRows(ROWS, filters)).toHaveLength(1);
    expect(filterRows(ROWS, filters, "status")).toHaveLength(3);
  });
});

describe("statusChoices", () => {
  it("compte ok, failed et errors selon les autres filtres", () => {
    const { values, counts, total } = statusChoices(ROWS, { ...EMPTY_FILTERS, locale: "en" });
    expect(values).toEqual(["ok", "failed", ERRORS]);
    expect(total).toBe(2);
    expect(counts.get("ok")).toBe(2);
    expect(counts.get("failed")).toBeUndefined();
    expect(counts.get(ERRORS)).toBe(1);
  });

  it("cache errors sans erreur d'étape", () => {
    expect(statusChoices([ROWS[0]!], EMPTY_FILTERS).values).toEqual(["ok"]);
  });
});

describe("fieldChoices", () => {
  it("liste les valeurs triées et compte hors de son propre filtre", () => {
    const { values, counts, total } = fieldChoices(
      ROWS,
      { ...EMPTY_FILTERS, viewport: "mobile" },
      "viewport",
    );
    expect(values).toEqual(["desktop", "mobile"]);
    expect(total).toBe(3);
    expect(counts.get("desktop")).toBe(2);
  });
});

describe("groupRows, uniqueValues, routeLabel", () => {
  it("groupe par route dans l'ordre d'arrivée", () => {
    expect(groupRows(ROWS).map(([key, list]) => [key, list.length])).toEqual([
      ["index", 2],
      ["blog", 1],
    ]);
  });

  it("rend les routes uniques et triées", () => {
    expect(uniqueValues(ROWS, "routeKey")).toEqual(["blog", "index"]);
  });

  it("montre index comme la racine", () => {
    expect(routeLabel("index")).toBe("/");
    expect(routeLabel("blog/post")).toBe("/blog/post");
    expect(ALL).toBe("all");
  });
});

describe("persona filter", () => {
  const rows = [
    row({ persona: "admin" }),
    row({ persona: "agence" }),
    row({ persona: "agence", locale: "fr" }),
  ];

  it("filters by persona with counts from the other filters", () => {
    expect(filterRows(rows, { ...EMPTY_FILTERS, persona: "agence" })).toHaveLength(2);
    const choices = fieldChoices(rows, { ...EMPTY_FILTERS, locale: "en" }, "persona");
    expect(choices.values).toEqual(["admin", "agence"]);
    expect(choices.counts.get("agence")).toBe(1);
  });

  it("has no persona value without personas", () => {
    expect(uniqueValues([row({})], "persona")).toEqual([]);
    expect(EMPTY_FILTERS.persona).toBe(ALL);
  });
});
