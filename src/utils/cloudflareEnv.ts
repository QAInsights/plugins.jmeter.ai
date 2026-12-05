/**
 * Safely resolve Cloudflare Workers bindings (`KV`, `DB`, etc.) under
 * Astro 6/7 (`@astrojs/cloudflare` v13+) without throwing in non-Workers test environments.
 */
export async function getCloudflareEnv(): Promise<Record<string, unknown>> {
  try {
    const modName = 'cloudflare:workers';
    const mod = (await import(/* @vite-ignore */ modName)) as { env?: Record<string, unknown> };
    return mod?.env ?? {};
  } catch {
    return {};
  }
}
