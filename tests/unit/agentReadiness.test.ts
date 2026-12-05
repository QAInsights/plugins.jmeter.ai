import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  acceptsMarkdown,
  jsonErrorResponse,
  markdownNotFoundResponse,
  OAUTH_RESOURCE_URL,
  OPENAPI_URL,
} from '../../src/utils/apiError';
import { API_SCOPES, buildOpenApiSpec } from '../../src/utils/openapiSpec';
import { buildDevelopersMarkdown, buildHomepageMarkdown } from '../../src/utils/markdownContent';
import { GET as getOpenApi } from '../../src/pages/openapi.json';
import { GET as getBadge } from '../../src/pages/api/badge/[id].json';
import { GET as getFavorites, POST as postFavorites } from '../../src/pages/api/favorites';
import { GET as getReviews, POST as postReviews } from '../../src/pages/api/reviews';
import { GET as getV1Trending } from '../../src/pages/api/v1/trending.json';
import { GET as getOAuthAuthorize } from '../../src/pages/oauth/authorize';
import { GET as getOAuthToken, POST as postOAuthToken } from '../../src/pages/oauth/token';

describe('Agent-friendly 404 negotiation', () => {
  it('detects explicit Accept: text/markdown headers', () => {
    expect(acceptsMarkdown('text/markdown')).toBe(true);
    expect(acceptsMarkdown('text/markdown, text/html;q=0.8')).toBe(true);
    expect(acceptsMarkdown('text/markdown;q=0.9, application/json;q=0.5')).toBe(true);
  });

  it('rejects non-markdown or lower-priority markdown Accept headers', () => {
    expect(acceptsMarkdown(null)).toBe(false);
    expect(acceptsMarkdown('text/html, application/xhtml+xml')).toBe(false);
    expect(acceptsMarkdown('*/*')).toBe(false);
    expect(acceptsMarkdown('text/markdown;q=0')).toBe(false);
    expect(acceptsMarkdown('text/html, text/markdown;q=0.5')).toBe(false);
  });

  it('builds a 404 text/markdown response with explanation and discovery links', async () => {
    const res = markdownNotFoundResponse('/__ora-404-probe-test');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(res.headers.get('vary')).toBe('Accept');

    const body = await res.text();
    expect(body.length).toBeGreaterThanOrEqual(20);
    expect(body).toContain('# 404 Not Found');
    expect(body).toContain('/__ora-404-probe-test');
    expect(body).toContain('https://plugins.jmeter.ai/llms.txt');
    expect(body).toContain('https://plugins.jmeter.ai/openapi.json');
    expect(body).toContain('https://plugins.jmeter.ai/sitemap-index.xml');
  });

  it('returns an empty body for HEAD 404 markdown responses', async () => {
    const res = markdownNotFoundResponse('/missing', 'HEAD');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(await res.text()).toBe('');
  });
});

