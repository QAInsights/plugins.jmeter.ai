import { describe, it, expect } from 'vitest';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import Hero from '../../src/components/Hero.astro';

async function render() {
  const container = await AstroContainer.create();
  const html = await container.renderToString(Hero);
  return { html };
}

describe('Hero', () => {
  it('should render h1 heading with JMeter copy', async () => {
    const { html } = await render();
    expect(html).toContain('JMeter Plugins');
    expect(html).toContain('Directory');
  });

  it('should render the Cloudflare AI search component', async () => {
    const { html } = await render();
    expect(html).toContain('<search-bar-snippet');
    expect(html).toContain('id="aiPluginSearch"');
    expect(html).toContain(
      'api-url="https://7f5306a7-368a-4627-9168-f24851884138.search.ai.cloudflare.com/"',
    );
    expect(html).toContain('search-snippet.es.js');
  });

  it('should use semantic search markup', async () => {
    const { html } = await render();
    expect(html).toContain('<search class="relative block">');
  });

  it('should embed StarMap (starMapContainer)', async () => {
    const { html } = await render();
    expect(html).toContain('id="starMapContainer"');
  });

  it('should have search placeholder text', async () => {
    const { html } = await render();
    expect(html).toContain('Search plugins, use cases, and guides');
  });

  it('should configure concise AI search results', async () => {
    const { html } = await render();
    expect(html).toContain('max-results="8"');
    expect(html).toContain('max-render-results="8"');
    expect(html).toContain('hide-thumbnails');
    expect(html).toContain('searchButtonLabel');
    expect(html).toContain('Ask AI');
  });
});
