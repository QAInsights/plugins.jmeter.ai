import { describe, it, expect, vi } from 'vitest';
import { negotiateStaticMarkdown, resolveStaticMarkdownPath } from '../../src/worker';

vi.mock('@astrojs/cloudflare/handler', () => ({
  handle: vi.fn(),
}));

describe('worker static Markdown content negotiation', () => {
  it('resolves plugin and blog canonical routes to .md paths', () => {
    expect(resolveStaticMarkdownPath('/plugin/jpgc-perfmon/')).toBe('/plugin/jpgc-perfmon.md');
    expect(resolveStaticMarkdownPath('/blog/jmeter-vs-k6/')).toBe('/blog/jmeter-vs-k6.md');
    expect(resolveStaticMarkdownPath('/blog/tags/')).toBeNull();
    expect(resolveStaticMarkdownPath('/blog/2/')).toBeNull();
    expect(resolveStaticMarkdownPath('/compare/')).toBeNull();
  });

  it('serves the static .md asset with Vary: Accept when Accept: text/markdown is sent', async () => {
    const assetFetch = vi.fn(
      async () =>
        new Response('# PerfMon\n\nPlugin docs', {
          status: 200,
          headers: { 'Content-Type': 'text/plain' },
        }),
    );
    const fallback = vi.fn(async () => new Response('<html></html>', { status: 200 }));

    const req = new Request('https://plugins.jmeter.ai/plugin/jpgc-perfmon/', {
      headers: { Accept: 'text/markdown' },
    });
    const res = await negotiateStaticMarkdown(req, { ASSETS: { fetch: assetFetch } }, fallback);

    expect(assetFetch).toHaveBeenCalledTimes(1);
    expect(fallback).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(res.headers.get('vary')).toContain('Accept');
    expect(await res.text()).toContain('# PerfMon');
  });

  it('falls back to HTML and appends Vary: Accept for browser requests', async () => {
    const assetFetch = vi.fn();
    const fallback = vi.fn(
      async () =>
        new Response('<html><body>Plugin</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    );

    const req = new Request('https://plugins.jmeter.ai/plugin/jpgc-perfmon/', {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    const res = await negotiateStaticMarkdown(req, { ASSETS: { fetch: assetFetch } }, fallback);

    expect(assetFetch).not.toHaveBeenCalled();
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(res.headers.get('vary')).toContain('Accept');
  });
});
