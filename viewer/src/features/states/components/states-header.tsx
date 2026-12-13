import type { FC } from "react";
import { MousePointerClick } from "lucide-react";
import type { StatesPage } from "@core/report/states-types";
import { PageHeader } from "@/components/layout/page-header";
import { StatList } from "@/components/ui/stat-list";
import { formatDate } from "@/libs/format";
import { summarizePages } from "../libs/states-summary";

type Props = { baseUrl?: string; startedAt?: string; pages: StatesPage[]; total: number };

export const StatesHeader: FC<Props> = ({ baseUrl, startedAt, pages, total }) => {
  const { pages: count, seconds, truncated } = summarizePages(pages);
  return (
    <PageHeader
      icon={<MousePointerClick />}
      eyebrow="Interaction states"
      title={<span className="font-mono">{baseUrl ?? "Report"}</span>}
      description={formatDate(startedAt) || undefined}
      actions={
        <StatList
          items={[
            { label: "Element types", value: total },
            { label: "Pages", value: count },
            { label: "Time", value: `${seconds} s` },
            { label: "At limit", value: truncated, tone: "warning", dim: !truncated },
          ]}
        />
      }
    />
  );
};
