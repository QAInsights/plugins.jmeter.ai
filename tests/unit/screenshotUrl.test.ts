import { describe, it, expect, vi } from 'vitest';
import { normalizeScreenshotUrl, resolveLiveScreenshotUrl } from '../../src/utils/screenshotUrl';

describe('normalizeScreenshotUrl', () => {
  it('returns empty string for null, undefined, or blank input', () => {
    expect(normalizeScreenshotUrl(null)).toBe('');
    expect(normalizeScreenshotUrl(undefined)).toBe('');
    expect(normalizeScreenshotUrl('   ')).toBe('');
  });

  it('resolves relative jmeter-plugins.org paths', () => {
    expect(normalizeScreenshotUrl('/img/wiki/UDPRequest.png')).toBe(
      'https://jmeter-plugins.org/img/wiki/UDPRequest.png',
    );
    expect(normalizeScreenshotUrl('img/wiki/UDPRequest.png')).toBe(
      'https://jmeter-plugins.org/img/wiki/UDPRequest.png',
    );
  });

  it('upgrades http://jmeter.apache.org to https://', () => {
    expect(normalizeScreenshotUrl('http://jmeter.apache.org/images/screenshots/http.png')).toBe(
      'https://jmeter.apache.org/images/screenshots/http.png',
    );
  });

  it('rewrites github.com raw and blob URLs to raw.githubusercontent.com', () => {
    expect(
      normalizeScreenshotUrl(
        'https://github.com/xmeter-net/mqtt-jmeter/raw/master/screenshots/mqtt.png',
      ),
    ).toBe('https://raw.githubusercontent.com/xmeter-net/mqtt-jmeter/master/screenshots/mqtt.png');

    expect(
      normalizeScreenshotUrl(
        'https://github.com/undera/jmeter-extract-success/blob/main/screenshot.png?raw=true',
      ),
    ).toBe('https://raw.githubusercontent.com/undera/jmeter-extract-success/main/screenshot.png');
  });

  it('rewrites legacy GitLab wiki upload URLs', () => {
    expect(
      normalizeScreenshotUrl(
        'https://gitlab.com/testload/jmeter-listener/wikis/uploads/abc/img.png',
      ),
    ).toBe('https://gitlab.com/testload/jmeter-listener/-/wikis/uploads/abc/img.png');
  });

  it('drops camo.githubusercontent.com hotlink-blocked URLs', () => {
    expect(normalizeScreenshotUrl('https://camo.githubusercontent.com/03f25b0b/68747470.png')).toBe(
      '',
    );
  });
});

describe('resolveLiveScreenshotUrl', () => {
  it('returns final resolved URL on 200 image response', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      url: 'https://raw.githubusercontent.com/neworg/repo/master/img.png',
      headers: new Headers({ 'content-type': 'image/png' }),
    });

    const result = await resolveLiveScreenshotUrl(
      'https://github.com/oldorg/repo/raw/master/img.png',
      mockFetch as unknown as typeof fetch,
    );
    expect(result).toBe('https://raw.githubusercontent.com/neworg/repo/master/img.png');
  });

  it('returns empty string for 404 or HTML responses', async () => {
    const mock404 = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      url: 'https://example.com/missing.png',
      headers: new Headers(),
    });
    expect(
      await resolveLiveScreenshotUrl(
        'https://example.com/missing.png',
        mock404 as unknown as typeof fetch,
      ),
    ).toBe('');

    const mockHtml = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      url: 'https://example.com/page.png',
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
    });
    expect(
      await resolveLiveScreenshotUrl(
        'https://example.com/page.png',
        mockHtml as unknown as typeof fetch,
      ),
    ).toBe('');
  });
});
