"use client";

import { Check, Copy, Terminal } from "lucide-react";
import { useEffect, useState, type FC } from "react";

import { Button } from "@/components/ui/button";
import { copyText } from "@/libs/clipboard";

type Props = { label: string; command: string };

/** Commande CLI équivalente, avec un bouton copier. */
export const CommandLine: FC<Props> = ({ label, command }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-neutral-500 uppercase">
        <Terminal className="size-3.5" aria-hidden />
        {label}
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-black/40 py-1.5 pr-1.5 pl-3">
        <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap text-neutral-200">
          {command}
        </code>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          tooltip={copied ? "Copied" : "Copy command"}
          icon={copied ? <Check /> : <Copy />}
          onClick={() => void copyText(command).then(setCopied)}
        />
      </div>
    </div>
  );
};
