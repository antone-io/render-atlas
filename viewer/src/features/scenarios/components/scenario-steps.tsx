import type { FC } from "react";
import type { ScenarioStepRecord } from "@core/report/scenarios-types";
import { Badge } from "@/components/ui/badge";
import { StepErrors } from "./step-errors";

type Props = { steps: ScenarioStepRecord[] };

/** Étapes dans l'ordre : échec en rouge avec sa raison, sautée atténuée ; URL et erreurs dessous. */
export const ScenarioSteps: FC<Props> = ({ steps }) => (
  <ol className="flex list-decimal flex-col gap-0.5 pl-4 text-2xs text-fg-faint marker:text-neutral-600">
    {steps.map((step, i) => (
      <li
        key={i}
        className={
          step.status === "failed"
            ? "text-error"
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
        {step.reason && <div className="break-words text-error/80">{step.reason}</div>}
        {step.url && <div className="font-mono break-all text-fg-faint">→ {step.url}</div>}
        <StepErrors errors={step.errors} />
      </li>
    ))}
  </ol>
);
