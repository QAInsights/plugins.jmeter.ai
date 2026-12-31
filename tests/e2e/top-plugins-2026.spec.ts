import { test, expect } from '@playwright/test';

test.describe('Top JMeter Plugins of 2026', () => {
  test('shows the rankings, honorary plugin, structured data, and indexable canonical URL', async ({
    page,
  }) => {
    await page.goto('/top-jmeter-plugins-2026/');

    await expect(page.locator('.top-plugins-entry')).toHaveCount(10);
    await expect(page.locator('.top-plugins-entry').last()).toBeVisible();
    await expect(page.locator('#honorary')).toContainText('Feather Wand');

    await expect(page.locator('.top-plugins-video-trigger')).toBeVisible();
    await expect(page.locator('.top-plugins-video-trigger')).toHaveAccessibleName(
      /Watch the 2026 countdown/,
    );
    await page.locator('.top-plugins-video-trigger').click();
    await expect(page.locator('iframe.top-plugins-video-embed')).toHaveAttribute(
      'src',
      /youtube-nocookie\.com\/embed\/BlfRdXwRdNk/,
    );
    await expect(page.locator('iframe.top-plugins-video-embed')).toBeFocused();

    const itemList = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) =>
        scripts
          .map((script) => JSON.parse(script.textContent ?? '{}'))
          .find((schema) => schema['@type'] === 'ItemList'),
      );
    expect(itemList).toBeTruthy();
    expect(itemList.itemListElement).toHaveLength(10);

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://plugins.jmeter.ai/top-jmeter-plugins-2026/',
    );
    await expect(page.locator('meta[name="robots"]')).not.toHaveAttribute('content', /noindex/i);
  });
});
