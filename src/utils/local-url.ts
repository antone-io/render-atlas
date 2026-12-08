const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1"];

/** Hôte local : liste par défaut, tout `*.localhost`, ou liste fournie. */
export function isLocalHost(hostname: string, allowed?: string[]): boolean {
  if (allowed?.length) return allowed.includes(hostname);
  return LOCAL_HOSTS.includes(hostname) || hostname.endsWith(".localhost");
}

/** Refuse une adresse distante : les captures ouvrent une session admin. */
export function assertLocalUrl(url: string, allowed?: string[], label = "baseUrl"): void {
  const { hostname } = new URL(url);
  if (!isLocalHost(hostname, allowed)) {
    throw new Error(`${label} must be local (localhost, *.localhost or allowedHosts), got ${hostname}`);
  }
}
