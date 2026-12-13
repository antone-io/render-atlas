"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState, type FC } from "react";

import { copyText } from "@/libs/clipboard";

import type { ButtonSize, ButtonVariant } from "./button";
import { IconButton } from "./icon-button";

type Props = {
  /** Texte copié. */
  text: string;
  /** Bulle et nom accessible avant la copie. */
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  className?: string;
};

/** Bouton copier : icône Copy, puis coche et « Copied » 1,5 s. Marche aussi en file:// (repli). */
export const CopyButton: FC<Props> = ({
  text,
  label = "Copy",
  size = "sm",
  variant = "ghost",
  className,
}) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <IconButton
      variant={variant}
      size={size}
      className={className}
      label={copied ? "Copied" : label}
      icon={copied ? <Check className="text-success" /> : <Copy />}
      onClick={() => void copyText(text).then(setCopied)}
    />
  );
};
