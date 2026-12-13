import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = { children: ReactNode; className?: string };

/**
 * Contenu d'une vue de liste (Pages, States, Scenarios, Run) : largeur max 1600 px, marges
 * 16 / 24 px, sections empilées avec 24 px d'écart (Coolify : gap, pas de marges).
 * Le Canvas ne l'utilise pas : il prend tout l'écran.
 */
export const PageContainer: FC<Props> = ({ children, className }) => (
  <main
    className={cn("mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6", className)}
  >
    {children}
  </main>
);
