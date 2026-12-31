import { describe, it, expect } from 'vitest';
import { attachSecurityHeaders } from '../../src/utils/securityHeaders';

describe('attachSecurityHeaders', () => {
  it('adds clickjacking and baseline security headers on SSR HTML routes', () => {
    const res = attachSecurityHeaders(new Response('<html></html>', { status: 200 }), '/');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'none'");
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('Permissions-Policy')).toBe('camera=(), geolocation=(), microphone=()');
    expect(res.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
  });

  it('sets cross-origin CORP on public API and machine-readable routes', () => {
    const apiRes = attachSecurityHeaders(new Response('{}'), '/api/v1/plugins.json');
    expect(apiRes.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');

    const openapiRes = attachSecurityHeaders(new Response('{}'), '/openapi.json');
    expect(openapiRes.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
  });
});
