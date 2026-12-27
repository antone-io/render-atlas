import { describe, expect, it } from "vitest";

import {
  captureKind,
  CONTEXT_PREFIX,
  formatCaptureContext,
  formatCaptureContexts,
  imagePath,
  pageContext,
  pageStatus,
  reportDirFromUrl,
  scenarioContext,
  stateContext,
  type CaptureContext,
} from "../../../../viewer/src/libs/capture-context.js";

const page: CaptureContext = {
  kind: "page",
  route: "/comments",
  url: "http://my-app.localhost/annotations",
  locale: "fr",
  viewport: "desktop",
  file: "fr/desktop/comments.png",
  status: "ok (HTTP 200)",
  warnings: [],
};

describe("formatCaptureContexts", () => {
  it("separates the captures of a section with an empty line, each one once", () => {
    const other = { ...page, locale: "en" };
    expect(formatCaptureContexts([page, other, page])).toBe(
      `${formatCaptureContext(page)}\n\n${formatCaptureContext(other)}`,
    );
    expect(formatCaptureContexts([])).toBe("");
  });
});

describe("formatCaptureContext", () => {
  it("writes the Render Picker format: prefix, then one Key: value line per field", () => {
    expect(formatCaptureContext(page)).toBe(
      [
        CONTEXT_PREFIX,
        "Page: /comments",
        "URL: http://my-app.localhost/annotations",
        "Locale: fr",
        "Viewport: desktop",
        "Capture: Full page",
        "Image: fr/desktop/comments.png",
        "Status: ok (HTTP 200)",
      ].join("\n"),
    );
  });

  it("adds the absolute path when the report folder is known", () => {
    const text = formatCaptureContext(page, "/home/me/reports/2026");
    expect(text).toContain(
      "Image: fr/desktop/comments.png\nFile: /home/me/reports/2026/fr/desktop/comments.png",
    );
  });

  it("writes a state with its name, label, text, warnings and the component last", () => {
    const text = formatCaptureContext({
      ...page,
      kind: "state",
      file: "states/fr/desktop/comments/link-focus.png",
      state: "Focus",
      component: "LinkComponent",
      label: "LinkComponent",
      text: "My App Beta",
      status: undefined,
      warnings: ["Hover not captured"],
    });
    const lines = text.split("\n");
    expect(lines).toContain("Capture: Interaction state · Focus");
    expect(lines).toContain("Label: LinkComponent");
    expect(lines).toContain("Text: My App Beta");
    expect(lines).toContain("Warnings: Hover not captured");
    expect(lines.at(-1)).toBe("React: LinkComponent");
    expect(text).not.toContain("Status:");
  });

  it("writes a scenario with its title, step and technical name, and omits a missing image", () => {
    const text = formatCaptureContext({
      ...page,
      kind: "scenario",
      file: null,
      scenario: "Create a project",
      scenarioName: "create-project",
      step: "Dialog open",
      status: "failed",
      warnings: ["Timeout", ""],
    });
    expect(text).toContain("Capture: Scenario · Create a project · Dialog open");
    expect(text).toContain("Scenario name: create-project");
    expect(text).toContain("Status: failed");
    expect(text).toContain("Warnings: Timeout");
    expect(text).not.toContain("Image:");
    expect(text).not.toContain("File:");
  });
});

describe("helpers", () => {
  it("captureKind", () => {
    expect(captureKind(page)).toBe("Full page");
    expect(captureKind({ ...page, kind: "state" })).toBe("Interaction state");
    expect(captureKind({ ...page, kind: "scenario", scenario: "A" })).toBe("Scenario · A");
  });

  it("reportDirFromUrl reads the folder of a file:// page only", () => {
    expect(reportDirFromUrl("file:///home/me/my%20reports/2026/canvas.html")).toBe(
      "/home/me/my reports/2026",
    );
    expect(reportDirFromUrl("http://127.0.0.1:4600/canvas/")).toBeNull();
    expect(reportDirFromUrl("not a url")).toBeNull();
  });

  it("imagePath", () => {
    expect(imagePath("a/b.png", null)).toBe("a/b.png");
    expect(imagePath("a/b.png", "/r/")).toBe("/r/a/b.png");
  });
});

