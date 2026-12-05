import type { APIRoute } from 'astro';
import pluginsData from '../../../data/plugins_data.json';
import { jsonErrorResponse, SITE_URL } from '../../../utils/apiError';
import { getCloudflareEnv } from '../../../utils/cloudflareEnv';
import type { PluginLike } from '../../../utils/plugin';

export const prerender = false;

function formatBadgeNumber(num: number): string {
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  }
  return num.toString();
}

export const GET: APIRoute = async ({ params }) => {
  const pluginId = params.id;
  if (!pluginId) {
    return jsonErrorResponse({
      code: 'MISSING_PLUGIN_ID',
      message: 'Plugin ID path parameter is required.',
      status: 400,
      hint: `Provide a valid plugin ID from ${SITE_URL}/api/plugins.json, e.g. /api/badge/jpgc-perfmon.json.`,
    });
  }

  // Check KV Cache if available
  const env = await getCloudflareEnv();
  const kv = env.KV as any;
  const cacheKey = `badge:v1:${pluginId}`;

  if (kv) {
    const cached = await kv.get(cacheKey, 'json').catch(() => null);
    if (cached) {
      return new Response(JSON.stringify(cached), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      });
    }
  }

  const plugin = (pluginsData as PluginLike[]).find((p) => p.id === pluginId);
  if (!plugin) {
    return jsonErrorResponse({
      code: 'PLUGIN_NOT_FOUND',
      message: `Plugin "${pluginId}" was not found in the PerfAtlas registry.`,
      status: 404,
      hint: `Verify the plugin ID against ${SITE_URL}/api/plugins.json.`,
      extra: {
        schemaVersion: 1,
        label: 'jmeter plugin',
        message: 'not found',
        color: 'inactive',
      },
    });
  }

  const downloads = plugin.stats?.absoluteDownloads ?? 0;
  const formattedDownloads = formatBadgeNumber(downloads);

  const payload = {
    schemaVersion: 1,
    label: 'downloads',
    message: `${formattedDownloads}`,
    color: downloads > 500_000 ? 'brightgreen' : downloads > 50_000 ? 'green' : 'blue',
  };

  // Cache in KV for 1 hour
  if (kv) {
    await kv.put(cacheKey, JSON.stringify(payload), { expirationTtl: 3600 }).catch(() => undefined);
  }

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
};
