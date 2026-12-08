import type { FC, ReactNode } from "react";

type Props = { children: ReactNode };

export const Kbd: FC<Props> = ({ children }) => (
  <kbd className="rounded border border-white/10 bg-white/5 px-1.5 font-mono text-[11px] leading-5 text-neutral-400">
    {children}
  </kbd>
);
