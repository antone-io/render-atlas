"use client";

import type { FC } from "react";
import type { ReportHistory } from "@core/report/history-types";

import { Select } from "@/components/ui/select";
import { versionOptions, viewForReport } from "@/libs/report-history";
import { currentReportId, withReport, type ReportView } from "@/libs/report-source";

type Props = {
  history: ReportHistory;
  view: ReportView;
  /** Liens des vues, sans version. */
  hrefs: Record<ReportView, string>;
};

/**
 * Choix de la version (rapport) affichée. Vraie navigation : la version est dans l'URL, donc
 * partageable, et le retour du navigateur revient à la version d'avant.
 */
export const VersionSelect: FC<Props> = ({ history, view, hrefs }) => {
  const { value, options } = versionOptions(history, currentReportId());
  return (
    <Select
      label="Report version"
      value={value}
      options={options}
      onChange={(id) => {
        if (id === value) return;
        const report = history.reports.find((r) => r.id === id);
        window.location.assign(withReport(hrefs[viewForReport(view, report)], id || null));
      }}
      className="w-96 min-w-0 shrink"
    />
  );
};
