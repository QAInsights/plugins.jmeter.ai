import { clerkMiddleware } from '@clerk/astro/server';
import { defineMiddleware, sequence } from 'astro:middleware';
import {
  acceptsMarkdown,
  jsonErrorResponse,
  markdownNotFoundResponse,
  OPENAPI_URL,
  SITE_URL,
} from './utils/apiError';
import { buildDevelopersMarkdown, buildHomepageMarkdown } from './utils/markdownContent';
import { attachSecurityHeaders } from './utils/securityHeaders';

const API_VERSION = '1';

function appendVaryAccept(response: Response): Response {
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

function attachApiVersionHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);
  headers.set('X-API-Version', API_VERSION);
  if (pathname.startsWith('/api/') && !pathname.startsWith('/api/v1/')) {
    const v1Path = pathname.replace(/^\/api\//, '/api/v1/');
    headers.append('Link', `<${SITE_URL}${v1Path}>; rel="successor-version"`);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const trailingSlashRedirect = defineMiddleware(async (context, next) => {
  const { request, url } = context;
  const { pathname, search } = url;
  const isApiPath = pathname.startsWith('/api/');
  const isOAuthPath = pathname.startsWith('/oauth/');
  const isMarkdownNegotiable =
    pathname === '/' || pathname === '/index.html' || pathname === '/developers/';

  if (request.method === 'GET' || request.method === 'HEAD') {
    const hasFileExtension = /\/[^/]+\.[^/]+$/.test(pathname);
    const isInternalOrApi =
      isApiPath ||
      isOAuthPath ||
      pathname.startsWith('/_') ||
      pathname.startsWith('/.well-known/') ||
      pathname.startsWith('/pagefind/');

    // Redirect `/blog/1` and `/blog/1/` directly to `/blog/` in a single 301
    // (avoids a 2-hop `/blog/1` -> `/blog/1/` -> `/blog/` redirect chain).
    if (pathname === '/blog/1' || pathname === '/blog/1/') {
      return context.redirect('/blog/', 301);
    }

    // Redirect legacy whitespace-padded blog pagination URLs (e.g., `/blog/%202/`)
    const spacedBlogPage = /^\/blog\/(?:%20|\s)+(\d+)\/?$/i.exec(pathname);
    if (spacedBlogPage) {
      const pageNum = spacedBlogPage[1];
      return context.redirect(pageNum === '1' ? '/blog/' : `/blog/${pageNum}/`, 301);
    }

    if (pathname !== '/' && !pathname.endsWith('/') && !hasFileExtension && !isInternalOrApi) {
      return context.redirect(`${pathname}/${search}`, 301);
    }

    // Markdown content negotiation (acceptmarkdown.com) for homepage, developer portal,
    // plugin detail pages, and blog articles.
    if (acceptsMarkdown(request.headers.get('accept'))) {
      if (isMarkdownNegotiable) {
        const body =
          pathname === '/developers/' ? buildDevelopersMarkdown() : buildHomepageMarkdown();
        return new Response(request.method === 'HEAD' ? null : body, {
          status: 200,
          headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            Vary: 'Accept',
            'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
          },
        });
      }

      const mdRouteMatch = /^\/(plugin|blog)\/([^/]+)\/$/.exec(pathname);
      if (mdRouteMatch && mdRouteMatch[2] !== 'tags' && !/^\d+$/.test(mdRouteMatch[2])) {
        const mdPath = `/${mdRouteMatch[1]}/${mdRouteMatch[2]}.md`;
        const rewritten = await context.rewrite(mdPath);
        if (rewritten.ok) {
          return appendVaryAccept(rewritten);
        }
      }
    }
  }

  let response: Response;
  try {
    response = await next();
  } catch (err: unknown) {
    if (isApiPath) {
      const msg = err instanceof Error ? err.message : 'An unexpected server error occurred.';
      return attachApiVersionHeaders(
        jsonErrorResponse({
          code: 'INTERNAL_ERROR',
          message: msg,
          status: 500,
          hint: `Retry the request later or inspect ${OPENAPI_URL}.`,
        }),
        pathname,
      );
    }
    throw err;
  }

  // Guarantee structured JSON error responses for all /api/* endpoints.
  if (isApiPath && response.status >= 400) {
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (response.status === 405) {
        return attachApiVersionHeaders(
          jsonErrorResponse({
            code: 'METHOD_NOT_ALLOWED',
            message: `HTTP method ${request.method} is not allowed for ${pathname}.`,
            status: 405,
            hint: `Check the allowed HTTP methods for ${pathname} in the OpenAPI specification at ${OPENAPI_URL}.`,
          }),
          pathname,
        );
      }
      if (response.status === 404) {
        return attachApiVersionHeaders(
          jsonErrorResponse({
            code: 'NOT_FOUND',
            message: `API endpoint ${pathname} was not found.`,
            status: 404,
            hint: `Inspect available endpoints in the OpenAPI specification at ${OPENAPI_URL}.`,
          }),
          pathname,
        );
      }
      return attachApiVersionHeaders(
        jsonErrorResponse({
          code: 'API_ERROR',
          message: `Request to ${pathname} failed with status ${response.status}.`,
          status: response.status,
          hint: `Review request parameters and authentication requirements in ${OPENAPI_URL}.`,
        }),
        pathname,
      );
    }
  }

  if (isApiPath) {
    return attachApiVersionHeaders(response, pathname);
  }

  // Fallback for retired or ad-hoc `/compare/<a>-vs-<b>/` URLs: 301 to the interactive
  // comparison tool instead of returning 404.
  if (response.status === 404) {
    if (request.method === 'GET' || request.method === 'HEAD') {
      const compareMatch = /^\/compare\/([a-z0-9._-]+)-vs-([a-z0-9._-]+)\/$/i.exec(pathname);
      if (compareMatch) {
        const ids = encodeURIComponent(`${compareMatch[1]},${compareMatch[2]}`);
        return context.redirect(`/compare/?ids=${ids}`, 301);
      }
    }

    if (acceptsMarkdown(request.headers.get('accept'))) {
      return markdownNotFoundResponse(pathname, request.method);
    }
  }

  if (isMarkdownNegotiable) {
    return attachSecurityHeaders(appendVaryAccept(response), pathname);
  }

  return attachSecurityHeaders(response, pathname);
});

export const onRequest = sequence(trailingSlashRedirect, clerkMiddleware());
