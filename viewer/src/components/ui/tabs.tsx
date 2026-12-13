import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

export type TabItem = {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  /** Onglet lien (`<a>`, pas next/link : file://). Sinon bouton qui appelle `onChange`. */
  href?: string;
  /** Compteur facultatif après le libellé. */
  count?: number;
};

type Props = {
  items: TabItem[];
  value: string;
  onChange?: (value: string) => void;
  /** Nom accessible du groupe. */
  label: string;
  className?: string;
};

/**
 * Onglets en pastilles (`app-tab` de Coolify) : 28 px, 13 px, onglet actif en teinte violette avec
 * anneau. Sert à changer de vue dans une page. La navigation principale est dans AtlasNav.
 */
export const Tabs: FC<Props> = ({ items, value, onChange, label, className }) => (
  <nav aria-label={label} className={cn("flex flex-wrap items-center gap-1", className)}>
    {items.map((item) => {
      const active = item.value === value;
      const classes = cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-ui font-medium outline-none",
        "transition-colors duration-[120ms] focus-visible:shadow-focus-ring [&>svg]:size-3.5",
        active
          ? "bg-brand/15 text-brand-light ring-1 ring-brand-light/25 hover:bg-brand/20"
          : "text-fg-dim hover:bg-white/5 hover:text-fg",
      );
      const content = (
        <>
          {item.icon}
          {item.label}
          {item.count !== undefined && (
            <span className={cn("tabular-nums", active ? "text-brand-light/70" : "text-fg-faint")}>
              {item.count}
            </span>
          )}
        </>
      );
      return item.href ? (
        <a
          key={item.value}
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={classes}
        >
          {content}
        </a>
      ) : (
        <button
          key={item.value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange?.(item.value)}
          className={classes}
        >
          {content}
        </button>
      );
    })}
  </nav>
);
