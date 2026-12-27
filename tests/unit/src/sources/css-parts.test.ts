import { describe, expect, it } from "vitest";

import { cssParts, usedCss } from "../../../../src/sources/css-parts.js";
import { parseUses } from "../../../../src/sources/uses.js";

/** Règles de `css` utilisées par un script, sans leurs espaces. */
const used = (css: string, script: string, packages: string[] = []) => {
  const parts = cssParts(css)!;
  const found = usedCss([parts], parseUses(script), new Set(packages));
  return parts.filter((part) => found.has(part)).map((part) => part.text.replace(/\s/g, ""));
};

describe("cssParts", () => {
  it("gives up on a sheet it cannot read", () => {
    expect(cssParts(".a { color: red;")).toBeNull();
    expect(cssParts("} .a {}")).toBeNull();
  });

  it("ignores comments and spaces, not the text of a string", () => {
    const text = (css: string) => cssParts(css)!.map((part) => part.text);
    expect(text(".a {  color: red } /* { */")).toEqual(text(".a { color: red }"));
    expect(text(`.a { content: "/* } */" }`)[0]).toContain("/* } */");
  });

  it("keeps the condition of a rule in its text", () => {
    const [part] = cssParts("@media (width > 9px) { .a { top: 0 } }")!;
    expect(part).toMatchObject({ selectors: [["a"]] });
    expect(part?.text).toContain("@media (width > 9px)");
  });

  it("names a relative import, not a package or an import with a condition", () => {
    const css = `@import "./a.css"; @import "tailwindcss"; @import "./b.css" layer(base);`;
    expect(cssParts(css)!.map((part) => part.imports)).toEqual(["./a.css", undefined, undefined]);
  });
});

describe("usedCss", () => {
  it("takes the rules whose classes are all in the code", () => {
    const css = ".card { top: 0 } .card .title { top: 1px } .other, .card:hover { top: 2px }";
    expect(used(css, `"card"`)).toEqual([".card{top:0}", ".other,.card:hover{top:2px}"]);
    expect(used(css, `"nothing"`)).toEqual([]);
  });

  it("always takes a rule without a class, and a theme class", () => {
    const css = `body { top: 0 } [data-x="a"] { top: 1px } .dark a { top: 2px } a:not(.b) { top: 3px }`;
    expect(used(css, `"dark"`)).toHaveLength(4);
    expect(used(css, "")).toHaveLength(3);
  });

  it("takes the variables and animations that a used rule reads", () => {
    const css = `:root { --a: var(--b); --b: 1px; --c: 2px }
      .card { top: var(--a); animation: fade 1s }
      @keyframes fade { to { opacity: 0 } } @keyframes spin { to { rotate: 1turn } }`;
    expect(used(css, `"card"`)).toEqual([
      ":root{--a:var(--b)}",
      ":root{--b:1px}",
      ".card{top:var(--a);animation:fade1s}",
      "@keyframesfade{to{opacity:0}}",
    ]);
  });

  it("follows Tailwind: theme, utilities and variants", () => {
    const css = `@theme { --color-brand: red; --color-other: blue; --animate-in: in 1s; --spacing: 4px }
      @keyframes in { to { top: 0 } }
      @utility glass { top: 0 } @utility tab-* { top: 1px } @custom-variant pressed (&:active);`;
    expect(used(css, `"bg-brand/50 pressed:glass"`)).toEqual([
      "@theme{--color-brand:red}",
      "@theme{--spacing:4px}",
      "@utilityglass{top:0}",
      "@custom-variantpressed(&:active)",
    ]);
    // Valeur entre crochets : pas un nom composé, `animate-in` n'est pas utilisée.
    expect(used(css, `"animate-[spin_1s] tab-4"`)).toEqual([
      "@theme{--spacing:4px}",
      "@utilitytab-*{top:1px}",
    ]);
  });

  it("reads escaped names and variants set on a parent", () => {
    const css = String.raw`.md\:w-1\.5 { top: 0 } @custom-variant pressed (&:active);`;
    expect(used(css, `"md:w-1.5"`)).toEqual([String.raw`.md\:w-1\.5{top:0}`]);
    expect(used(css, `"group-pressed:flex"`)).toEqual(["@custom-variantpressed(&:active)"]);
  });

  it("takes the names built in the code, and the classes of an imported package", () => {
    const css = ".btn-lg { top: 0 } .recharts-line { top: 1px } :root { --tone-a: red }";
    expect(used(css, "`btn-${size} ${`var(--tone-${tone})`}`")).toHaveLength(2);
    expect(used(css, `"btn-" + size`)).toEqual([".btn-lg{top:0}"]);
    expect(used(css, "", ["recharts"])).toEqual([".recharts-line{top:1px}"]);
    // Le paquet pose aussi les autres classes de la règle.
    expect(used(".recharts-line .tick { top: 0 }", "", ["recharts"])).toHaveLength(1);
  });
});