describe("context builders (canvas, Pages, States, Scenarios)", () => {
  it("pageContext: status and notes (warnings, then the error)", () => {
    const ctx = pageContext({
      route: "/p",
      url: "http://localhost/p",
      locale: "en",
      viewport: "desktop",
      file: "en/desktop/p.png",
      ok: false,
      status: 500,
      loading: true,
      warnings: ["slow"],
      error: "boom",
    });
    expect(ctx).toMatchObject({ kind: "page", route: "/p", file: "en/desktop/p.png" });
    expect(ctx.status).toBe("failed (HTTP 500), loading still visible");
    expect(ctx.warnings).toEqual(["slow", "boom"]);
    expect(pageStatus({})).toBeUndefined();
  });

  it("scenarioContext: title, step, technical name, step status first", () => {
    const sc = {
      route: "/p",
      url: "http://localhost/p",
      locale: "en",
      viewport: "mobile",
      title: "Open",
      name: "open",
      status: "failed",
      error: "Timeout",
    };
    const ctx = scenarioContext(sc, {
      name: "Opened",
      label: "Click",
      status: "ok",
      file: "sc/1.png",
    });
    expect(formatCaptureContext(ctx)).toContain("Capture: Scenario · Open · Opened");
    expect(ctx).toMatchObject({
      scenarioName: "open",
      label: "Click",
      status: "ok",
      warnings: ["Timeout"],
    });
    expect(scenarioContext(sc, { label: "Click", file: "a.png" })).toMatchObject({
      step: "Click",
      label: undefined,
      status: "failed",
    });
  });

  it("names the mocked responses and the scenario warnings", () => {
    const base = { route: "/p", url: "http://localhost/p", locale: "en", viewport: "desktop" };
    const text = formatCaptureContext(
      pageContext({ ...base, file: "p.png", mocks: ["GetSite", "GET /api/me"] }),
    );
    expect(text).toContain("Mocked responses: GetSite, GET /api/me");
    const sc = { ...base, title: "Open", name: "open", status: "ok" };
    const warnings = ["mock never called: GetTypo"];
    expect(
      scenarioContext({ ...sc, mocks: ["GetSite"], warnings }, { file: "a.png" }),
    ).toMatchObject({ mocks: ["GetSite"], warnings });
    expect(formatCaptureContext(scenarioContext(sc, { file: "a.png" }))).not.toContain("Mocked");
  });

  it("stateContext: page of the element, note or no visual change", () => {
    const it0 = {
      label: "Save",
      component: "SaveButton",
      text: "Save",
      locale: "en",
      viewport: "desktop",
      page: { route: "/p", url: "http://localhost/p" },
    };
    expect(stateContext(it0, "Hover", { file: "s/h.png", note: "moved" })).toMatchObject({
      kind: "state",
      route: "/p",
      url: "http://localhost/p",
      state: "Hover",
      file: "s/h.png",
      warnings: ["moved"],
    });
    expect(stateContext(it0, "Focus", { same: true })).toMatchObject({
      file: null,
      warnings: ["No visual change"],
    });
    expect(stateContext(it0, "Hover", {}).frame).toBeUndefined();
  });

  it("stateContext and formatCaptureContext: an element inside an iframe gets a Frame line", () => {
    const inFrame = {
      label: "button",
      component: "button",
      locale: "en",
      viewport: "desktop",
      page: { route: "/p", url: "http://localhost/p" },
      frame: "http://localhost/preview",
    };
    const ctx = stateContext(inFrame, "Rest", { file: "s/r.png" });
    expect(ctx.frame).toBe("http://localhost/preview");
    const lines = formatCaptureContext(ctx).split("\n");
    expect(lines).toContain("Frame: http://localhost/preview");
    // Après la capture, avant l'image : l'agent lit d'abord où se trouve l'élément.
    expect(lines.indexOf("Frame: http://localhost/preview")).toBeLessThan(
      lines.indexOf("Image: s/r.png"),
    );
  });
});

describe("stateContext of a pop-up", () => {
  it("says which button opens it", () => {
    const window = {
      label: "Modal [dialog]",
      component: "Modal",
      text: "Invite a member",
      locale: "en",
      viewport: "desktop",
      page: { route: "/team" },
      shownBy: { text: "Actions > Invite" },
    };
    const text = (states: object) =>
      formatCaptureContext(stateContext({ ...window, states }, "Pop-up", { file: "w.png" }));
    expect(text({ popup: { file: "w.png" } })).toContain("Opened by: Actions > Invite");
    expect(text({ open: { file: "w.png" } })).not.toContain("Opened by");
  });
});
