import { describe, expect, it } from 'vitest';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import StarMap from '../../src/components/StarMap.astro';
import Hero from '../../src/components/Hero.astro';
import BadgesPromotion from '../../src/components/BadgesPromotion.astro';
import Footer from '../../src/components/Footer.astro';
import PluginModal from '../../src/components/PluginModal.astro';

describe('Homepage heading hierarchy', () => {
  it('StarMap renders no heading tags before Hero H1', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(StarMap);
    expect(html).not.toMatch(/<h[1-6]\b/i);
  });

  it('Hero first heading is H1', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(Hero);
    const headings = [...html.matchAll(/<(h[1-6])\b/gi)].map((m) => m[1].toLowerCase());
    expect(headings[0]).toBe('h1');
  });

  it('BadgesPromotion and Footer use H2 section headings without skipping levels', async () => {
    const container = await AstroContainer.create();
    const badgesHtml = await container.renderToString(BadgesPromotion);
    const footerHtml = await container.renderToString(Footer);

    expect(badgesHtml).toMatch(/<h2\b/i);
    expect(badgesHtml).not.toMatch(/<h[3-6]\b/i);
    expect(footerHtml).toMatch(/<h2\b/i);
    expect(footerHtml).not.toMatch(/<h[3-6]\b/i);
  });

  it('PluginModal uses sequential H2 and H3 headings without H4 skips', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(PluginModal);
    expect(html).toMatch(/<h2\b/i);
    expect(html).toMatch(/<h3\b/i);
    expect(html).not.toMatch(/<h4\b/i);
  });
});
