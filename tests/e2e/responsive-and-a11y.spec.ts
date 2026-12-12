import { expect, test } from '@playwright/test';

const ROUTES_TO_AUDIT = ['/', '/auth?mode=login', '/get-app', '/privacy', '/terms', '/docs', '/contact'];

test.describe('Responsive Layout, Accessibility, and PWA Manifest Checks', () => {
  test('has zero horizontal overflow across key routes on mobile, tablet, and desktop', async ({ page }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    for (const route of ROUTES_TO_AUDIT) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toBeVisible();

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth - window.innerWidth;
      });
      expect(overflow, `Horizontal overflow detected on ${route}`).toBeLessThanOrEqual(1);
    }

    expect(runtimeErrors, `Uncaught page errors: ${runtimeErrors.join('; ')}`).toEqual([]);
  });

  test('supports keyboard navigation, semantic landmarks, and accessible media attributes', async ({ page }) => {
    await page.goto('/');

    // Semantic landmark & image alt verification
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();

    const imgsMissingAlt = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img')).filter(
        (img) => !img.getAttribute('alt') || img.getAttribute('alt')?.trim().length === 0
      ).length;
    });
    expect(imgsMissingAlt).toBe(0);

    // Tab navigation focuses real interactive elements
    await page.keyboard.press('Tab');
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(['A', 'BUTTON', 'INPUT', 'SELECT']).toContain(focusedTag);
  });

  test('serves valid STUDY CAKE Web App Manifest for installability', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest');
    expect(response.status()).toBe(200);
    const manifest = (await response.json()) as {
      name: string;
      short_name: string;
      display: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest.name).toBe('STUDY CAKE');
    expect(manifest.short_name).toBe('STUDY CAKE');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });
});
