"use client";

import { useEffect, useRef, type FC, type ReactNode } from "react";

import { cn } from "@/libs/cn";

import { CopyButton } from "./copy-button";

type CodeBlockProps = {
  /** Code sur une ligne (défile en largeur) ou plusieurs (`multiline`). */
  code: string;
  /** Petit titre au-dessus (11 px majuscules), avec une icône facultative. */
  label?: ReactNode;
  icon?: ReactNode;
  /** Bouton copier à droite (vrai par défaut). */
  copy?: boolean;
  copyLabel?: string;
  multiline?: boolean;
  className?: string;
};

/** Extrait de code de Coolify : mono 12 px, arrondi 8 px, bord fin, fond `log`, bouton copier. */
export const CodeBlock: FC<CodeBlockProps> = ({
  code,
  label,
  icon,
  copy = true,
  copyLabel = "Copy",
  multiline,
  className,
}) => (
  <div className={cn("space-y-1.5", className)}>
    {label && (
      <div className="flex items-center gap-2 text-2xs font-medium tracking-wide text-fg-faint uppercase [&>svg]:size-3.5">
        {icon}
        {label}
      </div>
    )}
    <div className="flex items-start gap-2 rounded-lg border border-hairline bg-log py-1.5 pr-1.5 pl-3">
      <code
        className={cn(
          "min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs text-fg",
          multiline ? "whitespace-pre" : "whitespace-nowrap",
        )}
      >
        {code}
      </code>
      {copy && <CopyButton text={code} label={copyLabel} />}
    </div>
  </div>
);

type LogViewProps = {
  /** Une ligne par entrée. */
  lines: string[];
  /** Barre compacte au-dessus (titre, filtre, boutons). */
  toolbar?: ReactNode;
  /** Classes de la zone qui défile : hauteur (`max-h-80` par défaut, ex. `h-[28rem] max-h-none`). */
  className?: string;
  /** Texte quand il n'y a aucune ligne. */
  emptyText?: string;
  /** Suit la fin du journal à chaque nouvelle ligne, sauf si l'utilisateur est remonté le lire. */
  follow?: boolean;
};

/** Écart en pixels sous lequel le journal est « en bas » : il suit alors les nouvelles lignes. */
const STICK_PX = 24;

/** Journal (Coolify « Logs ») : zone mono sur fond `log` opaque, une barre d'outils compacte. */
export const LogView: FC<LogViewProps> = ({
  lines,
  toolbar,
  className,
  emptyText = "No output yet",
  follow,
}) => {
  const ref = useRef<HTMLPreElement>(null);
  // Vrai tant que l'utilisateur reste en bas : remonter lire coupe le suivi, revenir en bas le relance.
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (follow && el && stick.current) el.scrollTop = el.scrollHeight;
  }, [follow, lines]);

  return (
    <div className="overflow-hidden rounded-lg border border-hairline bg-log">
      {toolbar && (
        <div className="flex h-9 items-center gap-2 border-b border-divider px-3 text-xs text-fg-dim">
          {toolbar}
        </div>
      )}
      <pre
        ref={ref}
        onScroll={
          follow
            ? (event) => {
                const el = event.currentTarget;
                stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
              }
            : undefined
        }
        className={cn(
          "max-h-80 overflow-auto px-3 py-2 font-mono text-xs leading-5 whitespace-pre-wrap text-fg-dim",
          className,
        )}
      >
        {lines.length ? lines.join("\n") : <span className="text-fg-faint">{emptyText}</span>}
      </pre>
    </div>
  );
};
