import { describe, expect, it } from 'vitest';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import rankingsData from '../../src/data/top-plugins-2026.json';
import TopPlugins2026CTA from '../../src/components/TopPlugins2026CTA.astro';

describe('TopPlugins2026CTA', () => {
  it('links to the year-in-review rankings page', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(TopPlugins2026CTA);

    expect(html).toContain('href="/top-jmeter-plugins-2026/"');
    expect(html).toContain('See the rankings');
    expect(html).toContain('<h2');
    expect(html).toContain('Top 10 JMeter Plugins of');
    expect(html).toContain('2026');
  });

  it('renders the top three names from the frozen ranking data', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(TopPlugins2026CTA);

    for (const plugin of rankingsData.rankings.slice(0, 3)) {
      expect(html).toContain(plugin.name);
    }
  });
});
