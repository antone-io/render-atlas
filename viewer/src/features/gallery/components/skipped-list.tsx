import type { FC } from "react";
import type { SkippedRoute } from "@core/report/types";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type Props = { skipped: SkippedRoute[] };

export const SkippedList: FC<Props> = ({ skipped }) => {
  if (!skipped.length) return null;
  return (
    <Card title="Skipped routes" actions={<Badge tone="neutral">{skipped.length}</Badge>} flush>
      <ul className="divide-y divide-divider">
        {skipped.map((s) => (
          <li
            key={s.route}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5"
          >
            <span className="font-mono text-ui text-fg">{s.route}</span>
            <span className="text-2xs text-fg-faint">{s.reason}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
};
