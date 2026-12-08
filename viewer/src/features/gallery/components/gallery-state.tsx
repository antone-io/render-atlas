import type { FC } from "react";
import { LoaderCircle, TriangleAlert } from "lucide-react";

type Props = { kind: "loading" | "error" | "empty"; message?: string };

export const GalleryState: FC<Props> = ({ kind, message }) => (
  <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center text-sm text-neutral-400">
    {kind === "loading" && <LoaderCircle className="size-5 animate-spin text-neutral-500" aria-hidden />}
    {kind === "error" && <TriangleAlert className="size-5 text-rose-400" aria-hidden />}
    <p>{kind === "loading" ? "Loading report…" : kind === "error" ? "Could not load the report" : "No capture matches these filters"}</p>
    {message && <p className="max-w-md font-mono text-xs text-neutral-500">{message}</p>}
  </div>
);
