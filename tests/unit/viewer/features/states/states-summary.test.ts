import { describe, expect, it } from "vitest";

import type { StatesPage } from "../../../../../src/report/states-types.js";
import { summarizePages } from "../../../../../viewer/src/features/states/libs/states-summary.js";

const page = (extra: Partial<StatesPage> = {}): StatesPage => ({ ...extra }) as StatesPage;

describe("summarizePages", () => {
  it("compte les pages, celles au plafond et la durée en secondes", () => {
    const pages = [
      page({ ms: 1200, truncated: true }),
      page({ ms: 2600 }),
      page({ truncated: false }),
    ];
    expect(summarizePages(pages)).toEqual({ pages: 3, seconds: 4, truncated: 1 });
  });

  it("vaut zéro sans page", () => {
    expect(summarizePages([])).toEqual({ pages: 0, seconds: 0, truncated: 0 });
  });
});