describe('Structured JSON error responses', () => {
  it('formats error code, message, status, hint, and docs URL', async () => {
    const res = jsonErrorResponse({
      code: 'BAD_REQUEST',
      message: 'Invalid query parameter.',
      status: 400,
      hint: 'Pass ?pluginId=jpgc-perfmon.',
    });
    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    const json = await res.json();
    expect(json).toEqual({
      error: {
        code: 'BAD_REQUEST',
        message: 'Invalid query parameter.',
        status: 400,
        hint: 'Pass ?pluginId=jpgc-perfmon.',
        docs: OPENAPI_URL,
      },
    });
  });

  it('returns structured 404 JSON for unknown badge plugin IDs while preserving Shields.io fields', async () => {
    const res = await getBadge({
      params: { id: 'definitely-not-a-plugin' },
      locals: {},
    } as any);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    const json = await res.json();
    expect(json.schemaVersion).toBe(1);
    expect(json.label).toBe('jmeter plugin');
    expect(json.error.code).toBe('PLUGIN_NOT_FOUND');
    expect(json.error.hint).toContain('/api/plugins.json');
    expect(json.error.docs).toBe(OPENAPI_URL);
  });

  it('returns structured 401 JSON with RFC 9728 WWW-Authenticate on /api/favorites', async () => {
    const getRes = await getFavorites({ locals: {} } as any);
    expect(getRes.status).toBe(401);
    expect(getRes.headers.get('www-authenticate')).toContain('scope="favorites:read"');
    expect(getRes.headers.get('www-authenticate')).toContain(OAUTH_RESOURCE_URL);
    const getJson = await getRes.json();
    expect(getJson.favorites).toEqual([]);
    expect(getJson.error.code).toBe('UNAUTHORIZED');
    expect(getJson.error.hint).toContain('favorites:read');

    const postRes = await postFavorites({
      request: new Request('https://plugins.jmeter.ai/api/favorites', { method: 'POST' }),
      locals: {},
    } as any);
    expect(postRes.status).toBe(401);
    expect(postRes.headers.get('www-authenticate')).toContain('scope="favorites:write"');
    const postJson = await postRes.json();
    expect(postJson.error.code).toBe('UNAUTHORIZED');
  });

  it('returns structured 400 and 401 JSON on /api/reviews', async () => {
    const getRes = await getReviews({
      request: new Request('https://plugins.jmeter.ai/api/reviews'),
      locals: {},
    } as any);
    expect(getRes.status).toBe(400);
    const getJson = await getRes.json();
    expect(getJson.error.code).toBe('MISSING_PARAMETER');
    expect(getJson.error.hint).toContain('pluginId');

    const postRes = await postReviews({
      request: new Request('https://plugins.jmeter.ai/api/reviews', { method: 'POST' }),
      locals: {},
    } as any);
    expect(postRes.status).toBe(401);
    expect(postRes.headers.get('www-authenticate')).toContain('scope="reviews:write"');
    const postJson = await postRes.json();
    expect(postJson.error.code).toBe('UNAUTHORIZED');
  });
});

