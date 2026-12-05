import { clerkMiddleware } from '@clerk/astro/server';
import { defineMiddleware, sequence } from 'astro:middleware';
import {
  acceptsMarkdown,
  jsonErrorResponse,
  markdownNotFoundResponse,
  OPENAPI_URL,
} from './utils/apiError';

const trailingSlashRedirect = defineMiddleware(async (context, next) => {
  const { request, url } = context;
  const { pathname, search } = url;
  const isApiPath = pathname.startsWith('/api/');

  if (request.method === 'GET' || request.method === 'HEAD') {
    const hasFileExtension = /\/[^/]+\.[^/]+$/.test(pathname);
    const isInternalOrApi =
      isApiPath ||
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
  }

  let response: Response;
  try {
    response = await next();
  } catch (err: unknown) {
    if (isApiPath) {
      const msg = err instanceof Error ? err.message : 'An unexpected server error occurred.';
      return jsonErrorResponse({
        code: 'INTERNAL_ERROR',
        message: msg,
        status: 500,
        hint: `Retry the request later or inspect ${OPENAPI_URL}.`,
      });
    }
    throw err;
  }

  // Guarantee structured JSON error responses for all /api/* endpoints.
  if (isApiPath && response.status >= 400) {
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (response.status === 405) {
        return jsonErrorResponse({
          code: 'METHOD_NOT_ALLOWED',
          message: `HTTP method ${request.method} is not allowed for ${pathname}.`,
          status: 405,
          hint: `Check the allowed HTTP methods for ${pathname} in the OpenAPI specification at ${OPENAPI_URL}.`,
        });
      }
      if (response.status === 404) {
        return jsonErrorResponse({
          code: 'NOT_FOUND',
          message: `API endpoint ${pathname} was not found.`,
          status: 404,
          hint: `Inspect available endpoints in the OpenAPI specification at ${OPENAPI_URL}.`,
        });
      }
      return jsonErrorResponse({
        code: 'API_ERROR',
        message: `Request to ${pathname} failed with status ${response.status}.`,
        status: response.status,
        hint: `Review request parameters and authentication requirements in ${OPENAPI_URL}.`,
      });
    }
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

    if (!isApiPath && acceptsMarkdown(request.headers.get('accept'))) {
      return markdownNotFoundResponse(pathname, request.method);
    }
  }

  return response;
});

export const onRequest = sequence(trailingSlashRedirect, clerkMiddleware());
