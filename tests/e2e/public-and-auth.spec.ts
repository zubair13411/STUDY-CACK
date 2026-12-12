import { expect, test } from '@playwright/test';

test.describe('Public Pages, Localization Switching, and Auth Validation Flows', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        if (!window.localStorage.getItem('sc_lang')) {
          window.localStorage.setItem('sc_lang', 'en');
        }
      } catch {
        // Ignore
      }
    });
  });

  test('renders editorial homepage with authentic branding and zero AI chat widgets', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/STUDY CAKE/i);
    await expect(page.locator('h1')).toContainText(/Make room for better days/i);

    // Confirm zero chatbot / LLM assistant widgets
    await expect(page.getByText(/ask ai/i)).toHaveCount(0);
    await expect(page.getByText(/ai assistant/i)).toHaveCount(0);

    // Interactive workspace preview toggles
    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    if (await firstCheckbox.isVisible()) {
      const before = await firstCheckbox.isChecked();
      await firstCheckbox.click();
      await expect(firstCheckbox).toHaveJSProperty('checked', !before);
    }

    // FAQ accordion item 2 (index 1) inside main expands cleanly when clicked
    const secondFaqButton = page.locator('main button[aria-expanded]').nth(1);
    await secondFaqButton.scrollIntoViewIfNeeded();
    await secondFaqButton.click();
    await expect(secondFaqButton).toHaveAttribute('aria-expanded', 'true');
  });

  test('switches cleanly between English and Bangla and persists choice across full reload', async ({ page }) => {
    await page.goto('/');

    // Click Bangla button on hero switcher
    await page.getByRole('button', { name: 'বাংলা' }).first().click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.locator('html')).toHaveClass(/lang-bn/);
    await expect(page.locator('h1')).toContainText('সুন্দর দিনের জন্য জায়গা তৈরি করুন');

    // Navigate to Get App page and assert Bangla persistence without resetting localStorage
    await page.goto('/get-app');
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.locator('h1')).toContainText('STUDY CAKE');

    // Reload and confirm localStorage persistence keeps Bangla active
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.locator('html')).toHaveClass(/lang-bn/);

    // Switch back to English
    await page.getByRole('button', { name: 'EN' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toContainText(/Get STUDY CAKE for your device/i);
  });

  test('protects /app workspace routes and validates auth forms in both languages', async ({ page }) => {
    await page.goto('/app');
    await page.waitForURL(/\/auth\?mode=login/);

    // Signup form validation checks
    await page.goto('/auth?mode=signup');
    await page.fill('input[type="email"]', 'invalid-email');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('form')).toBeVisible();

    // Switch to Bangla on Auth page and verify H1 & tabs translate
    await page.getByRole('button', { name: 'বাংলা' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.locator('h1')).toContainText('শান্ত পড়াশোনার দিনের জন্য জায়গা তৈরি করুন');

    // Verify Forgot Password tab
    await page.getByRole('button', { name: 'পাসওয়ার্ড ভুলে গেছেন' }).click();
    await expect(page.locator('h2')).toContainText('পাসওয়ার্ড রিসেট করুন');
  });

  test('renders Get App platform installation guide and legal/documentation pages', async ({ page }) => {
    await page.goto('/get-app');
    await expect(page.locator('h1')).toContainText(/Get STUDY CAKE for your device/i);

    await page.getByRole('button', { name: 'Android' }).click();
    await expect(page.getByRole('heading', { name: /Android Application & PWA/i })).toBeVisible();

    await page.getByRole('button', { name: 'Windows' }).click();
    await expect(page.getByText(/Install on Windows \(Desktop PWA\)/i)).toBeVisible();

    for (const route of ['/privacy', '/terms', '/docs']) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
    }

    await page.goto('/contact');
    await page.fill('#contact-name', 'Test Student');
    await page.fill('#contact-email', 'student@example.com');
    await page.fill('#contact-msg', 'Verifying calm editorial contact form submission.');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('[role="status"]')).toBeVisible();
  });
});
