import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = {
  title: ReactNode;
  /** Petite ligne au-dessus du titre (11 px majuscules), avec une icône facultative. */
  eyebrow?: ReactNode;
  icon?: ReactNode;
  /** Résumé sous le titre (13 px, texte faible). */
  description?: ReactNode;
  /** À droite : boutons, StatList. */
  actions?: ReactNode;
  className?: string;
};

/** En-tête de page de Coolify : titre 24 px, résumé 13 px faible, actions à droite. */
export const PageHeader: FC<Props> = ({
  title,
  eyebrow,
  icon,
  description,
  actions,
  className,
}) => (
  <header className={cn("flex flex-wrap items-end justify-between gap-6", className)}>
    <div className="min-w-0 space-y-1">
      {(eyebrow || icon) && (
        <div className="flex items-center gap-2 text-2xs font-medium tracking-wide text-fg-faint uppercase [&>svg]:size-3.5">
          {icon}
          {eyebrow}
        </div>
      )}
      <h1 className="truncate text-2xl font-semibold tracking-tight text-fg">{title}</h1>
      {description && <p className="text-ui text-fg-faint">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>
);
