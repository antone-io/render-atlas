import { describe, expect, it } from "vitest";

import { REDIRECT_PREFIX, statusOf } from "../../../../src/report/status.js";

describe("statusOf", () => {
  it("is ok without warnings", () => {
    expect(statusOf({ ok: true, warnings: [] })).toBe("ok");
    expect(statusOf({ ok: true })).toBe("ok");
  });

  it("is redirect with only redirect warnings", () => {
    expect(statusOf({ ok: true, warnings: [`${REDIRECT_PREFIX} /login`] })).toBe("redirect");
  });

  it("is warn with another warning or an error", () => {
    expect(statusOf({ ok: true, warnings: [`${REDIRECT_PREFIX} /login`, "empty page"] })).toBe("warn");
    expect(statusOf({ ok: true, error: "boom" })).toBe("warn");
  });

  it("is failed when not ok", () => {
    expect(statusOf({ ok: false, warnings: ["empty page"] })).toBe("failed");
  });

  it("is loading before everything else", () => {
    expect(statusOf({ ok: false, loading: true })).toBe("loading");
  });
});
