export const SITE_URL = 'https://plugins.jmeter.ai';
export const OPENAPI_URL = `${SITE_URL}/openapi.json`;
export const LLMS_TXT_URL = `${SITE_URL}/llms.txt`;
export const SITEMAP_URL = `${SITE_URL}/sitemap-index.xml`;
export const API_CATALOG_URL = `${SITE_URL}/.well-known/api-catalog`;
export const OAUTH_RESOURCE_URL = `${SITE_URL}/.well-known/oauth-protected-resource`;

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    status: number;
    hint: string;
    docs: string;
  };
  [key: string]: unknown;
}

export interface ApiErrorOptions {
  code: string;
  message: string;
  status: number;
  hint: string;
  docs?: string;
  headers?: Record<string, string>;
  extra?: Record<string, unknown>;
}

/**
 * Build a machine-readable JSON error response with error code, message, and resolution hint.
 */
export function jsonErrorResponse(options: ApiErrorOptions): Response {
  const payload: ApiErrorPayload = {
    ...(options.extra ?? {}),
    error: {
      code: options.code,
      message: options.message,
      status: options.status,
      hint: options.hint,
      docs: options.docs ?? OPENAPI_URL,
    },
  };

  return new Response(JSON.stringify(payload), {
    status: options.status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(options.headers ?? {}),
    },
  });
}

/**
 * Parse an HTTP Accept header and return true if the client explicitly requests
 * `text/markdown` with a non-zero quality weight (q > 0).
 */
export function acceptsMarkdown(acceptHeader: string | null): boolean {
  if (!acceptHeader) return false;

  const ranges = acceptHeader.split(',').map((part) => {
    const [rawType, ...params] = part.trim().split(';');
    const type = rawType.trim().toLowerCase();
    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split('=');
      if (key?.trim().toLowerCase() === 'q' && value !== undefined) {
        const parsed = Number.parseFloat(value.trim());
        if (!Number.isNaN(parsed)) q = parsed;
      }
    }
    return { type, q };
  });

  const md = ranges.find((r) => r.type === 'text/markdown');
  if (!md || md.q <= 0) return false;

  const html = ranges.find((r) => r.type === 'text/html');
  if (html && html.q > md.q) return false;

  return true;
}

/**
 * Build an agent-friendly Markdown 404 response with explanation and discovery links.
 */
export function markdownNotFoundResponse(pathname: string, method = 'GET'): Response {
  const safePath = pathname.replace(/[\r\n]/g, '');
  const body = [
    '# 404 Not Found',
    '',
    `The requested resource \`${safePath}\` does not exist on PerfAtlas (${SITE_URL}).`,
    '',
    '## Helpful Links for Agents & Developers',
    '',
    `- [LLM Site Index (llms.txt)](${LLMS_TXT_URL}): Overview of all JMeter plugins, endpoints, and guides.`,
    `- [OpenAPI Specification](${OPENAPI_URL}): Machine-readable API schema and OAuth scopes.`,
    `- [API Catalog](${API_CATALOG_URL}): RFC 9727 API discovery linkset.`,
    `- [XML Sitemap](${SITEMAP_URL}): Complete list of canonical HTML pages.`,
    `- [PerfAtlas Directory](${SITE_URL}/): Browse and search all Apache JMeter plugins.`,
    '',
  ].join('\n');

  return new Response(method === 'HEAD' ? null : body, {
    status: 404,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Vary: 'Accept',
      'Cache-Control': 'no-store',
    },
  });
}
