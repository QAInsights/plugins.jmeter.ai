import type { APIRoute } from 'astro';
import { SITE_URL } from '../../utils/apiError';
import { API_SCOPES } from '../../utils/openapiSpec';

export const prerender = false;

const VALID_SCOPES = new Set(Object.keys(API_SCOPES));

function oauthError(error: string, errorDescription: string, status = 400): Response {
  return new Response(
    JSON.stringify({
      error,
      error_description: errorDescription,
      error_uri: `${SITE_URL}/developers/#authentication`,
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
      },
    },
  );
}

export const GET: APIRoute = ({ url }) => {
  const responseType = url.searchParams.get('response_type');
  const clientId = url.searchParams.get('client_id');
  const redirectUri = url.searchParams.get('redirect_uri');
  const scopeParam = url.searchParams.get('scope');
  const codeChallengeMethod = url.searchParams.get('code_challenge_method');

  if (!responseType) {
    return oauthError(
      'invalid_request',
      'Missing required query parameter "response_type". Supported value: "code".',
    );
  }
  if (responseType !== 'code') {
    return oauthError(
      'unsupported_response_type',
      `Unsupported response_type "${responseType}". Only "code" (Authorization Code with PKCE) is supported.`,
    );
  }
  if (!clientId || !redirectUri) {
    return oauthError(
      'invalid_request',
      'Both "client_id" and "redirect_uri" query parameters are required.',
    );
  }
  if (codeChallengeMethod && codeChallengeMethod !== 'S256') {
    return oauthError('invalid_request', 'Only PKCE code_challenge_method "S256" is supported.');
  }
  if (scopeParam) {
    const requested = scopeParam.split(/\s+/).filter(Boolean);
    const unknown = requested.filter((s) => !VALID_SCOPES.has(s));
    if (unknown.length > 0) {
      return oauthError(
        'invalid_scope',
        `Unknown scope(s): ${unknown.join(', ')}. Supported scopes: ${Array.from(VALID_SCOPES).join(', ')}.`,
      );
    }
  }

  return oauthError(
    'unauthorized_client',
    `Client "${clientId}" is not registered. Public catalog endpoints require no OAuth token; see ${SITE_URL}/developers/ to request an OAuth client or use a Clerk session Bearer token.`,
    401,
  );
};
