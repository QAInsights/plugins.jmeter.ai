const CROSS_ORIGIN_PREFIXES = ['/api/', '/og/', '/.well-known/'];
const CROSS_ORIGIN_EXACT = new Set(['/llms.txt', '/llms-full.txt', '/openapi.json']);

/**
 * Attach baseline security headers to Worker/SSR responses (Cloudflare `_headers`
 * only applies to static assets).
 */
export function attachSecurityHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);

  if (!headers.has('X-Content-Type-Options')) {
    headers.set('X-Content-Type-Options', 'nosniff');
  }
  if (!headers.has('X-Frame-Options')) {
    headers.set('X-Frame-Options', 'DENY');
  }
  if (!headers.has('Content-Security-Policy')) {
    headers.set('Content-Security-Policy', "frame-ancestors 'none'");
  }
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!headers.has('Permissions-Policy')) {
    headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=()');
  }
  if (!headers.has('Strict-Transport-Security')) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  if (!headers.has('Cross-Origin-Opener-Policy')) {
    headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  }
  if (!headers.has('Cross-Origin-Resource-Policy')) {
    const isCrossOrigin =
      CROSS_ORIGIN_EXACT.has(pathname) ||
      CROSS_ORIGIN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
    headers.set('Cross-Origin-Resource-Policy', isCrossOrigin ? 'cross-origin' : 'same-origin');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
