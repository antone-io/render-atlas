import { describe, expect, it } from "vitest";

import { elementTitle } from "../../../../viewer/src/libs/element-label.js";

const title = (label: string, component: string, text = "") => {
  const { name, detail } = elementTitle({ label, component, text });
  return `${name} / ${detail}`;
};

describe("elementTitle", () => {
  it("puts the name first, then the text, the kind and the flags", () => {
    expect(title("Button", "Button", "Save")).toBe("Button / “Save”");
    expect(title("Input (email)", "Input", "Your e-mail")).toBe("Input / “Your e-mail” · email");
    expect(title("Button [radio] selected on hover", "Button", "FR")).toBe(
      "Button / “FR” · radio · selected on hover",
    );
    expect(title("Tooltip appeared", "Tooltip")).toBe("Tooltip / appeared");
  });

  it("drops a role that repeats the name", () => {
    expect(title("Checkbox [checkbox]", "Checkbox", "Terms")).toBe("Checkbox / “Terms”");
    expect(title("Checkbox [checkbox]", "Checkbox")).toBe("Checkbox / ");
  });

  it("names a pop-up after its title and its button", () => {
    const popup = {
      label: "Modal [dialog]",
      component: "Modal",
      shownBy: { text: "Actions > Invite" },
      states: { popup: { file: "a.png" } },
    };
    expect(elementTitle({ ...popup, text: "Invite a member" })).toEqual({
      name: "Invite a member",
      detail: "opened by “Actions > Invite”",
    });
    expect(elementTitle({ ...popup, text: "" }).name).toBe("Modal");
  });

  it("keeps a label that does not start with the component", () => {
    expect(title("Nav menu", "Header", "Home")).toBe("Nav menu / “Home”");
  });
});
