import type { SampleData } from "../../config/types.js";

export type MockContext = {
  /** Données locales de la config (`data`) : l'e-mail du compte connecté, par exemple. */
  data: SampleData;
};

/**
 * Corps JSON d'une réponse simulée. Données fixes : la vraie requête ne part pas. Fonction :
 * la requête part, la fonction reçoit le vrai corps et rend le corps modifié. Lecture seulement.
 */
export type MockReply =
  | object
  | string
  | number
  | boolean
  | null
  // Forme libre : la réponse vient de l'app, son type n'est pas connu ici.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  | ((real: any, context: MockContext) => unknown);

/**
 * Réponses simulées. Clé : nom d'opération GraphQL (`GetSite`), ou méthode et chemin pour REST
 * (`GET /api/sites`). Corps GraphQL : `{ data: … }` ou `{ errors: […] }`.
 */
export type Mocks = Record<string, MockReply>;
