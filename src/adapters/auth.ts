import type { AuthCookie, AuthState, SampleData, Session } from "../config/types.js";

type AuthFn = (session: Session | null, data: SampleData, context: { baseUrl: string }) => AuthState;

/** Valeur JSON dans `localStorage[key]` (ex. `{ user, token }`). */
export function localStorageAuth(key: string, value: (session: Session | null, data: SampleData) => unknown): AuthFn {
  return (session, data) => {
    const raw = value(session, data);
    return { localStorage: [{ name: key, value: typeof raw === "string" ? raw : JSON.stringify(raw) }] };
  };
}

/** Cookie de session, posé sur l'hôte de `baseUrl` et sur les domaines donnés. */
export function cookieAuth(options: {
  name: string;
  value: (session: Session | null, data: SampleData) => string;
  domains?: string[];
  expires?: (session: Session | null) => number;
  httpOnly?: boolean;
}): AuthFn {
  return (session, data, { baseUrl }) => {
    const domains = new Set([new URL(baseUrl).hostname, ...(options.domains ?? [])]);
    const cookies: AuthState["cookies"] = [...domains].map((domain) => ({
      name: options.name,
      value: options.value(session, data),
      domain,
      expires: options.expires?.(session) ?? -1,
      httpOnly: options.httpOnly ?? true,
      sameSite: "Lax" as AuthCookie["sameSite"],
    }));
    return { cookies };
  };
}

/** Plusieurs adaptateurs d'auth réunis (cookie + localStorage, par exemple). */
export function combineAuth(...parts: AuthFn[]): AuthFn {
  return (session, data, context) => {
    const states = parts.map((part) => part(session, data, context));
    return {
      cookies: states.flatMap((s) => s.cookies ?? []),
      localStorage: states.flatMap((s) => s.localStorage ?? []),
    };
  };
}
