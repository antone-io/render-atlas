import { Play, Terminal } from "lucide-react";
import type { FC } from "react";

import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";

type Props = {
  value: string;
  error: string | null;
  busy: boolean;
  onChange: (text: string) => void;
  onRun: () => void;
};

/** Commande de la capture, à écrire ou à coller : elle remplit les options, et l'inverse. */
export const CommandEditor: FC<Props> = ({ value, error, busy, onChange, onRun }) => (
  <Field
    label={
      <span className="flex items-center gap-2 [&>svg]:size-3.5">
        <Terminal aria-hidden />
        Command
      </span>
    }
    htmlFor="launcher-command"
    error={error}
    hint="Edit it or paste one: the options follow. Enter runs it."
  >
    <div className="flex items-start gap-2">
      <Textarea
        id="launcher-command"
        // Hauteur du contenu : une longue liste de routes reste lisible en entier.
        className="field-sizing-content max-h-80 min-h-8 min-w-0 flex-1 resize-none font-mono text-xs leading-5 [overflow-wrap:anywhere]"
        rows={1}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        invalid={error !== null}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Maj+Entrée : ligne suivante. Saisie composée (accents, japonais) : Entrée la valide.
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (!busy) onRun();
        }}
      />
      <CopyButton text={value} label="Copy command" />
      <Button
        variant="secondary"
        size="md"
        icon={<Play />}
        disabled={busy || error !== null}
        onClick={onRun}
      >
        Run
      </Button>
    </div>
  </Field>
);
