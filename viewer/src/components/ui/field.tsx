import type { FC, ReactNode } from "react";

import { cn } from "@/libs/cn";

type Props = {
  label: ReactNode;
  /** `id` du contrôle : le libellé lui donne le focus au clic. */
  htmlFor?: string;
  /** Aide courte sous le contrôle (11 px, texte faible). Masquée quand `error` est là. */
  hint?: ReactNode;
  /** Message d'erreur sous le contrôle (rouge). Mettre aussi `invalid` sur l'Input. */
  error?: ReactNode;
  children: ReactNode;
  className?: string;
};

/** Champ de formulaire : libellé 13 px, contrôle, puis aide ou erreur (Coolify P4 « label »). */
export const Field: FC<Props> = ({ label, htmlFor, hint, error, children, className }) => (
  <div className={cn("space-y-1.5", className)}>
    <label htmlFor={htmlFor} className="block text-ui font-medium text-fg-dim">
      {label}
    </label>
    {children}
    {error ? (
      <p role="alert" className="text-2xs leading-relaxed text-error">
        {error}
      </p>
    ) : (
      hint && <p className="text-2xs leading-relaxed text-fg-faint">{hint}</p>
    )}
  </div>
);
