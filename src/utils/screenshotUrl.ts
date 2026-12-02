/**
 * Normalize and validate external JMeter plugin screenshot URLs so pages never
 * render broken (4xx/5xx) or redirecting (3xx) images.
 */

const GITHUB_RAW_OR_BLOB_RE = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:raw|blob)\/(.+)$/i;

const GITLAB_LEGACY_WIKI_UPLOAD_RE =
  /^https?:\/\/gitlab\.com\/([^/]+)\/([^/]+)\/wikis\/uploads\/(.+)$/i;

/**
 * Pure synchronous URL normalization for common plugin registry patterns that
 * otherwise trigger HTTP 301/302 redirects or 403 hotlink blocks.
 */
export function normalizeScreenshotUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';

  let url = trimmed;
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://jmeter-plugins.org' + (url.startsWith('/') ? '' : '/') + url;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }

  // GitHub camo proxy URLs return 403 to external hotlinkers and crawlers.
  if (parsed.hostname.toLowerCase() === 'camo.githubusercontent.com') {
    return '';
  }

  // Upgrade http://jmeter.apache.org (301 -> https://)
  if (parsed.protocol === 'http:' && parsed.hostname.toLowerCase() === 'jmeter.apache.org') {
    parsed.protocol = 'https:';
    url = parsed.toString();
  }

  // Rewrite github.com/<owner>/<repo>/(raw|blob)/<ref>/<path> -> raw.githubusercontent.com
  const ghMatch = GITHUB_RAW_OR_BLOB_RE.exec(url.split('?')[0]);
  if (ghMatch) {
    const [, owner, repo, rest] = ghMatch;
    return `https://raw.githubusercontent.com/${owner}/${repo}/${rest}`;
  }

  // Rewrite legacy GitLab wiki upload URLs (301 -> /-/wikis/uploads/...)
  const glMatch = GITLAB_LEGACY_WIKI_UPLOAD_RE.exec(url);
  if (glMatch) {
    const [, owner, repo, rest] = glMatch;
    return `https://gitlab.com/${owner}/${repo}/-/wikis/uploads/${rest}`;
  }

  return url;
}

/**
 * Normalize and probe a screenshot URL over HTTP, resolving any remaining
 * redirects (e.g. renamed GitHub repos) to their final 200 URL and returning
 * an empty string if the image is broken or serves HTML instead of an image.
 */
export async function resolveLiveScreenshotUrl(
  rawUrl?: string | null,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<string> {
  const normalized = normalizeScreenshotUrl(rawUrl);
  if (!normalized) return '';

  try {
    let res = await fetchImpl(normalized, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 403 || res.status === 405) {
      res = await fetchImpl(normalized, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
    }

    if (!res.ok) return '';

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) return '';

    return res.url || normalized;
  } catch {
    return '';
  }
}
