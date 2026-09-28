import { DEFAULT_SUBDOMAIN, SUBDOMAINS, type Subdomain } from "../router";

export function useSubdomain(): Subdomain {
  const subdomain = window.location.hostname.split('.')[0] as Subdomain;
  return SUBDOMAINS.includes(subdomain) ? subdomain : DEFAULT_SUBDOMAIN;
}
