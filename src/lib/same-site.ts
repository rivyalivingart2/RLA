/**
 * True when the request was sent by a page of this site. Next.js checks this
 * for server actions but not for a route handler. Every browser names the
 * page's site in `Origin` when it sends something; a request without it, or
 * from elsewhere, is refused.
 */
export function fromThisSite(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;
  const origin = request.headers.get("origin");
  // Behind a host's own front server the address the visitor used is in X-Forwarded-Host.
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0].trim().toLowerCase();
  return Boolean(host) && URL.canParse(origin ?? "") && new URL(origin!).host === host;
}
