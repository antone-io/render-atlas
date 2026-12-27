"use client";

import { useCallback, useMemo, useState } from "react";
import type { Row, Shot } from "../libs/rows";

export type ViewerShot = { row: Row; shot: Shot };

// La place de l'image et pas son fichier : une page refaite change de fichier, la vue reste ouverte.
const keyOf = (row: Row, shot: Shot) => `${row.id}|${row.shots.indexOf(shot)}`;

/**
 * Capture ouverte dans la visionneuse et navigation entre captures. La visionneuse parcourt les
 * captures des lignes visibles, dans l'ordre de la page, et boucle aux extrémités.
 */
export function useShotViewer(visible: Row[]) {
  const [open, setOpen] = useState<string | null>(null);
  const shots = useMemo<ViewerShot[]>(
    () => visible.flatMap((row) => row.shots.map((shot) => ({ row, shot }))),
    [visible],
  );
  const index = shots.findIndex((s) => keyOf(s.row, s.shot) === open);

  const step = useCallback(
    (delta: number) => {
      const next = shots[(index + delta + shots.length) % shots.length];
      if (index >= 0 && next) setOpen(keyOf(next.row, next.shot));
    },
    [index, shots],
  );
  const onPrev = useCallback(() => step(-1), [step]);
  const onNext = useCallback(() => step(1), [step]);
  const onClose = useCallback(() => setOpen(null), []);
  const onOpen = useCallback((row: Row, shot: number) => setOpen(`${row.id}|${shot}`), []);

  return {
    current: shots[index],
    position: `${index + 1} / ${shots.length}`,
    onPrev,
    onNext,
    onClose,
    onOpen,
  };
}
