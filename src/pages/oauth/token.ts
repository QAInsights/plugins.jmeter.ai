import type { APIRoute } from 'astro';
import { SITE_URL } from '../../utils/apiError';

export const prerender = false;

const SUPPORTED_GRANTS = new Set(['authorization_code', 'client_credentials']);

function oauthTokenError(error: string, errorDescription: string, status = 400): Response {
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

export const POST: APIRoute = async ({ request }) => {
  const contentType = request.headers.get('content-type') || '';
  let grantType = '';
  let clientId = '';

  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const params = new URLSearchParams(await request.text());
      grantType = params.get('grant_type') || '';
      clientId = params.get('client_id') || '';
    } else if (contentType.includes('application/json')) {
      const body = (await request.json()) as Record<string, unknown>;
      grantType = typeof body.grant_type === 'string' ? body.grant_type : '';
      clientId = typeof body.client_id === 'string' ? body.client_id : '';
    } else {
      return oauthTokenError(
        'invalid_request',
        'Content-Type must be application/x-www-form-urlencoded or application/json.',
      );
    }
  } catch {
    return oauthTokenError('invalid_request', 'Malformed token request body.');
  }

  if (!grantType) {
    return oauthTokenError(
      'invalid_request',
      'Missing required "grant_type" parameter. Supported values: "authorization_code", "client_credentials".',
    );
  }
  if (!SUPPORTED_GRANTS.has(grantType)) {
    return oauthTokenError(
      'unsupported_grant_type',
      `Unsupported grant_type "${grantType}". Supported values: "authorization_code", "client_credentials".`,
    );
  }

  return oauthTokenError(
    'invalid_client',
    `Client authentication failed${clientId ? ` for "${clientId}"` : ''}. Public catalog endpoints require no token; register an OAuth client or use a Clerk session Bearer token as documented at ${SITE_URL}/developers/.`,
    401,
  );
};

export const GET: APIRoute = () =>
  oauthTokenError('invalid_request', 'Use HTTP POST to request tokens from /oauth/token.', 405);
