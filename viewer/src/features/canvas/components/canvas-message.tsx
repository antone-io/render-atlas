import type { FC } from "react";
import { ImageOff, LoaderCircle, TriangleAlert } from "lucide-react";

type Props = { kind: "loading" | "error" | "empty"; message?: string };

const TEXT = {
  loading: "Loading report…",
  error: "Could not load the report",
  empty: "No capture in this report",
};

export const CanvasMessage: FC<Props> = ({ kind, message }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-sm text-neutral-400">
    {kind === "loading" && (
      <LoaderCircle className="size-5 animate-spin text-neutral-500" aria-hidden />
    )}
    {kind === "error" && <TriangleAlert className="size-5 text-rose-400" aria-hidden />}
    {kind === "empty" && <ImageOff className="size-5 text-neutral-500" aria-hidden />}
    <p>{TEXT[kind]}</p>
    {message && <p className="max-w-md font-mono text-xs text-neutral-500">{message}</p>}
  </div>
);
