// Repris de RenderFlow : src/lib/utils/app/button-size.ts. Valeurs alignées sur Coolify (DESIGN.md P3) :
// md = 32 px, padding 10 px, texte 13 px ; arrondi 6 px par défaut, icône seule comprise.
/**
 * `auto` : pas de boîte de taille, le contenu décide (carte ou miniature cliquable,
 * lien texte, ligne de liste, bouton flottant). Seul cas où l'appelant pose ses
 * propres classes de hauteur et de padding.
 */
export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl" | "auto";

// Taille = hauteur fixe (pas de padding vertical) : deux boutons de même `size` ont
// toujours la même hauteur, quels que soient l'icône et le texte. L'icône prend la
// taille de la variante par défaut (`:where` : spécificité nulle, une classe posée sur
// l'icône garde la priorité). xs reste à 20 px au toucher (chrome dense, choix de l'utilisateur).
// Échelle : xs 20 px, sm 24 px, md 32 px, lg 40 px, xl 44 px (landing : hauteur des pilules).
// Classes de taille interdites dans la className d'un Button (règle ESLint, eslint.config.mjs).
const TEXT: Record<ButtonSize, string> = {
  xs: "h-5 px-1.5 text-[10px] [:where(&)_svg]:size-3",
  sm: "h-7 px-2 text-xs [:where(&)_svg]:size-3.5",
  md: "h-8 px-2.5 text-ui [:where(&)_svg]:size-4",
  lg: "h-10 px-5 text-base [:where(&)_svg]:size-4.5",
  xl: "h-11 px-6 text-base [:where(&)_svg]:size-5",
  auto: "",
};

const ICON_ONLY: Record<ButtonSize, string> = {
  xs: "size-5 [:where(&)_svg]:size-3",
  sm: "size-7 [:where(&)_svg]:size-3.5",
  md: "size-8 [:where(&)_svg]:size-4",
  lg: "size-10 [:where(&)_svg]:size-4.5",
  xl: "size-11 [:where(&)_svg]:size-5",
  auto: "",
};

/** Classes de taille d'un bouton (et de son skeleton) : seule source de l'échelle. */
export function buttonSizeClass(size: ButtonSize, iconOnly: boolean): string {
  if (size === "auto") return "";
  return iconOnly ? ICON_ONLY[size] : TEXT[size];
}

/** Arrondi d'un bouton. Sans valeur : `md` (6 px, Coolify), texte ou icône seule. */
export type ButtonRadius = "none" | "sm" | "md" | "lg" | "xl" | "full";

/** Bouton collé à ses voisins dans un groupe : seuls les coins extérieurs restent arrondis. */
export type ButtonAttached = "start" | "middle" | "end";

const RADIUS: Record<ButtonRadius, string> = {
  none: "rounded-none",
  sm: "rounded",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  full: "rounded-full",
};

// Coins d'un seul côté : `rounded-l-md` et pas `rounded-md rounded-r-none` (aucun conflit
// d'ordre CSS entre l'arrondi global et l'arrondi d'un côté, donc pas de `!`).
const SIDE: Record<ButtonRadius, string> = {
  none: "-none",
  sm: "",
  md: "-md",
  lg: "-lg",
  xl: "-xl",
  full: "-full",
};

/**
 * Classes d'arrondi d'un bouton (et de son skeleton). Sans `radius` : `rounded-md`
 * (plus `shrink-0` en iconOnly).
 * `attached` : bord intérieur sans arrondi. La bordure droite est retirée par `attachedBorderClass`.
 */
export function buttonShapeClass(
  iconOnly: boolean,
  radius?: ButtonRadius,
  attached?: ButtonAttached,
): string {
  const iconExtras = iconOnly ? " shrink-0" : "";
  const value = radius ?? "md";
  if (attached === "start") return `rounded-l${SIDE[value]}${iconExtras}`;
  if (attached === "middle") return `rounded-none${iconExtras}`;
  if (attached === "end") return `rounded-r${SIDE[value]}${iconExtras}`;
  return `${RADIUS[value]}${iconExtras}`;
}

/**
 * Bordure droite retirée d'un bouton collé (`start`, `middle`) : pas de double trait
 * entre deux boutons. À placer après les classes de la variante (sa `border` l'effacerait).
 */
export function attachedBorderClass(attached?: ButtonAttached): string | undefined {
  return attached === "start" || attached === "middle" ? "border-r-0" : undefined;
}
