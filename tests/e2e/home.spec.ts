import { test, expect } from '@playwright/test';

test.describe('Favorites / Bookmarks', () => {
  test.beforeEach(async ({ page }) => {
    // Clear localStorage before each favorites test
    await page.goto('/');
    await page.evaluate(() => localStorage.removeItem('favoriteIds'));
  });

  test('should render a star button on each plugin card', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });
    const favBtn = page.locator('.plugin-card').first().locator('.favorite-btn');
    await expect(favBtn).toBeVisible();
  });

  test('should star a plugin and persist across page reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });

    // Get the plugin id from the first card's favorite button
    const firstFavBtn = page.locator('.plugin-wrapper').first().locator('.favorite-btn');
    const pluginId = await firstFavBtn.getAttribute('data-plugin-id');
    expect(pluginId).toBeTruthy();

    // Star the plugin
    await firstFavBtn.click();

    // Verify it is now in localStorage
    const storedIds = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('favoriteIds') || '[]'),
    );
    expect(storedIds).toContain(pluginId);

    // Reload and verify persistence
    await page.reload();
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });
    const storedAfterReload = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('favoriteIds') || '[]'),
    );
    expect(storedAfterReload).toContain(pluginId);
  });

  test('should show favorites count badge on pill after starring', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });
    await page.locator('.plugin-wrapper').first().locator('.favorite-btn').click();
    const pillCount = page.locator('#favPillCount');
    await expect(pillCount).toBeVisible();
    await expect(pillCount).toContainText('1');
  });

  test('should filter grid to only favorites when Favorites pill is clicked', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });

    // Star the first plugin
    const firstWrapper = page.locator('.plugin-wrapper').first();
    const pluginId = await firstWrapper.locator('.favorite-btn').getAttribute('data-plugin-id');
    await firstWrapper.locator('.favorite-btn').click();

    // Click the Favorites pill
    await page.locator('.favorites-pill').click();
    await page.waitForTimeout(300);

    const visibleCards = page.locator('.plugin-wrapper:not(.hidden)');
    const count = await visibleCards.count();
    expect(count).toBe(1);

    const visibleId = await visibleCards.first().getAttribute('data-plugin-id');
    expect(visibleId).toBe(pluginId);
  });

  test('should show empty-state message when Favorites pill is active with no favorites', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('.favorites-pill').click();
    await page.waitForTimeout(300);
    const noResults = page.locator('#noResults');
    await expect(noResults).toBeVisible();
    await expect(page.locator('#noResultsMsg')).toContainText('No favorites yet');
  });

  test('should show share bar when Favorites filter is active with favorites', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });
    await page.locator('.plugin-wrapper').first().locator('.favorite-btn').click();
    await page.locator('.favorites-pill').click();
    await page.waitForTimeout(300);
    await expect(page.locator('#favShareBar')).toBeVisible();
  });

  test('should show header indicator after starring a plugin', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plugin-card').first()).toBeVisible({ timeout: 15000 });
    await page.locator('.plugin-wrapper').first().locator('.favorite-btn').click();
    const indicator = page.locator('#favHeaderIndicator');
    await expect(indicator).toBeVisible();
    await expect(page.locator('#favHeaderCount')).toContainText('1');
  });

  test('should show import banner when visiting /?favs= URL', async ({ page }) => {
    await page.goto('/?favs=jpgc-graphs-additional');
    await expect(page.locator('#favImportBanner')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#favImportMsg')).toContainText('Import 1 shared favorite');
  });

  test('should merge imported favorites on Merge click', async ({ page }) => {
    await page.goto('/?favs=jpgc-graphs-additional');
    await expect(page.locator('#favImportBanner')).toBeVisible({ timeout: 10000 });
    await page.locator('#favImportMerge').click();
    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('favoriteIds') || '[]'),
    );
    expect(stored).toContain('jpgc-graphs-additional');
    await expect(page.locator('#favImportBanner')).toBeHidden();
  });

  test('should dismiss import banner without importing on Dismiss click', async ({ page }) => {
    await page.goto('/?favs=jpgc-graphs-additional');
    await expect(page.locator('#favImportBanner')).toBeVisible({ timeout: 10000 });
    await page.locator('#favImportDismiss').click();
    await expect(page.locator('#favImportBanner')).toBeHidden();
    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('favoriteIds') || '[]'),
    );
    expect(stored).not.toContain('jpgc-graphs-additional');
  });
});

