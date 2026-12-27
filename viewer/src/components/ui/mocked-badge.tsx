import type { FC } from "react";

import { Badge } from "./badge";

type Props = { mocks?: string[] };

/** Capture faite avec des réponses simulées : leurs noms sont dans l'infobulle. */
export const MockedBadge: FC<Props> = ({ mocks }) =>
  mocks?.length ? (
    <span title={`Mocked responses: ${mocks.join(", ")}`}>
      <Badge tone="info">Mocked</Badge>
    </span>
  ) : null;
