import type { FC, ReactNode } from "react";

type Props = { children: ReactNode };

/** Touche de clavier : 11 px mono, bord fin, petite tranche (Coolify). */
export const Kbd: FC<Props> = ({ children }) => (
  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-hairline bg-white/4 px-1.5 font-mono text-2xs text-fg-faint shadow-[0_1px_0_var(--color-depth)]">
    {children}
  </kbd>
);
