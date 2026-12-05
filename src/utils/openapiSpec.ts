import {
  API_CATALOG_URL,
  LLMS_TXT_URL,
  OAUTH_RESOURCE_URL,
  OPENAPI_URL,
  SITE_URL,
} from './apiError';

export const API_SCOPES = {
  'catalog:read':
    'Read public Apache JMeter plugin catalog, trending metrics, badges, and reviews.',
  'favorites:read': "Read the authenticated user's saved favorite plugin IDs.",
  'favorites:write': "Add or remove plugins in the authenticated user's favorites list.",
  'reviews:write': 'Create or update community plugin reviews as the authenticated user.',
} as const;

export type ApiScope = keyof typeof API_SCOPES;

function errorRef(description: string) {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ApiErrorResponse' },
      },
    },
  };
}

export function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'PerfAtlas — Apache JMeter Plugins Directory API',
      version: '1.0.0',
      summary:
        'Versioned (v1) machine-readable API for discovering, tracking, and interacting with Apache JMeter plugins.',
      description: [
        'Public read-only endpoints provide the full Apache JMeter plugin catalog, weekly trending rankings, Shields.io download badges, and community reviews.',
        'Authenticated user endpoints (favorites and review submission) use least-privilege OAuth 2.0 scopes declared in `components.securitySchemes.oauth2`, RFC 8414 authorization server metadata at `/.well-known/oauth-authorization-server`, and RFC 9728 protected resource metadata at `/.well-known/oauth-protected-resource`.',
        'Versioning & Deprecation Policy: All stable endpoints are versioned in the URL path under `/api/v1/` and return `X-API-Version: 1`. Unversioned `/api/*` paths remain backwards-compatible v1 aliases returning `Link: rel="successor-version"`. Breaking changes will only ship under a new major path prefix (`/api/v2/`) with at least 180 days of deprecation notice signaled via RFC 9745 `Deprecation` and RFC 8594 `Sunset` HTTP response headers.',
        `All API error responses return structured JSON matching the \`ApiErrorResponse\` schema with machine-readable error codes, messages, and resolution hints. Full developer documentation and live sandbox: ${SITE_URL}/developers/.`,
      ].join(' '),
      contact: {
        name: 'PerfAtlas by QAInsights',
        url: SITE_URL,
      },
      license: {
        name: 'MIT',
        url: 'https://github.com/QAInsights/plugins.jmeter.ai',
      },
    },
    servers: [
      {
        url: SITE_URL,
        description: 'Production PerfAtlas API',
      },
    ],
    externalDocs: {
      description: 'PerfAtlas Developer Portal, Quickstart & Live Sandbox',
      url: `${SITE_URL}/developers/`,
    },
    tags: [
      {
        name: 'Catalog',
        description: 'Public read-only JMeter plugin directory and trend endpoints.',
      },
      { name: 'Badges', description: 'Dynamic Shields.io-compatible download badges.' },
      { name: 'Favorites', description: 'Authenticated user favorite plugin management.' },
      { name: 'Reviews', description: 'Community ratings and reviews for JMeter plugins.' },
    ],
    paths: {
      '/api/v1/plugins.json': {
        get: {
          operationId: 'listPlugins',
          tags: ['Catalog'],
          summary: 'List all Apache JMeter plugins',
          description:
            'Returns the complete indexed catalog of Apache JMeter plugins with download stats, GitHub health, and compatibility metadata.',
          security: [],
          parameters: [{ $ref: '#/components/parameters/ApiVersionHeader' }],
          responses: {
            '200': {
              description: 'Array of all indexed JMeter plugins.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/Plugin' },
                  },
                },
              },
            },
            '500': errorRef('Unexpected server error.'),
          },
        },
      },
      '/api/v1/trending.json': {
        get: {
          operationId: 'listTrendingPlugins',
          tags: ['Catalog'],
          summary: 'List top 25 trending JMeter plugins',
          description:
            'Returns the top 25 plugins ranked by weekly download delta along with canonical HTML and Markdown URLs.',
          security: [],
          parameters: [{ $ref: '#/components/parameters/ApiVersionHeader' }],
          responses: {
            '200': {
              description: 'Trending plugins payload.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/TrendingResponse' },
                },
              },
            },
            '500': errorRef('Unexpected server error.'),
          },
        },
      },
      '/api/v1/badge/{id}.json': {
        get: {
          operationId: 'getPluginBadge',
          tags: ['Badges'],
          summary: 'Get Shields.io download badge JSON for a plugin',
          description:
            'Returns a Shields.io endpoint badge payload displaying formatted total downloads for the specified plugin ID.',
          security: [],
          parameters: [
            { $ref: '#/components/parameters/ApiVersionHeader' },
            {
              name: 'id',
              in: 'path',
              required: true,
              description: 'Plugin identifier (e.g., jpgc-perfmon).',
              schema: { type: 'string', example: 'jpgc-perfmon' },
            },
          ],
          responses: {
            '200': {
              description: 'Shields.io endpoint badge payload.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/BadgeResponse' },
                },
              },
            },
            '400': errorRef('Missing plugin ID parameter.'),
            '404': errorRef(
              'Plugin ID not found (includes Shields.io fallback fields and structured error object).',
            ),
          },
        },
      },
      '/api/v1/favorites/': {
        get: {
          operationId: 'listFavorites',
          tags: ['Favorites'],
          summary: "List authenticated user's favorite plugins",
          security: [{ oauth2: ['favorites:read'] }, { bearerAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/ApiVersionHeader' }],
          responses: {
            '200': {
              description: 'List of favorite plugin IDs.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['favorites'],
                    properties: {
                      favorites: { type: 'array', items: { type: 'string' } },
                    },
                  },
                },
              },
            },
            '401': errorRef('Authentication required (scope: favorites:read).'),
            '500': errorRef('Database or server error.'),
          },
        },
        post: {
          operationId: 'addFavorites',
          tags: ['Favorites'],
          summary: 'Add one or more plugins to favorites',
          security: [{ oauth2: ['favorites:write'] }, { bearerAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/ApiVersionHeader' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/FavoriteMutationRequest' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Favorites updated.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['success'],
                    properties: {
                      success: { type: 'boolean' },
                      count: { type: 'integer', minimum: 0 },
                    },
                  },
                },
              },
            },
            '400': errorRef('Invalid JSON request body.'),
            '401': errorRef('Authentication required (scope: favorites:write).'),
            '500': errorRef('Database or server error.'),
          },
        },
        delete: {
          operationId: 'deleteFavorites',
          tags: ['Favorites'],
          summary: 'Remove a single plugin or all plugins from favorites',
          security: [{ oauth2: ['favorites:write'] }, { bearerAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/ApiVersionHeader' }],
          requestBody: {
            required: false,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    pluginId: {
                      type: 'string',
                      description: 'If omitted, clears all favorites for the authenticated user.',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Favorites removed.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['success'],
                    properties: { success: { type: 'boolean' } },
                  },
                },
              },
            },
            '401': errorRef('Authentication required (scope: favorites:write).'),
            '500': errorRef('Database or server error.'),
          },
        },
      },
      '/api/v1/reviews/': {
        get: {
          operationId: 'listPluginReviews',
          tags: ['Reviews'],
          summary: 'List community reviews for a plugin',
          security: [],
          parameters: [
            { $ref: '#/components/parameters/ApiVersionHeader' },
            {
              name: 'pluginId',
              in: 'query',
              required: true,
              description: 'Plugin identifier to fetch reviews for.',
              schema: { type: 'string', example: 'jpgc-perfmon' },
            },
          ],
          responses: {
            '200': {
              description: 'Plugin reviews and aggregate rating statistics.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ReviewsResponse' },
                },
              },
            },
            '400': errorRef('Missing pluginId query parameter.'),
            '500': errorRef('Database or server error.'),
          },
        },
        post: {
          operationId: 'upsertPluginReview',
          tags: ['Reviews'],
          summary: 'Create or update a community review for a plugin',
          security: [{ oauth2: ['reviews:write'] }, { bearerAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/ApiVersionHeader' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReviewCreateRequest' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Review saved.',
              headers: {
                'X-API-Version': { $ref: '#/components/headers/X-API-Version' },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['success'],
                    properties: { success: { type: 'boolean' } },
                  },
                },
              },
            },
            '400': errorRef('Invalid JSON or missing pluginId field.'),
            '401': errorRef('Authentication required (scope: reviews:write).'),
            '500': errorRef('Database or server error.'),
          },
        },
      },
    },
    components: {
      parameters: {
        ApiVersionHeader: {
          name: 'X-API-Version',
          in: 'header',
          required: false,
          description:
            'Optional API major version pin. Defaults to the current stable version ("1").',
          schema: { type: 'string', enum: ['1'], default: '1' },
        },
      },
      headers: {
        'X-API-Version': {
          description: 'Major version of the PerfAtlas API that served the response.',
          schema: { type: 'string', example: '1' },
        },
        Deprecation: {
          description:
            'RFC 9745 Deprecation header included when an endpoint or version enters deprecation.',
          schema: { type: 'string', example: '@1798761600' },
        },
        Sunset: {
          description:
            'RFC 8594 Sunset HTTP-date indicating when a deprecated endpoint will be retired (minimum 180 days after Deprecation).',
          schema: { type: 'string', example: 'Sat, 01 Jan 2028 00:00:00 GMT' },
        },
      },
      securitySchemes: {
        oauth2: {
          type: 'oauth2',
          description: `Scoped OAuth 2.0 permissions for least-privilege API access. Protected resource metadata is published at ${OAUTH_RESOURCE_URL}.`,
          flows: {
            authorizationCode: {
              authorizationUrl: `${SITE_URL}/oauth/authorize/`,
              tokenUrl: `${SITE_URL}/oauth/token/`,
              scopes: API_SCOPES,
            },
          },
        },
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Session or OAuth 2.0 Bearer JWT accepted in the Authorization header.',
        },
      },
      schemas: {
        ApiError: {
          type: 'object',
          required: ['code', 'message', 'status', 'hint', 'docs'],
          properties: {
            code: { type: 'string', example: 'NOT_FOUND' },
            message: {
              type: 'string',
              example: 'Plugin "unknown-id" was not found in the PerfAtlas registry.',
            },
            status: { type: 'integer', example: 404 },
            hint: {
              type: 'string',
              example: `Verify the plugin ID against ${SITE_URL}/api/plugins.json.`,
            },
            docs: { type: 'string', format: 'uri', example: OPENAPI_URL },
          },
        },
        ApiErrorResponse: {
          type: 'object',
          required: ['error'],
          properties: {
            error: { $ref: '#/components/schemas/ApiError' },
          },
        },
        Plugin: {
          type: 'object',
          required: ['id', 'name', 'description', 'vendor'],
          properties: {
            id: { type: 'string', example: 'jpgc-perfmon' },
            name: { type: 'string', example: 'PerfMon (Servers Performance Monitoring)' },
            description: { type: 'string' },
            vendor: { type: 'string' },
            helpUrl: { type: 'string', format: 'uri' },
            isAiReady: { type: 'boolean' },
            isFeatured: { type: 'boolean' },
            jmeterCompatibility: { type: ['string', 'null'] },
            stats: {
              type: 'object',
              properties: {
                absoluteDownloads: { type: 'integer' },
                trendingDelta: { type: 'integer' },
              },
            },
          },
        },
        TrendingResponse: {
          type: 'object',
          required: ['generatedAt', 'totalPlugins', 'trending'],
          properties: {
            generatedAt: { type: 'string', format: 'date-time' },
            totalPlugins: { type: 'integer' },
            trending: {
              type: 'array',
              items: {
                type: 'object',
                required: ['id', 'name', 'vendor', 'category', 'url', 'markdownUrl'],
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  vendor: { type: 'string' },
                  category: { type: 'string' },
                  description: { type: 'string' },
                  url: { type: 'string', format: 'uri' },
                  markdownUrl: { type: 'string', format: 'uri' },
                  absoluteDownloads: { type: 'integer' },
                  trendingDelta: { type: 'integer' },
                  isAiReady: { type: 'boolean' },
                },
              },
            },
          },
        },
        BadgeResponse: {
          type: 'object',
          required: ['schemaVersion', 'label', 'message', 'color'],
          properties: {
            schemaVersion: { type: 'integer', const: 1 },
            label: { type: 'string', example: 'downloads' },
            message: { type: 'string', example: '39.1k' },
            color: { type: 'string', example: 'green' },
          },
        },
        FavoriteMutationRequest: {
          type: 'object',
          properties: {
            pluginId: { type: 'string', example: 'jpgc-perfmon' },
            pluginIds: { type: 'array', items: { type: 'string' } },
          },
        },
        ReviewCreateRequest: {
          type: 'object',
          required: ['pluginId'],
          properties: {
            pluginId: { type: 'string', example: 'jpgc-perfmon' },
            rating: { type: 'integer', minimum: 1, maximum: 5 },
            isRecommended: { type: 'integer', enum: [0, 1] },
            title: { type: 'string' },
            body: { type: 'string' },
            jmeterVersionUsed: { type: 'string', example: '5.6.3' },
          },
        },
        ReviewsResponse: {
          type: 'object',
          required: ['reviews', 'stats'],
          properties: {
            reviews: { type: 'array', items: { type: 'object' } },
            stats: {
              type: 'object',
              required: ['count', 'average'],
              properties: {
                count: { type: 'integer' },
                average: { type: 'number' },
              },
            },
          },
        },
      },
    },
    'x-api-catalog': API_CATALOG_URL,
    'x-api-versioning': {
      strategy: 'url-path-and-header',
      currentVersion: 'v1',
      versionHeader: 'X-API-Version',
      deprecationHeaders: ['Deprecation', 'Sunset', 'Link'],
      minimumDeprecationNoticeDays: 180,
      policyUrl: `${SITE_URL}/developers/#versioning`,
    },
    'x-llms-txt': LLMS_TXT_URL,
  };
}
