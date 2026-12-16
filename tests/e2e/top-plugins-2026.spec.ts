import { test, expect } from '@playwright/test';

test.describe('Top JMeter Plugins of 2026', () => {
  test('shows the rankings, honorary plugin, structured data, and indexable canonical URL', async ({
    page,
  }) => {
    await page.goto('/top-jmeter-plugins-2026/');

    await expect(page.locator('.top-plugins-entry')).toHaveCount(10);
    await expect(page.locator('.top-plugins-entry').last()).toBeVisible();
    await expect(page.locator('#honorary')).toContainText('Feather Wand');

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
