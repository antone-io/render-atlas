import type { FC } from "react";
import { shownErrors } from "../libs/step-errors";

type Props = { errors?: string[] };

/** Erreurs relevées pendant une étape (console, réseau) : les premières, puis « +N more ». */
export const StepErrors: FC<Props> = ({ errors }) => {
  const { shown, more } = shownErrors(errors);
  if (!shown.length) return null;
  return (
    <ul className="mt-0.5 flex flex-col gap-0.5 text-warning/90">
      {shown.map((error, i) => (
        <li key={i} className="font-mono break-words">
          {error}
        </li>
      ))}
      {more > 0 && <li className="text-warning/70">+{more} more</li>}
    </ul>
  );
};
