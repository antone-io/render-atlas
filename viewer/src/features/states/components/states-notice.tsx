import type { FC } from "react";
import { LoaderCircle, MousePointerClick, TriangleAlert } from "lucide-react";

type NoticeProps = { kind: "loading" | "error" | "empty"; text: string; detail?: string };

export const StatesNotice: FC<NoticeProps> = ({ kind, text, detail }) => (
  <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center text-sm text-neutral-400">
    {kind === "loading" && <LoaderCircle className="size-5 animate-spin text-neutral-500" aria-hidden />}
    {kind === "error" && <TriangleAlert className="size-5 text-rose-400" aria-hidden />}
    {kind === "empty" && <MousePointerClick className="size-5 text-neutral-500" aria-hidden />}
    <p>{text}</p>
    {detail && <p className="max-w-md font-mono text-xs text-neutral-500">{detail}</p>}
  </div>
);
