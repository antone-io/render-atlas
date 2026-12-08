import type { FC } from "react";
import { Clapperboard, LoaderCircle, TriangleAlert } from "lucide-react";

type Props = { kind: "loading" | "error" | "missing" | "empty"; message?: string };

const TEXT: Record<Props["kind"], string> = {
  loading: "Loading scenarios…",
  error: "Could not load the scenarios",
  missing: "No scenarios in this report. Run the capture with --scenarios.",
  empty: "No scenario matches these filters",
};

export const ScenariosState: FC<Props> = ({ kind, message }) => (
  <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center text-sm text-neutral-400">
    {kind === "loading" && (
      <LoaderCircle className="size-5 animate-spin text-neutral-500" aria-hidden />
    )}
    {kind === "error" && <TriangleAlert className="size-5 text-rose-400" aria-hidden />}
    {(kind === "missing" || kind === "empty") && (
      <Clapperboard className="size-5 text-neutral-500" aria-hidden />
    )}
    <p>{TEXT[kind]}</p>
    {message && <p className="max-w-md font-mono text-xs text-neutral-500">{message}</p>}
  </div>
);
