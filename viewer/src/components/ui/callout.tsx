import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

export type CalloutTone = "info" | "success" | "warning" | "danger";

const STYLES: Record<
  CalloutTone,
  { icon: typeof Info; shell: string; accent: string; text: string }
> = {
  warning: {
    icon: AlertTriangle,
    shell: "border-warning/20 bg-warning/[0.06]",
    accent: "text-warning",
    text: "text-warning/75",
  },
  danger: {
    icon: AlertCircle,
    shell: "border-error/20 bg-error/[0.07]",
    accent: "text-error",
    text: "text-error/80",
  },
  info: {
    icon: Info,
    shell: "border-brand-light/15 bg-brand/[0.06]",
    accent: "text-brand-light",
    text: "text-fg-dim",
  },
  success: {
    icon: CheckCircle2,
    shell: "border-success/20 bg-success/[0.07]",
    accent: "text-success",
    text: "text-success/80",
  },
};

type Props = {
  tone?: CalloutTone;
  title: ReactNode;
  children?: ReactNode;
  /** Icône lucide à la place de celle du ton (ex. `<ShieldBan />`). */
  icon?: ReactNode;
  /** Affiche une croix de fermeture. */
  onDismiss?: () => void;
  className?: string;
};

/** Encadré d'information (Coolify `callout`) : icône, titre 12 px, texte 12 px, teinte du ton. */
export const Callout: FC<Props> = ({
  tone = "info",
  title,
  children,
  icon,
  onDismiss,
  className,
}) => {
  const style = STYLES[tone];
  const Icon = style.icon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("relative rounded-lg border px-3 py-2.5", style.shell, className)}
    >
      <div className="flex items-start gap-2.5">
        {icon ? (
          <span aria-hidden className={cn("mt-0.5 shrink-0 [&>svg]:size-4", style.accent)}>
            {icon}
          </span>
        ) : (
          <Icon className={cn("mt-0.5 size-4 shrink-0", style.accent)} aria-hidden />
        )}
        <div className={cn("min-w-0 flex-1", onDismiss && "pr-7")}>
          <div className={cn("text-xs font-semibold", style.accent)}>{title}</div>
          {children && <div className={cn("mt-0.5 text-xs leading-5", style.text)}>{children}</div>}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-md outline-none transition-colors hover:bg-white/6 focus-visible:shadow-focus-ring"
          >
            <X className={cn("size-3.5", style.accent)} />
          </button>
        )}
      </div>
    </div>
  );
};
