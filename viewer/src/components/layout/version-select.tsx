"use client";

import type { FC } from "react";
import { Image as ImageIcon } from "lucide-react";
import type { ReportHistory, ReportInfo } from "@core/report/history-types";

import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { reportParts, versionOptions, viewForReport } from "@/libs/report-history";
import { currentReportId, withReport, type ReportView } from "@/libs/report-source";

type Props = {
  history: ReportHistory;
  view: ReportView;
  /** Liens des vues, sans version. */
  hrefs: Record<ReportView, string>;
};

/** Une version : sa date et son nom à gauche, son état et son nombre d'images à droite. */
const VersionLabel: FC<{ report: ReportInfo }> = ({ report }) => {
  const { date, name, images, imagesText, status } = reportParts(report);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 tabular-nums">{date}</span>
      {name && (
        <Badge tone="info" className="min-w-0 shrink">
          <span className="truncate" title={name}>
            {name}
          </span>
        </Badge>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {status && (
          <Badge tone={status === "live" ? "danger" : "warning"}>
            {status === "live" ? "Live" : "Stopped"}
          </Badge>
        )}
        <span title={imagesText} className="flex">
          <Badge tone="neutral" className="tabular-nums">
            <ImageIcon className="size-3" aria-hidden />
            <span aria-hidden>{images}</span>
            <span className="sr-only">{imagesText}</span>
          </Badge>
        </span>
      </span>
    </span>
  );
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
      options={options.map(({ value: id, report }) => ({
        value: id,
        label: report ? <VersionLabel report={report} /> : "Current report",
      }))}
      onChange={(id) => {
        if (id === value) return;
        const report = history.reports.find((r) => r.id === id);
        window.location.assign(withReport(hrefs[viewForReport(view, report)], id || null));
      }}
      className="w-96 min-w-0 shrink"
    />
  );
};
