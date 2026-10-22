import { DEFAULT_SUBDOMAIN, SUBDOMAINS, type Subdomain } from "../router";

export function useSubdomain(): Subdomain {
  const subdomain = window.location.hostname.split('.')[0] as Subdomain;
  return SUBDOMAINS.includes(subdomain) ? subdomain : DEFAULT_SUBDOMAIN;
}

/**
 * `path` on the other app of this deployment: `backoffice.localhost:5180` →
 * `portal.localhost:5180`, `backoffice.example.org` → `portal.example.org`.
 */
export function subdomainHref(target: Subdomain, path: string): string {
  const url = new URL(path, window.location.origin);
  const [first, ...rest] = url.hostname.split(".");
  url.hostname = [
    target,
    ...(SUBDOMAINS.includes(first as Subdomain) ? rest : [first, ...rest]),
  ].join(".");
  return url.toString();
}
