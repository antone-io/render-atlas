import { describe, expect, it } from "vitest";

import { isMessages, parseMessages, usedMessages } from "../../../../src/sources/messages.js";
import { parseUses } from "../../../../src/sources/uses.js";

const json = JSON.stringify({
  cart: { title: "Cart", empty: { hint: "Nothing" }, steps: ["one", "two"] },
  status: { open: "Open", done: "Done" },
  home: { title: "Home" },
});
const used = (script: string, file = "messages/en.json") =>
  usedMessages(parseMessages(json)!, parseUses(script), file, "en").map((m) => m.key);

describe("isMessages", () => {
  it("finds the messages of the locale only", () => {
    expect(isMessages("src/messages/en.json", "en")).toBe(true);
    expect(isMessages("messages/en/cart.json", "en")).toBe(true);
    expect(isMessages("messages/fr.json", "en")).toBe(false);
    expect(isMessages("src/data/plans.json", "en")).toBe(false);
  });
});

describe("parseMessages", () => {
  it("gives one entry per text, and null for a broken file", () => {
    expect(parseMessages(json)).toHaveLength(6);
    expect(parseMessages("{nope")).toBeNull();
    expect(parseMessages("[1]")).toBeNull();
  });
});

describe("usedMessages", () => {
  it("joins a namespace and a key, even from two files", () => {
    expect(used(`useTranslations("cart"); t("title")`)).toEqual(["cart.title"]);
    expect(used(`useTranslations("cart"); const KEYS = ["empty.hint"]`)).toEqual([
      "cart.empty.hint",
    ]);
    expect(used(`t("home.title")`)).toEqual(["home.title"]);
    expect(used(`t("title")`)).toEqual([]);
  });

  it("takes the keys built in the code", () => {
    expect(used("t(`status.${id}`)")).toEqual(["status.open", "status.done"]);
    expect(used("useTranslations('cart'); t(`${id}.hint`)")).toContain("cart.empty.hint");
    expect(used(`useTranslations("cart"); t.raw("steps")`)).toEqual(["cart.steps"]);
  });

  it("takes the whole namespace when a key is not known here", () => {
    const all = ["status.open", "status.done"];
    expect(used(`const t = useTranslations("status"); t(task.state)`)).toEqual(all);
    expect(used(`await getTranslations({ locale, namespace: "status" }); t(state)`)).toEqual(all);
  });

  it("reads a choice between two known keys as these keys only", () => {
    expect(used("t(`status.${ok ? 'done' : 'open'}`)")).toEqual(["status.open", "status.done"]);
    expect(used("t(`cart.${ok ? 'title' : 'none'}`)")).toEqual(["cart.title"]);
    expect(used(`useTranslations("cart"); t(ok ? "title" : "none")`)).toEqual(["cart.title"]);
  });

  it("sees other computed keys, whatever the name of the function", () => {
    const all = ["status.open", "status.done"];
    for (const call of ["t(a ?? b)", "t(state as Key)", "t(getKey())", "t(`${id}Title`)"])
      expect(used(`const t = useTranslations("status"); ${call}`), call).toEqual(all);
    expect(used(`const say = useTranslations("status"); say(state)`)).toEqual(all);
  });

  it("uses the file name as a namespace", () => {
    const messages = parseMessages(`{ "title": "Cart", "other": "x" }`)!;
    const uses = parseUses(`useTranslations("cart"); t("title")`);
    const keys = usedMessages(messages, uses, "messages/en/cart.json", "en").map((m) => m.key);
    expect(keys).toEqual(["title"]);
  });
});
