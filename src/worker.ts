import { handle } from '@astrojs/cloudflare/handler';
import { acceptsMarkdown } from './utils/apiError';

interface AssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS?: AssetsFetcher;
  [key: string]: unknown;
}

const STATIC_MD_ROUTE = /^\/(plugin|blog)\/([^/]+)\/$/;

function withVaryAccept(response: Response): Response {
  const headers = new Headers(response.headers);
  const existing = headers.get('vary');
  if (!existing) {
    headers.set('Vary', 'Accept');
  } else if (
    !existing
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .includes('accept')
  ) {
    headers.set('Vary', `${existing}, Accept`);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function resolveStaticMarkdownPath(pathname: string): string | null {
  const match = STATIC_MD_ROUTE.exec(pathname);
  if (!match) return null;
  const [, section, slug] = match;
  if (section === 'blog' && (slug === 'tags' || /^\d+$/.test(slug))) {
    return null;
  }
  return `/${section}/${slug}.md`;
}

export async function negotiateStaticMarkdown(
  request: Request,
  env: WorkerEnv,
  fallback: () => Promise<Response>,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return fallback();
  }

  const url = new URL(request.url);
  const mdPath = resolveStaticMarkdownPath(url.pathname);
  if (!mdPath) {
    return fallback();
  }

  if (acceptsMarkdown(request.headers.get('accept')) && env.ASSETS) {
    const mdUrl = new URL(mdPath, url.origin);
    const assetRes = await env.ASSETS.fetch(
      new Request(mdUrl.toString(), { method: request.method }),
    );
    if (assetRes.ok) {
      const headers = new Headers(assetRes.headers);
      headers.set('Content-Type', 'text/markdown; charset=utf-8');
      return withVaryAccept(
        new Response(request.method === 'HEAD' ? null : assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        }),
      );
    }
  }

  const response = await fallback();
  return withVaryAccept(response);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    return negotiateStaticMarkdown(request, env, () => handle(request, env, ctx));
  },
};
