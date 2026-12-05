import pluginsData from '../data/plugins_data.json';
import collectionsData from '../data/collections.json';
import {
  API_CATALOG_URL,
  LLMS_TXT_URL,
  OAUTH_RESOURCE_URL,
  OPENAPI_URL,
  SITE_URL,
  SITEMAP_URL,
} from './apiError';

const fmt = (n: number) => new Intl.NumberFormat('en-US').format(n);

/**
 * Build a clean, agent-ready Markdown representation of the PerfAtlas homepage
 * returned when clients send `Accept: text/markdown` to `/`.
 */
export function buildHomepageMarkdown(): string {
  const totalPlugins = pluginsData.length;
  const topDownloaded = [...pluginsData]
    .sort((a, b) => (b.stats?.absoluteDownloads || 0) - (a.stats?.absoluteDownloads || 0))
    .slice(0, 10);
  const topTrending = [...pluginsData]
    .sort((a, b) => (b.stats?.trendingDelta || 0) - (a.stats?.trendingDelta || 0))
    .slice(0, 5);

  return [
    '# PerfAtlas — Apache JMeter Plugins Directory & Tracker',
    '',
    `> Discover, compare, and track **${totalPlugins} Apache JMeter plugins** — with weekly download trends, GitHub health scores, JMeter version compatibility, CLI install commands, and AI-ready extensions synced daily.`,
    '',
    '## Quick Install',
    '',
    '```bash',
    'PluginsManagerCMD.sh install <plugin-id>',
    '```',
    '',
    '## Machine-Readable Endpoints',
    '',
    `- **Developer Portal & Live Sandbox**: ${SITE_URL}/developers/`,
    `- **OpenAPI 3.1 Specification**: ${OPENAPI_URL}`,
    `- **API Catalog (RFC 9727)**: ${API_CATALOG_URL}`,
    `- **OAuth Authorization Server Metadata (RFC 8414)**: ${SITE_URL}/.well-known/oauth-authorization-server`,
    `- **OAuth Protected Resource Metadata (RFC 9728)**: ${OAUTH_RESOURCE_URL}`,
    `- **LLM Site Index & Agent Instructions**: ${LLMS_TXT_URL}`,
    `- **All Plugins JSON (v1)**: ${SITE_URL}/api/v1/plugins.json`,
    `- **Trending Plugins JSON (v1)**: ${SITE_URL}/api/v1/trending.json`,
    `- **Plugin Markdown**: ${SITE_URL}/plugin/{plugin-id}.md`,
    `- **XML Sitemap**: ${SITEMAP_URL}`,
    '',
    '## Top 10 Most Downloaded Plugins',
    '',
    ...topDownloaded.map(
      (p, i) =>
        `${i + 1}. [${p.name}](${SITE_URL}/plugin/${p.id}/) (\`${p.id}\`) — ${fmt(p.stats?.absoluteDownloads || 0)} downloads ([Markdown](${SITE_URL}/plugin/${p.id}.md))`,
    ),
    '',
    '## Top 5 Trending This Week',
    '',
    ...topTrending.map(
      (p, i) =>
        `${i + 1}. [${p.name}](${SITE_URL}/plugin/${p.id}/) (\`${p.id}\`) — +${fmt(p.stats?.trendingDelta || 0)} this week`,
    ),
    '',
    '## Curated Collections',
    '',
    ...collectionsData.map((c) => `- [${c.name}](${SITE_URL}/collections/${c.id}/): ${c.tagline}`),
    '',
  ].join('\n');
}

/**
 * Build a clean Markdown representation of the Developer Portal
 * returned when clients send `Accept: text/markdown` to `/developers/`.
 */
export function buildDevelopersMarkdown(): string {
  return [
    '# PerfAtlas Developer Portal',
    '',
    `> REST API documentation, OpenAPI 3.1 schema, OAuth 2.0 scopes, versioning policy, and quickstart examples for ${SITE_URL}.`,
    '',
    '## Base URL & Versioning',
    '',
    `- **Current stable API version**: \`v1\` (\`${SITE_URL}/api/v1/\`)`,
    '- **Version header**: `X-API-Version: 1` (returned on all API responses; optional request header)',
    '- **Deprecation policy**: Breaking changes ship under a new major path prefix (`/api/v2/`). Deprecated endpoints receive at least **180 days** notice via RFC 9745 `Deprecation` and RFC 8594 `Sunset` headers plus `Link: rel="successor-version"`.',
    '',
    '## Endpoints',
    '',
    '| Method | Path | Auth / Scope | Description |',
    '| ------ | ---- | ------------ | ----------- |',
    '| `GET` | `/api/v1/plugins.json` | Public (`catalog:read`) | Full catalog of all Apache JMeter plugins |',
    '| `GET` | `/api/v1/trending.json` | Public (`catalog:read`) | Top 25 plugins by weekly download delta |',
    '| `GET` | `/api/v1/badge/{id}.json` | Public (`catalog:read`) | Shields.io download badge JSON |',
    '| `GET` | `/api/v1/reviews/?pluginId={id}` | Public (`catalog:read`) | Community reviews & rating stats |',
    '| `POST` | `/api/v1/reviews/` | Bearer / `reviews:write` | Create or update a plugin review |',
    '| `GET` | `/api/v1/favorites/` | Bearer / `favorites:read` | List authenticated user favorites |',
    '| `POST` | `/api/v1/favorites/` | Bearer / `favorites:write` | Add favorite plugin(s) |',
    '| `DELETE` | `/api/v1/favorites/` | Bearer / `favorites:write` | Remove one or all favorites |',
    '',
    '## Quickstart',
    '',
    '```bash',
    `curl -sS -H "Accept: application/json" ${SITE_URL}/api/v1/trending.json`,
    `curl -sS -H "Accept: text/markdown" ${SITE_URL}/`,
    '```',
    '',
    '## Discovery & Auth Metadata',
    '',
    `- OpenAPI 3.1 Spec: ${OPENAPI_URL}`,
    `- API Catalog (RFC 9727): ${API_CATALOG_URL}`,
    `- OAuth Authorization Server (RFC 8414): ${SITE_URL}/.well-known/oauth-authorization-server`,
    `- OAuth Protected Resource (RFC 9728): ${OAUTH_RESOURCE_URL}`,
    `- Agent Instructions & llms.txt: ${LLMS_TXT_URL}`,
    '',
  ].join('\n');
}
