import type { FC } from "react";
import { ShieldBan, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatSeconds, type Row } from "../libs/rows";
import { errorsLabel, stepErrorCount } from "../libs/step-errors";
import { ScenarioShot } from "./scenario-shot";
import { ScenarioSteps } from "./scenario-steps";

type Props = { row: Row; onOpen: (row: Row, shot: number) => void };

export const ScenarioRow: FC<Props> = ({ row, onOpen }) => {
  const meta = [row.name, row.locale, row.viewport, formatSeconds(row.ms)]
    .filter(Boolean)
    .join(" · ");
  const errors = stepErrorCount(row.steps);
  return (
    <article className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 md:grid-cols-[17.5rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-[13px] font-medium text-neutral-100">{row.title}</h3>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Badge tone={row.status === "ok" ? "success" : "danger"}>
            {row.status === "ok" ? "OK" : "Failed"}
          </Badge>
          {errors > 0 && <Badge tone="warning">{errorsLabel(errors)}</Badge>}
          <span className="font-mono text-[11px] text-neutral-500">{meta}</span>
        </div>
        {row.error && (
          <p className="flex gap-1.5 rounded-md bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-200 ring-1 ring-rose-500/20 ring-inset">
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
            <span className="break-words">{row.error}</span>
          </p>
        )}
        {row.blocked.length > 0 && (
          <div className="rounded-md bg-sky-500/10 px-2 py-1.5 text-[11px] text-sky-200 ring-1 ring-sky-500/20 ring-inset">
            <div className="flex items-center gap-1.5 font-medium">
              <ShieldBan className="size-3.5" aria-hidden />
              Writes blocked
            </div>
            <div className="mt-0.5 font-mono break-words text-sky-200/80">
              {row.blocked.join(", ")}
            </div>
          </div>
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
          <span className="text-xs text-neutral-500">No capture.</span>
        )}
      </div>
    </article>
  );
};
