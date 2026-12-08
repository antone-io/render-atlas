import { reportUrl } from "@/libs/report-source";
/** URL d'un fichier du rapport (voir libs/report-source). */
export function imageUrl(file: string): string {
  return reportUrl(file);
}
