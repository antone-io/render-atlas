import type { FC, ReactNode } from "react";

type Props = { header: ReactNode; children: ReactNode };

/**
 * Coque de l'app (Coolify « App shell ») : fond `app`, barre du haut de `--header-height`, puis la
 * zone de la vue qui prend toute la hauteur restante (le Canvas s'en sert en entier).
 */
export const AppShell: FC<Props> = ({ header, children }) => (
  <div className="flex min-h-dvh flex-col bg-app">
    {header}
    <div className="flex min-h-0 flex-1 flex-col">{children}</div>
  </div>
);
