import type { FC } from "react";
import { Clapperboard } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatList } from "@/components/ui/stat-list";
import { scenarioSummary } from "../libs/summary";
import type { Row } from "../libs/rows";

type Props = { rows: Row[] };

export const ScenariosHeader: FC<Props> = ({ rows }) => {
  const sum = scenarioSummary(rows);
  return (
    <PageHeader
      icon={<Clapperboard />}
      eyebrow="Scenarios"
      title="Scripted interactions"
      description="Each scenario starts from a fresh page. Writes (mutations, form posts) are blocked."
      actions={
        <StatList
          items={[
            { label: "Scenarios", value: sum.scenarios },
            { label: "OK", value: sum.ok, tone: "success" },
            { label: "Failed", value: sum.failed, tone: "danger", dim: !sum.failed },
            { label: "Captures", value: sum.captures },
            { label: "Writes blocked", value: sum.blocked, tone: "info", dim: !sum.blocked },
          ]}
        />
      }
    />
  );
};