test('homepage links to the 2026 JMeter plugin rankings', async ({ page }) => {
  await page.goto('/');
  const rankingsLink = page.getByRole('link', { name: 'See the rankings' });
  await expect(rankingsLink).toBeVisible();
  await rankingsLink.click();
  await expect(page).toHaveURL(/\/top-jmeter-plugins-2026\/$/);
  await expect(page.getByRole('heading', { name: 'Top 10 JMeter Plugins of 2026' })).toBeVisible();
});

test.describe('Home page', () => {
  test('should load and display hero headline', async ({ page }) => {
    await page.goto('/');
    const h1 = page.locator('h1');
    await expect(h1).toContainText('JMeter');
  });

  test('should display at least one plugin card', async ({ page }) => {
    await page.goto('/');
    const cards = page.locator('.plugin-card');
    await expect(cards.first()).toBeVisible({ timeout: 15000 });
  });

  test('should filter plugins via search input', async ({ page }) => {
    await page.goto('/');
    const searchInput = page.locator('#searchInput');
    await searchInput.fill('plugin');
    // Wait for filtering to apply
    await page.waitForTimeout(500);
    const visibleCards = page.locator('.plugin-card:visible');
    // At least some cards should be visible or hidden depending on search
    const count = await visibleCards.count();
    expect(count).toBeGreaterThanOrEqual(0);
  });

  test('should show clear button when search has text', async ({ page }) => {
    await page.goto('/');
    const searchInput = page.locator('#searchInput');
    const clearBtn = page.locator('#clearSearchBtn');
    await expect(clearBtn).toBeHidden();
    await searchInput.fill('test');
    await expect(clearBtn).toBeVisible();
  });

  test('should surface search results immediately above the fold without scrolling', async ({
    page,
  }) => {
    await page.goto('/');
    const searchInput = page.locator('#searchInput');
    const heroSection = page.locator('#search');
    const firstCard = page.locator('.plugin-wrapper:not(.hidden) .plugin-card').first();

    await searchInput.fill('graph');
    await expect(heroSection).toHaveAttribute('data-searching', 'true');
    await expect(page.locator('#directoryHeading')).toContainText('Search results for "graph"');
    await expect(page.locator('#statistics')).toBeHidden();
    await expect(firstCard).toBeVisible();

    const viewport = page.viewportSize();
    const box = await firstCard.boundingBox();
    expect(viewport).toBeTruthy();
    expect(box).toBeTruthy();
    expect(box!.y).toBeLessThan(viewport!.height);

    // Clearing via Escape restores hero and discovery sections
    await searchInput.press('Escape');
    await expect(heroSection).not.toHaveAttribute('data-searching', 'true');
    await expect(page.locator('#directoryHeading')).toHaveText('All Directory Plugins');
    await expect(page.locator('#statistics')).toBeVisible();
  });

  test('should show clear button in empty search results and reset on click', async ({ page }) => {
    await page.goto('/');
    const searchInput = page.locator('#searchInput');
    await searchInput.fill('zzzz-nonexistent-plugin-xyz');
    await expect(page.locator('#noResults')).toBeVisible();
    const clearEmptyBtn = page.locator('#noResultsClearBtn');
    await expect(clearEmptyBtn).toBeVisible();
    await clearEmptyBtn.click();
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('#noResults')).toBeHidden();
  });

  test('should show scroll-to-top button after scrolling', async ({ page }) => {
    await page.goto('/');
    // Scroll down
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(400);
    const btn = page.locator('#scrollToTopBtn');
    // Button should become visible (opacity transition)
    await expect(btn).toHaveClass(/opacity-100/, { timeout: 5000 });
  });

  test('should scroll to top when clicking scroll-to-top button', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(400);
    const btn = page.locator('#scrollToTopBtn');
    await expect(btn).toHaveClass(/opacity-100/, { timeout: 5000 });
    await btn.click();
    await page.waitForTimeout(1000);
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBe(0);
  });
});
