import type { FC } from "react";
import { ShieldBan } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { MockedBadge } from "@/components/ui/mocked-badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatSeconds, type Row } from "../libs/rows";
import { errorsLabel, stepErrorCount } from "../libs/step-errors";
import { ScenarioShot } from "./scenario-shot";
import { ScenarioSteps } from "./scenario-steps";

type Props = { row: Row; onOpen: (row: Row, shot: number) => void };

const STATUS = {
  ok: { tone: "success", children: "OK" },
  failed: { tone: "danger", children: "Failed" },
  running: { tone: "info", children: "Running", pulse: true },
} as const;

export const ScenarioRow: FC<Props> = ({ row, onOpen }) => {
  const meta = [row.name, row.persona, row.locale, row.viewport, formatSeconds(row.ms)]
    .filter(Boolean)
    .join(" · ");
  const errors = stepErrorCount(row.steps);
  return (
    <article className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[17.5rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-ui font-semibold text-fg">{row.title}</h3>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge {...STATUS[row.status]} />
          {errors > 0 && <Badge tone="warning">{errorsLabel(errors)}</Badge>}
          <MockedBadge mocks={row.mocks} />
          <span className="font-mono text-2xs text-fg-faint">{meta}</span>
        </div>
        {row.error && (
          <Callout tone="danger" title="Scenario failed">
            <span className="break-words">{row.error}</span>
          </Callout>
        )}
        {row.warnings?.length ? (
          <Callout tone="warning" title="Mocked responses">
            <span className="break-words">{row.warnings.join(" · ")}</span>
          </Callout>
        ) : null}
        {row.blocked.length > 0 && (
          <Callout tone="info" icon={<ShieldBan />} title="Writes blocked">
            <span className="font-mono break-words">{row.blocked.join(", ")}</span>
          </Callout>
        )}
        <ScenarioSteps steps={row.steps} />
      </div>
      <div className="flex min-w-0 flex-wrap items-start gap-3">
        {row.shots.length ? (
          row.shots.map((shot, i) => (
            <ScenarioShot
              key={shot.file}
              shot={shot}
              frame={row.frame}
              onOpen={() => onOpen(row, i)}
            />
          ))
        ) : (
          <span className="text-xs text-fg-faint">No capture.</span>
        )}
      </div>
    </article>
  );
};
