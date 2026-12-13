import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  /** Icône lucide (rendue dans une tuile de 44 px). */
  icon?: ReactNode;
  /** Bouton ou lien sous le texte. */
  action?: ReactNode;
  size?: "sm" | "base" | "lg";
  /** `danger` : icône rouge, pour une erreur de chargement. */
  tone?: "neutral" | "danger";
  /** `false` dans une Card : la carte sert déjà de cadre, seul le texte centré reste. */
  framed?: boolean;
  className?: string;
};

const MIN_HEIGHT = { sm: "min-h-32", base: "min-h-40", lg: "min-h-96" };

/** État vide de Coolify : texte centré, tuile d'icône facultative, jamais de bord pointillé. */
export const EmptyState: FC<Props> = ({
  title,
  description,
  icon,
  action,
  size = "base",
  tone = "neutral",
  framed = true,
  className,
}) => {
  const body = (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-8 text-center",
        MIN_HEIGHT[size],
        framed && "rounded-lg border border-well-border bg-card shadow-well",
      )}
    >
      {icon && (
        <div
          className={cn(
            "mb-4 flex size-11 items-center justify-center rounded-xl border border-hairline bg-white/4 shadow-depth [&>svg]:size-5",
            tone === "danger" ? "text-error" : "text-fg-faint",
          )}
        >
          {icon}
        </div>
      )}
      <h2 className="text-sm font-medium text-fg">{title}</h2>
      {description && <p className="mt-1 max-w-md text-ui text-fg-faint">{description}</p>}
      {action && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>
      )}
    </div>
  );
  if (!framed) return <div className={className}>{body}</div>;
  return (
    <div className={cn("w-full rounded-xl border border-hairline bg-card-frame p-1.5", className)}>
      {body}
    </div>
  );
};
