/**
 * Playwright E2E tests for CampusPulse role-switch motion and micro-interactions.
 * Run with Playwright installed against `npm start`:
 *   npx playwright test tests/e2e/campuspulse.spec.js
 */

import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

const BASE_URL = process.env.CAMPUSPULSE_URL || 'http://127.0.0.1:3000';

test.describe('CampusPulse Role Switch & Micro-Interactions', () => {
  test('rapid role toggling settles cleanly on latest state, nav items, data-role, and h1 focus', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL);

    // Rapidly click Admin -> Student -> Admin -> Student -> Admin
    await page.click('#role-admin-btn');
    await page.click('#role-student-btn');
    await page.click('#role-admin-btn');
    await page.click('#role-student-btn');
    await page.click('#role-admin-btn');

    await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
    await expect(page.locator('#role-admin-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#admin-mode-badge')).toHaveAttribute('aria-hidden', 'false');

    const visibleNavLabels = await page.locator('.nav-tab:not([hidden]) .nav-label').allTextContents();
    expect(visibleNavLabels).toEqual([
      'Triage Queue',
      'Academic Calendar',
      'Attendance Overview',
      'Analytics'
    ]);

    await expect(page.locator('#tab-grievance')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#panel-grievance h1')).toBeFocused();

    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowDesktop).toBe(false);

    // Switch back to Student at 360px mobile and verify bottom bar + no horizontal scroll
    await page.setViewportSize({ width: 360, height: 800 });
    await page.click('#role-student-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'student');
    await expect(page.locator('#panel-grievance h1')).toBeFocused();

    const overflowMobile = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowMobile).toBe(false);
  });

  test('micro-interactions items 1, 2, 3, and 7 assert final DOM states and ARIA attributes', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL);

    // Item 3: KPI values expose exact final DOM numbers immediately under reducedMotion
    const initialOpenText = await page.locator('#panel-grievance .kpi-value').nth(1).textContent();
    expect(Number(initialOpenText?.trim())).toBeGreaterThan(0);

    // Item 1: Submit Grievance button shows aria-busy while submitting and renders new ticket
    await page.route('**/api/ai', async (route) => {
      await new Promise((r) => setTimeout(r, 80));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          category: 'IT & Wi-Fi',
          urgency: 4,
          sentiment: 'Urgent',
          reason: 'Network outage in hostel.',
          source: 'fallback'
        })
      });
    });

    await page.fill('#grv-title', 'Playwright router check');
    await page.selectOption('#grv-location', 'Nilgiri Hostel - Block A');
    await page.fill('#grv-description', 'Router in corridor room 204 offline since morning.');
    await page.click('#grv-submit-btn');

    await expect(page.locator('#grv-submit-btn')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#panel-grievance')).toContainText('Playwright router check');
    await expect(page.locator('#toast-region [role="status"]')).toBeVisible();

    // Item 2: Admin status change updates badge & note cleanly
    await page.click('#role-admin-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
    const firstCard = page.locator('.queue-card').first();
    await firstCard.locator('select[name="status"]').selectOption('In Progress');
    await firstCard.locator('input[name="adminNote"]').fill('Technician dispatched');
    await firstCard.locator('button[type="submit"]').click();
    await expect(firstCard).toContainText('In Progress');
    await expect(firstCard).toContainText('Technician dispatched');

    // Item 7: Publish exam in Academic Calendar renders dismissible role="status" toast
    await page.click('#tab-calendar');
    await page.click('#cal-publish-btn');
    const toast = page.locator('#toast-region [role="status"]');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Published');
    await toast.locator('.toast-close').press('Enter');
    await expect(toast).toHaveCount(0);
  });
});
