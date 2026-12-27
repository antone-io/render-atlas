import type { FC } from "react";
import {
  AppWindow,
  Circle,
  Focus,
  MessageSquare,
  MousePointer2,
  PanelTopOpen,
  Pointer,
  SquareCheck,
  type LucideIcon,
} from "lucide-react";
import type { StateKey } from "@core/report/states-types";

/** Une icône par état, la même dans le menu, le canevas et la vue States. */
const ICONS: Record<StateKey, LucideIcon> = {
  rest: Circle,
  hover: MousePointer2,
  focus: Focus,
  active: Pointer,
  checked: SquareCheck,
  open: PanelTopOpen,
  "open-hover": MousePointer2,
  "open-focus": Focus,
  "open-active": Pointer,
  popup: AppWindow,
  tooltip: MessageSquare,
};

type Props = { state: StateKey; className?: string };

/** Icône d'un état d'interaction. Décorative : le nom de l'état est toujours écrit à côté. */
export const StateIcon: FC<Props> = ({ state, className }) => {
  const Icon = ICONS[state];
  return <Icon className={className} aria-hidden />;
};
