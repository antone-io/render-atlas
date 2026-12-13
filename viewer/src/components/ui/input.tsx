import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

import { cn } from "@/libs/cn";

/**
 * Classes d'un champ (Coolify P4 « Inputs ») : 32 px, padding 12 px, arrondi 8 px, fond `control`,
 * bord `control-border`, bord violet au focus. Partagées par Input, Textarea, Select et SearchInput.
 */
export const INPUT_CLASS =
  "block h-8 w-full rounded-lg border border-control-border bg-control px-3 text-sm text-fg outline-none " +
  "placeholder:text-fg-faint transition-[border-color,box-shadow] duration-[120ms] ease-out " +
  "hover:border-white/14 focus-visible:border-brand aria-invalid:border-error " +
  "disabled:cursor-not-allowed disabled:opacity-50 read-only:text-fg-faint";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

/** Champ texte. `invalid` : bord rouge et `aria-invalid` (message dans `Field error`). */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(INPUT_CLASS, className)}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean };

/** Zone de texte : même rendu que Input, hauteur libre. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, ...props }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(INPUT_CLASS, "h-auto min-h-20 py-2", className)}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
