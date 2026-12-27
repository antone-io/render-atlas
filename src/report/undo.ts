/**
 * Annuler et refaire les rafraîchissements d'un rapport (variantes, pages capturées de nouveau).
 *
 * Un rafraîchissement n'efface jamais une image : les nouvelles sont dans `_refresh/<date>/`. Seuls
 * les JSON du rapport changent. Une copie de ces JSON, avant et après, suffit donc pour revenir en
 * arrière ou en avant.
 *
 *   _undo/steps.json          actions faites et annulées
 *   _undo/<id>/before|after/  JSON du rapport avant et après l'action
 */
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
} from "node:fs";
import path from "node:path";

import { writeJson } from "./read-report.js";

/** `_` : ne peut pas être une persona. */
const UNDO_DIR = "_undo";
const STEPS_FILE = "steps.json";
/** Actions gardées : au-delà, les plus anciennes ne s'annulent plus. */
export const MAX_STEPS = 20;
/** `summary.json` en dernier : la galerie relit le rapport quand il change. */
const FILES = ["states.json", "scenarios.json", "sources.json", "summary.json"];

export type UndoStep = {
  id: string;
  /** Texte montré dans la galerie : « Variants (hover) · 3 pages ». */
  label: string;
  at: string;
};

type Steps = { version: 1; done: UndoStep[]; undone: UndoStep[] };

export type UndoAction = "undo" | "redo";

/** Prochaine action à annuler et à refaire ; null : aucune. */
export type UndoState = { undo: string | null; redo: string | null };

const stepsFile = (reportDir: string) => path.join(reportDir, UNDO_DIR, STEPS_FILE);
const stepDir = (reportDir: string, { id }: UndoStep, side = "") =>
  path.join(reportDir, UNDO_DIR, id, side);

function readSteps(reportDir: string): Steps {
  try {
    const steps = JSON.parse(readFileSync(stepsFile(reportDir), "utf8")) as Steps;
    if (Array.isArray(steps.done) && Array.isArray(steps.undone)) return steps;
  } catch {
    // Aucune action encore, ou fichier cassé : l'historique repart de zéro.
  }
  return { version: 1, done: [], undone: [] };
}

function save(reportDir: string, to: string): void {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const name of FILES) {
    const file = path.join(reportDir, name);
    if (existsSync(file)) copyFileSync(file, path.join(to, name));
  }
}

function restore(reportDir: string, from: string): void {
  if (!existsSync(path.join(from, "summary.json")))
    throw new Error("The saved report of this action is missing");
  for (const name of FILES) {
    const file = path.join(reportDir, name);
    const saved = path.join(from, name);
    if (!existsSync(saved)) {
      rmSync(file, { force: true });
      continue;
    }
    // Copie puis renommage : un arrêt au milieu ne laisse jamais un JSON à moitié écrit.
    copyFileSync(saved, `${file}.tmp`);
    renameSync(`${file}.tmp`, file);
  }
  const now = new Date();
  utimesSync(path.join(reportDir, "summary.json"), now, now);
}

/** À appeler avant de changer un rapport. Les actions annulées ne peuvent plus être refaites. */
export function beginStep(reportDir: string, label: string): UndoStep {
  const steps = readSteps(reportDir);
  const at = new Date().toISOString();
  // Deux actions dans la même milliseconde : chacune garde sa propre copie.
  const id = `${at.replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
  const step: UndoStep = { id, label, at };
  save(reportDir, stepDir(reportDir, step, "before"));
  const done = [...steps.done, step];
  const dropped = [...steps.undone, ...done.splice(0, Math.max(0, done.length - MAX_STEPS))];
  writeJson(stepsFile(reportDir), { version: 1, done, undone: [] } satisfies Steps);
  for (const old of dropped) rmSync(stepDir(reportDir, old), { recursive: true, force: true });
  return step;
}

/** L'action n'a rien changé : rien à annuler. */
export function cancelStep(reportDir: string, step: UndoStep): void {
  const steps = readSteps(reportDir);
  writeJson(stepsFile(reportDir), { ...steps, done: steps.done.filter((s) => s.id !== step.id) });
  rmSync(stepDir(reportDir, step), { recursive: true, force: true });
}

/** Annule la dernière action, ou refait la dernière annulée. Null s'il n'y en a pas. */
export function moveStep(reportDir: string, action: UndoAction): UndoStep | null {
  const { done, undone } = readSteps(reportDir);
  const [from, to] = action === "undo" ? [done, undone] : [undone, done];
  const step = from.pop();
  if (!step) return null;
  if (action === "undo") save(reportDir, stepDir(reportDir, step, "after"));
  restore(reportDir, stepDir(reportDir, step, action === "undo" ? "before" : "after"));
  to.push(step);
  writeJson(stepsFile(reportDir), { version: 1, done, undone } satisfies Steps);
  return step;
}

export function undoState(reportDir: string): UndoState {
  const { done, undone } = readSteps(reportDir);
  return { undo: done.at(-1)?.label ?? null, redo: undone.at(-1)?.label ?? null };
}
