/**
 * Authenticated Full-Workspace & Offline-Reconnect E2E Suite.
 *
 * Requires verified test account credentials (`E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD`)
 * against Firebase Auth / Firebase Emulator Suite so zero fake auth bypasses exist in production code.
 */
import { expect, test } from '@playwright/test';

const HAS_E2E_AUTH = Boolean(process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD);

test.describe('Authenticated Workspace, Offline Reconnect Sync & Localization E2E', () => {
  test.skip(
    !HAS_E2E_AUTH,
    'Requires E2E_TEST_EMAIL and E2E_TEST_PASSWORD (verified account or Auth Emulator) to execute live authenticated flows.'
  );

  test('executes full student study workflow, offline queue recovery, and EN/BN switching', async ({
    page,
    context,
  }) => {
    await page.goto('/auth?mode=login');
    await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL!);
    await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD!);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL(/\/app/, { timeout: 20_000 });
    await expect(page.locator('h1')).toBeVisible();

    // Planner create + offline mutation + online recovery
    await page.goto('/app/planner');
    await page.fill('#task-title', 'Playwright Offline Task');

    await context.setOffline(true);
    await page.locator('form button[type="submit"]').last().click();
    await expect(page.getByText('Playwright Offline Task')).toBeVisible();

    await page.reload();
    await expect(page.getByText('Playwright Offline Task')).toBeVisible();

    await context.setOffline(false);
    await expect(page.locator('header')).toBeVisible();

    // Focus Lab session check
    await page.goto('/app/focus');
    await expect(page.locator('h1')).toContainText(/Focus Lab/i);

    // Private Wellbeing & Stress Studio checks
    await page.goto('/app/wellbeing');
    await expect(page.locator('h1')).toContainText(/Wellbeing/i);

    await page.goto('/app/stress');
    await expect(page.locator('h1')).toContainText(/Stress Management/i);

    // Workload, Habits, Revision, Analytics, Notifications
    for (const path of ['/app/workload', '/app/habits', '/app/revision', '/app/analytics', '/app/notifications']) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
    }

    // Live Bangla toggle inside workspace & reload persistence
    await page.getByRole('button', { name: 'বাংলা' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  });
});