describe('OpenAPI 3.1, RFC 9727 API catalog, and RFC 9728 scoped permissions', () => {
  it('publishes a valid OpenAPI 3.1.0 spec with all API paths and OAuth2 scopes', async () => {
    const res = await getOpenApi({} as any);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');

    const spec = await res.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/plugins.json',
        '/api/v1/trending.json',
        '/api/v1/badge/{id}.json',
        '/api/v1/favorites/',
        '/api/v1/reviews/',
      ]),
    );

    const scopes = spec.components.securitySchemes.oauth2.flows.authorizationCode.scopes;
    expect(Object.keys(scopes)).toEqual(Object.keys(API_SCOPES));
    expect(spec.components.schemas.ApiErrorResponse).toBeDefined();
    expect(spec.components.parameters.ApiVersionHeader.name).toBe('X-API-Version');
    expect(spec.components.headers.Deprecation).toBeDefined();
    expect(spec.components.headers.Sunset).toBeDefined();
    expect(spec['x-api-versioning'].currentVersion).toBe('v1');
    expect(spec['x-api-versioning'].minimumDeprecationNoticeDays).toBe(180);
    expect(spec.paths['/api/v1/favorites/'].get.security).toEqual([
      { oauth2: ['favorites:read'] },
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/v1/favorites/'].post.security).toEqual([
      { oauth2: ['favorites:write'] },
      { bearerAuth: [] },
    ]);
    expect(spec.paths['/api/v1/reviews/'].post.security).toEqual([
      { oauth2: ['reviews:write'] },
      { bearerAuth: [] },
    ]);
  });

  it('publishes valid RFC 9727 /.well-known/api-catalog linkset', () => {
    const raw = fs.readFileSync(path.resolve('public/.well-known/api-catalog'), 'utf8');
    const catalog = JSON.parse(raw);
    expect(Array.isArray(catalog.linkset)).toBe(true);
    expect(catalog.linkset[0].anchor).toBe('https://plugins.jmeter.ai/api/v1/');
    expect(catalog.linkset[0]['service-desc'][0].href).toBe(OPENAPI_URL);
    expect(catalog.linkset[0]['service-doc'][0].href).toBe('https://plugins.jmeter.ai/developers/');
  });

  it('publishes valid RFC 9728 /.well-known/oauth-protected-resource with matching scopes', () => {
    const raw = fs.readFileSync(
      path.resolve('public/.well-known/oauth-protected-resource'),
      'utf8',
    );
    const meta = JSON.parse(raw);
    expect(meta.resource).toBe('https://plugins.jmeter.ai/api');
    expect(meta.authorization_servers).toEqual(['https://plugins.jmeter.ai']);
    expect(meta.resource_documentation).toBe(OPENAPI_URL);
    expect(meta.scopes_supported).toEqual(Object.keys(API_SCOPES));
    expect(
      buildOpenApiSpec().components.securitySchemes.oauth2.flows.authorizationCode.scopes,
    ).toEqual(API_SCOPES);
  });

  it('publishes valid RFC 8414 /.well-known/oauth-authorization-server and jwks.json', () => {
    const raw = fs.readFileSync(
      path.resolve('public/.well-known/oauth-authorization-server'),
      'utf8',
    );
    const meta = JSON.parse(raw);
    expect(meta.issuer).toBe('https://plugins.jmeter.ai');
    expect(meta.authorization_endpoint).toBe('https://plugins.jmeter.ai/oauth/authorize/');
    expect(meta.token_endpoint).toBe('https://plugins.jmeter.ai/oauth/token/');
    expect(meta.jwks_uri).toBe('https://plugins.jmeter.ai/.well-known/jwks.json');
    expect(meta.code_challenge_methods_supported).toContain('S256');
    expect(meta.scopes_supported).toEqual(Object.keys(API_SCOPES));

    const jwks = JSON.parse(fs.readFileSync(path.resolve('public/.well-known/jwks.json'), 'utf8'));
    expect(Array.isArray(jwks.keys)).toBe(true);
  });

  it('handles /oauth/authorize and /oauth/token with RFC 6749 JSON responses', async () => {
    const missingRes = await getOAuthAuthorize({
      url: new URL('https://plugins.jmeter.ai/oauth/authorize'),
    } as any);
    expect(missingRes.status).toBe(400);
    expect((await missingRes.json()).error).toBe('invalid_request');

    const badScopeRes = await getOAuthAuthorize({
      url: new URL(
        'https://plugins.jmeter.ai/oauth/authorize?response_type=code&client_id=test&redirect_uri=https://example.com/cb&scope=bogus:scope',
      ),
    } as any);
    expect(badScopeRes.status).toBe(400);
    expect((await badScopeRes.json()).error).toBe('invalid_scope');

    const tokenGetRes = await getOAuthToken({} as any);
    expect(tokenGetRes.status).toBe(405);

    const tokenBadGrant = await postOAuthToken({
      request: new Request('https://plugins.jmeter.ai/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=password',
      }),
    } as any);
    expect(tokenBadGrant.status).toBe(400);
    expect(tokenBadGrant.headers.get('cache-control')).toBe('no-store');
    expect((await tokenBadGrant.json()).error).toBe('unsupported_grant_type');
  });

  it('serves /api/v1/trending.json and builds non-empty homepage & developer Markdown', async () => {
    const res = await getV1Trending({} as any);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.trending)).toBe(true);
    expect(data.trending.length).toBeGreaterThan(0);

    const homeMd = buildHomepageMarkdown();
    expect(homeMd).toContain('# PerfAtlas');
    expect(homeMd).toContain('/api/v1/plugins.json');
    expect(homeMd).toContain('/developers/');

    const devMd = buildDevelopersMarkdown();
    expect(devMd).toContain('# PerfAtlas Developer Portal');
    expect(devMd).toContain('X-API-Version');
    expect(devMd).toContain('Sunset');
  });

  it('includes When to Use agent instructions and discovery links in public/llms.txt', () => {
    const llms = fs.readFileSync(path.resolve('public/llms.txt'), 'utf8');
    expect(llms).toContain('## When to Use PerfAtlas (Agent Instructions)');
    expect(llms).toContain('When NOT to use PerfAtlas');
    expect(llms).toContain('https://plugins.jmeter.ai/developers/');
    expect(llms).toContain('https://plugins.jmeter.ai/api/v1/plugins.json');
    expect(llms).toContain('https://plugins.jmeter.ai/openapi.json');
    expect(llms).toContain('https://plugins.jmeter.ai/.well-known/api-catalog');
    expect(llms).toContain('https://plugins.jmeter.ai/.well-known/oauth-authorization-server');
    expect(llms).toContain('https://plugins.jmeter.ai/.well-known/oauth-protected-resource');
  });
});
