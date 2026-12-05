import type { APIRoute } from 'astro';
import { jsonErrorResponse, OAUTH_RESOURCE_URL } from '../../utils/apiError';
import { getCloudflareEnv } from '../../utils/cloudflareEnv';

export const prerender = false;

interface FavRequestBody {
  pluginId?: string;
  pluginIds?: string[];
}

async function getDatabase() {
  const env = await getCloudflareEnv();
  return env.DB as any;
}

export const GET: APIRoute = async ({ locals }) => {
  const auth = locals.auth ? locals.auth() : null;
  const userId = auth?.userId;

  if (!userId) {
    return jsonErrorResponse({
      code: 'UNAUTHORIZED',
      message: 'Authentication is required to read user favorites.',
      status: 401,
      hint: `Sign in or send a valid Bearer token with scope "favorites:read". See ${OAUTH_RESOURCE_URL}.`,
      headers: {
        'WWW-Authenticate': `Bearer realm="PerfAtlas API", scope="favorites:read", resource_metadata="${OAUTH_RESOURCE_URL}"`,
      },
      extra: { favorites: [] },
    });
  }

  const db = await getDatabase();
  if (!db) {
    return new Response(JSON.stringify({ favorites: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { results } = await db
      .prepare('SELECT plugin_id FROM user_favorites WHERE user_id = ? ORDER BY created_at DESC')
      .bind(userId)
      .all();

    const favorites = (results || []).map((row: any) => row.plugin_id);
    return new Response(JSON.stringify({ favorites }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return jsonErrorResponse({
      code: 'INTERNAL_ERROR',
      message: err?.message || 'Failed to load favorites.',
      status: 500,
      hint: 'Retry the request later. If the issue persists, check service status.',
      extra: { favorites: [] },
    });
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth ? locals.auth() : null;
  const userId = auth?.userId;

  if (!userId) {
    return jsonErrorResponse({
      code: 'UNAUTHORIZED',
      message: 'Authentication is required to modify user favorites.',
      status: 401,
      hint: `Sign in or send a valid Bearer token with scope "favorites:write". See ${OAUTH_RESOURCE_URL}.`,
      headers: {
        'WWW-Authenticate': `Bearer realm="PerfAtlas API", scope="favorites:write", resource_metadata="${OAUTH_RESOURCE_URL}"`,
      },
    });
  }

  const db = await getDatabase();
  if (!db) {
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    let body: FavRequestBody;
    try {
      body = (await request.json()) as FavRequestBody;
    } catch {
      return jsonErrorResponse({
        code: 'INVALID_JSON',
        message: 'Request body must be valid JSON.',
        status: 400,
        hint: 'Send a JSON body with {"pluginId": "jpgc-perfmon"} or {"pluginIds": ["jpgc-perfmon"]}.',
      });
    }
    const ids = body.pluginIds || (body.pluginId ? [body.pluginId] : []);

    // Ensure user record exists
    await db.prepare('INSERT OR IGNORE INTO users (id) VALUES (?)').bind(userId).run();

    // Batch insert favorites
    const stmts = ids.map((id) =>
      db
        .prepare('INSERT OR IGNORE INTO user_favorites (user_id, plugin_id) VALUES (?, ?)')
        .bind(userId, id),
    );

    if (stmts.length > 0) {
      await db.batch(stmts);
    }

    return new Response(JSON.stringify({ success: true, count: ids.length }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return jsonErrorResponse({
      code: 'INTERNAL_ERROR',
      message: err?.message || 'Failed to update favorites.',
      status: 500,
      hint: 'Retry the request later. If the issue persists, check service status.',
    });
  }
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  const auth = locals.auth ? locals.auth() : null;
  const userId = auth?.userId;

  if (!userId) {
    return jsonErrorResponse({
      code: 'UNAUTHORIZED',
      message: 'Authentication is required to modify user favorites.',
      status: 401,
      hint: `Sign in or send a valid Bearer token with scope "favorites:write". See ${OAUTH_RESOURCE_URL}.`,
      headers: {
        'WWW-Authenticate': `Bearer realm="PerfAtlas API", scope="favorites:write", resource_metadata="${OAUTH_RESOURCE_URL}"`,
      },
    });
  }

  const db = await getDatabase();
  if (!db) {
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as FavRequestBody;

    if (body.pluginId) {
      await db
        .prepare('DELETE FROM user_favorites WHERE user_id = ? AND plugin_id = ?')
        .bind(userId, body.pluginId)
        .run();
    } else {
      await db.prepare('DELETE FROM user_favorites WHERE user_id = ?').bind(userId).run();
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return jsonErrorResponse({
      code: 'INTERNAL_ERROR',
      message: err?.message || 'Failed to update favorites.',
      status: 500,
      hint: 'Retry the request later. If the issue persists, check service status.',
    });
  }
};
