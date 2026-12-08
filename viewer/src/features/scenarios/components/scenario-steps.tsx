import type { FC } from "react";
import type { ScenarioStepRecord } from "@core/report/scenarios-types";
import { Badge } from "@/components/ui/badge";
import { shownErrors } from "../libs/step-errors";

type Props = { steps: ScenarioStepRecord[] };

/** Étapes dans l'ordre : échec en rouge avec sa raison, sautée atténuée ; URL et erreurs dessous. */
export const ScenarioSteps: FC<Props> = ({ steps }) => (
  <ol className="flex list-decimal flex-col gap-0.5 pl-4 text-[11px] text-neutral-500 marker:text-neutral-600">
    {steps.map((step, i) => (
      <li
        key={i}
        className={
          step.status === "failed"
            ? "text-rose-300"
            : step.status === "skipped"
              ? "opacity-60"
              : undefined
        }
      >
        <span className="break-words">{step.label}</span>
        {step.status !== "ok" && (
          <span className="ml-1.5 align-middle">
            <Badge tone={step.status === "failed" ? "danger" : "neutral"}>{step.status}</Badge>
          </span>
        )}
        {step.reason && <div className="break-words text-rose-300/80">{step.reason}</div>}
        {step.url && <div className="font-mono break-all text-neutral-500">→ {step.url}</div>}
        <StepErrors errors={step.errors} />
      </li>
    ))}
  </ol>
);

const StepErrors: FC<{ errors?: string[] }> = ({ errors }) => {
  const { shown, more } = shownErrors(errors);
  if (!shown.length) return null;
  return (
    <ul className="mt-0.5 flex flex-col gap-0.5 text-amber-300/90">
      {shown.map((error, i) => (
        <li key={i} className="font-mono break-words">
          {error}
        </li>
      ))}
      {more > 0 && <li className="text-amber-300/70">+{more} more</li>}
    </ul>
  );
};
