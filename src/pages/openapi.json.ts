import type { APIRoute } from 'astro';
import { buildOpenApiSpec } from '../utils/openapiSpec';

export const prerender = true;

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(buildOpenApiSpec(), null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
