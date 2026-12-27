import { readFileSync } from "node:fs";
import path from "node:path";

import { cssParts, usedCss, type CssPart } from "./css-parts.js";
import { hashOf } from "./files.js";
import { isMessages, parseMessages, usedMessages, type Message } from "./messages.js";
import { addWords, mergeUses, noUses, parseUses, type Uses } from "./uses.js";

/** Au-delà, un fichier cité par une page est une donnée, pas du code : ses noms ne sont pas lus. */
const MAX_TEXT = 1024 * 1024;
/** Classes de thème, souvent posées sur `<html>` par un paquet. */
const THEMES = ["dark", "light"];
const PACKAGE = /(?:^|\/)node_modules\/(?:@([^/]+)\/)?([^/]+)/;

/** Réponses gardées : la galerie redemande l'état toutes les 5 secondes. */
const MAX_ANSWERS = 500;

type Sheet = { file: string; parts: CssPart[]; imports: Sheet[] };

const isSheet = (file: string) => file.endsWith(".css") && !file.endsWith(".module.css");

/**
 * Empreinte de la partie d'un fichier partagé qu'une page utilise : règles d'une feuille de style,
 * textes d'une langue. Sans elle, un mot changé dans `fr.json` rend toutes les images obsolètes.
 * Dans le doute (fichier illisible, sélecteur sans classe, clé calculée), la partie compte.
 */
export class UsedParts {
  private known = new Map<string, { hash: string; value: unknown }>();
  private answers = new Map<string, Map<string, string>>();

  constructor(private root: string) {}

  /**
   * Lecture gardée tant que l'empreinte est la même. Null si le fichier a changé entre-temps.
   * Sans `hash` : le contenu d'aujourd'hui.
   */
  private read<T>(kind: string, file: string, hash: string | null, parse: (text: string) => T) {
    const key = `${kind}\0${file}`;
    const before = this.known.get(key);
    if (before && before.hash === hash) return before.value as T;
    try {
      const content = readFileSync(path.join(this.root, file));
      const now = hashOf(content);
      if (hash !== null && now !== hash) return null;
      if (before?.hash === now) return before.value as T;
      const value = parse(content.toString("utf8"));
      this.known.set(key, { hash: now, value });
      return value;
    } catch {
      return null;
    }
  }

  /**
   * Une feuille et celles qu'elle importe. Une feuille ajoutée ou retirée depuis la capture se voit
   * ainsi dans celle qui l'importe, et seulement pour les pages qui utilisent ses règles.
   */
  private sheet(file: string, hashes: ReadonlyMap<string, string>, above: string[]): Sheet | null {
    const all = this.read("css", file, hashes.get(file) ?? null, cssParts);
    if (!all) return null;
    const imports: Sheet[] = [];
    const parts = all.filter((part) => {
      if (!part.imports) return true;
      const target = path.posix.join(path.posix.dirname(file), part.imports);
      if (above.includes(target)) return true;
      const sheet = this.sheet(target, hashes, [...above, file]);
      if (sheet) imports.push(sheet);
      // Introuvable ou illisible : la ligne elle-même compte.
      return !sheet;
    });
    return { file, parts, imports };
  }

  /** `files` : fichiers d'une page et leur empreinte. Rend celle de la partie utilisée, par fichier. */
  of(files: ReadonlyArray<readonly [file: string, hash: string]>, locale: string) {
    const key = hashOf(JSON.stringify([locale, files]));
    let answer = this.answers.get(key);
    if (!answer) {
      answer = this.compute(files, locale);
      if (this.answers.size >= MAX_ANSWERS) this.answers.clear();
      this.answers.set(key, answer);
    }
    return answer;
  }

  private compute(files: ReadonlyArray<readonly [file: string, hash: string]>, locale: string) {
    const out = new Map<string, string>();
    const hashes = new Map(files);
    const sheets: Sheet[] = [];
    const texts: Array<{ file: string; messages: Message[] }> = [];
    const packages = new Set<string>();
    const all: Uses[] = [];
    for (const [file, hash] of files) {
      const [, scope, name] = PACKAGE.exec(file) ?? [];
      if (name) {
        for (const part of [scope, name]) if (part) packages.add(part.split(/[-_.]/)[0]!);
      } else if (isSheet(file)) {
        const sheet = this.sheet(file, hashes, []);
        // Illisible : sa page ne sait pas ce qu'elle utilise, donc les autres feuilles non plus.
        if (!sheet) return new Map<string, string>();
        sheets.push(sheet);
      } else if (isMessages(file, locale)) {
        const messages = this.read("messages", file, hash, parseMessages);
        if (messages) texts.push({ file, messages });
      } else if (!hash.startsWith("size:")) {
        const uses = this.read("uses", file, hash, (text) =>
          text.length > MAX_TEXT ? noUses() : parseUses(text),
        );
        if (!uses) return new Map<string, string>();
        all.push(uses);
      }
    }
    if (!sheets.length && !texts.length) return out;
    const uses = mergeUses(all);
    for (const { file, messages } of texts) {
      const used = usedMessages(messages, uses, file, locale);
      out.set(file, hashOf(JSON.stringify(used.map(({ key, value }) => `${key}=${value}`).sort())));
    }
    addWords(THEMES.join(" "), uses.words);
    const flat = (sheet: Sheet): CssPart[] => [...sheet.imports.flatMap(flat), ...sheet.parts];
    const used = usedCss([[...new Set(sheets.flatMap(flat))]], uses, packages);
    for (const sheet of sheets) {
      const texts = flat(sheet).flatMap((part) => (used.has(part) ? [part.text] : []));
      out.set(sheet.file, hashOf(JSON.stringify(texts)));
    }
    return out;
  }
}
