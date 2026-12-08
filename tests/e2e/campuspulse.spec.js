/**
 * Playwright E2E, Responsive Regression & Axe Accessibility Suite for CampusPulse.
 * Emulates prefers-reduced-motion: reduce for deterministic DOM assertions.
 */

import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({ reducedMotion: 'reduce' });

const VIEWPORT_WIDTHS = [320, 360, 375, 390, 412, 480, 600, 768, 1024, 1440];

test.describe('CampusPulse Role Switch, Sidebar Parity & Micro-Interactions', () => {
  test('rapid role toggling settles cleanly on latest state, nav items, data-role, and h1 focus', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await page.click('#role-admin-btn');
    await page.click('#role-student-btn');
    await page.click('#role-admin-btn');
    await page.click('#role-student-btn');
    await page.click('#role-admin-btn');

    await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
    await expect(page.locator('#role-admin-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#admin-mode-badge')).toHaveAttribute('aria-hidden', 'false');

    const visibleNavLabels = await page.locator('.nav-tab:not([hidden]) .nav-label-full').allTextContents();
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

    await page.setViewportSize({ width: 360, height: 800 });
    await page.click('#role-student-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'student');
    await expect(page.locator('#panel-grievance h1')).toBeFocused();

    const overflowMobile = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowMobile).toBe(false);
  });

  test('brand-to-role-switch gap is identical (<=1px) in Student and Admin mode and ADMIN MODE is hidden from AT in student mode', async ({ page }) => {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 360, height: 800 }
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/');
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      const measureGap = async () =>
        page.evaluate(() => {
          const brand = document.querySelector('.brand-row')?.getBoundingClientRect();
          const role = document.querySelector('.role-switch')?.getBoundingClientRect();
          const topBar = document.querySelector('.sidebar-top')?.getBoundingClientRect();
          const badge = document.getElementById('admin-mode-badge');
          const subtitle = document.querySelector('.brand-subtitle');
          const badgeStyle = badge ? getComputedStyle(badge) : null;
          return {
            verticalGap: (role?.top || 0) - (brand?.bottom || 0),
            horizontalGap: (role?.left || 0) - (brand?.right || 0),
            roleTopY: role?.top || 0,
            topBarHeight: topBar?.height || 0,
            badgeVisibility: badgeStyle?.visibility,
            badgeAriaHidden: badge?.getAttribute('aria-hidden'),
            subtitleAriaHidden: subtitle?.getAttribute('aria-hidden')
          };
        });

      await expect(page.locator('#admin-mode-badge')).toBeHidden();
      const studentMetrics = await measureGap();
      expect(studentMetrics.badgeVisibility).toBe('hidden');
      expect(studentMetrics.badgeAriaHidden).toBe('true');
      expect(studentMetrics.subtitleAriaHidden).toBe('false');

      await page.click('#role-admin-btn');
      await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
      await expect(page.locator('#admin-mode-badge')).toBeVisible();
      const adminMetrics = await measureGap();

      expect(adminMetrics.badgeVisibility).toBe('visible');
      expect(adminMetrics.badgeAriaHidden).toBe('false');
      expect(adminMetrics.subtitleAriaHidden).toBe('true');
      if (vp.width >= 1024) {
        expect(Math.abs(studentMetrics.verticalGap - adminMetrics.verticalGap)).toBeLessThanOrEqual(1);
      } else {
        expect(Math.abs(studentMetrics.roleTopY - adminMetrics.roleTopY)).toBeLessThanOrEqual(1);
        expect(Math.abs(studentMetrics.topBarHeight - adminMetrics.topBarHeight)).toBeLessThanOrEqual(1);
      }
    }
  });

  test('micro-interactions items 1, 2, 3, and 7 assert final DOM states and ARIA attributes', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const initialOpenText = await page.locator('#panel-grievance .kpi-value').nth(1).textContent();
    expect(Number(initialOpenText?.trim())).toBeGreaterThan(0);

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

    await page.click('#role-admin-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
    const firstCard = page.locator('.queue-card').first();
    await firstCard.locator('select[name="status"]').selectOption('In Progress');
    await firstCard.locator('input[name="adminNote"]').fill('Technician dispatched');
    await firstCard.locator('button[type="submit"]').click();
    await expect(firstCard).toContainText('In Progress');
    await expect(firstCard.locator('input[name="adminNote"]')).toHaveValue('Technician dispatched');

    await page.click('#tab-calendar');
    await page.click('#cal-publish-btn');
    const toast = page.locator('#toast-region [role="status"]');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Published');
    await toast.locator('.toast-close').press('Enter');
    await expect(toast).toHaveCount(0);
  });
});

test.describe('Security, Validation, Fallback & Cross-Module Sync Flows', () => {
  test('complaint containing <script>alert(1)</script> renders as plain text with no dialog', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.route('**/api/ai', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          category: 'IT & Wi-Fi',
          urgency: 3,
          sentiment: 'Neutral',
          reason: 'Safe classification.',
          source: 'fallback'
        })
      });
    });

    const xssPayload = 'Bug <script>alert(1)</script> check';
    await page.fill('#grv-title', xssPayload);
    await page.selectOption('#grv-location', 'Nilgiri Hostel - Block A');
    await page.fill('#grv-description', 'Testing XSS neutralization with <script>alert(1)</script> inside body.');
    await page.click('#grv-submit-btn');

    await expect(page.locator('#panel-grievance')).toContainText(xssPayload);
    expect(dialogs).toEqual([]);
    const scriptCount = await page.locator('#panel-grievance script').count();
    expect(scriptCount).toBe(0);
  });

  test('empty complaint shows validation error without adding a ticket', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const beforeCount = await page.locator('#panel-grievance .ticket-card').count();
    await page.click('#grv-submit-btn');

    const formError = page.locator('#grv-form-error');
    await expect(formError).toBeVisible();
    await expect(formError).toContainText('between 4 and 160 characters');

    const afterCount = await page.locator('#panel-grievance .ticket-card').count();
    expect(afterCount).toBe(beforeCount);
  });

  test('admin publishes a new exam and it appears in the student planner', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await page.click('#role-admin-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
    await page.click('#tab-calendar');
    await expect(page.locator('#cal-event-form')).toBeVisible();

    const futureDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await page.fill('#cal-code', 'CS499');
    await page.fill('#cal-name', 'Distributed Systems');
    await page.fill('#cal-class', 'B.Tech CSE Sem 5');
    await page.fill('#cal-date', futureDate);
    await page.selectOption('#cal-type', 'exam');
    await page.click('#cal-event-form button[type="submit"]');

    await expect(page.locator('#panel-calendar')).toContainText('CS499');
    await page.click('#cal-publish-btn');
    await expect(page.locator('#toast-region [role="status"]')).toContainText('Published');

    await page.click('#role-student-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'student');
    await page.click('#tab-planner');
    await expect(page.locator('#panel-planner')).toContainText('CS499');
    await expect(page.locator('#panel-planner')).toContainText('Distributed Systems');
  });

  test('AI shows the fallback state when /api/ai returns 500', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await page.route('**/api/ai', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Internal server error.' })
      });
    });

    await page.fill('#grv-title', 'Water cooler leak on Block A second floor');
    await page.selectOption('#grv-location', 'Nilgiri Hostel - Block A');
    await page.fill('#grv-description', 'Drinking water cooler pipe leaking steadily outside room 205.');
    await page.click('#grv-submit-btn');

    const banner = page.locator('#panel-grievance .panel-highlight[role="status"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Classifier: Rule Fallback');
  });

  test('focus moves to h1[tabindex="-1"] and aria-live announces on every module and role change', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const announcer = page.locator('#live-announcer');

    // Student module changes
    for (const [tabId, panelId, expectedText] of [
      ['#tab-planner', '#panel-planner', 'Study Plan'],
      ['#tab-attendance', '#panel-attendance', 'Attendance'],
      ['#tab-analytics', '#panel-analytics', 'Analytics'],
      ['#tab-grievance', '#panel-grievance', 'Grievances']
    ]) {
      await page.click(tabId);
      const h1 = page.locator(`${panelId} h1`);
      await expect(h1).toHaveAttribute('tabindex', '-1');
      await expect(h1).toBeFocused();
      await expect(announcer).toContainText(expectedText);
    }

    // Role change -> Admin
    await page.click('#role-admin-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
    await expect(page.locator('#panel-grievance h1')).toHaveAttribute('tabindex', '-1');
    await expect(page.locator('#panel-grievance h1')).toBeFocused();
    await expect(announcer).toContainText('Switched to Admin View');

    // Admin module changes
    for (const [tabId, panelId, expectedText] of [
      ['#tab-calendar', '#panel-calendar', 'Academic Calendar'],
      ['#tab-admin-attendance', '#panel-admin-attendance', 'Attendance Overview'],
      ['#tab-analytics', '#panel-analytics', 'Analytics']
    ]) {
      await page.click(tabId);
      const h1 = page.locator(`${panelId} h1`);
      await expect(h1).toHaveAttribute('tabindex', '-1');
      await expect(h1).toBeFocused();
      await expect(announcer).toContainText(expectedText);
    }

    // Role change -> Student
    await page.click('#role-student-btn');
    await expect(page.locator('html')).toHaveAttribute('data-role', 'student');
    await expect(page.locator('#panel-grievance h1')).toBeFocused();
    await expect(announcer).toContainText('Switched to Student View');
  });
});

test.describe('Responsive Layout Regression Matrix (Both Roles, All Modules)', () => {
  test('all viewports 320-1440px, landscape 667x375, and 200% zoom pass width, overflow, targets, and stacked tables', async ({ page }) => {
    await page.goto('/');

    for (const role of ['student', 'admin']) {
      if (role === 'admin') {
        await page.click('#role-admin-btn');
        await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
      }

      const tabs = role === 'student'
        ? ['#tab-grievance', '#tab-planner', '#tab-attendance', '#tab-analytics']
        : ['#tab-grievance', '#tab-calendar', '#tab-admin-attendance', '#tab-analytics'];

      for (const tabSelector of tabs) {
        await page.click(tabSelector);
        await expect(page.locator(tabSelector)).toHaveAttribute('aria-current', 'page');

        for (const w of VIEWPORT_WIDTHS) {
          await page.setViewportSize({ width: w, height: 800 });

          const check = await page.evaluate(() => {
            const doc = document.documentElement;
            const main = document.getElementById('main-content');
            const panel = document.querySelector('.module-panel:not([hidden])');
            const h1 = panel?.querySelector('h1');
            const topBar = document.querySelector('.sidebar-top');
            const roleSwitch = document.querySelector('.role-switch');
            const navTabs = document.querySelector('.nav-tabs');
            const adminBadge = document.getElementById('admin-mode-badge');

            const mainRect = main?.getBoundingClientRect();
            const h1Rect = h1?.getBoundingClientRect();
            const h1LineHeight = h1 ? parseFloat(getComputedStyle(h1).lineHeight) || 28 : 28;
            const h1Lines = h1Rect ? Math.round(h1Rect.height / h1LineHeight) : 1;

            // Check interactive touch targets on <640px
            const smallTargets = [];
            if (window.innerWidth < 640 && panel) {
              const interactive = panel.querySelectorAll('button, a, input, select, textarea');
              for (const el of interactive) {
                const r = el.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                if (r.height < 43.5 || r.width < 43.5) {
                  smallTargets.push(`${el.tagName}.${el.className}:${Math.round(r.width)}x${Math.round(r.height)}`);
                }
              }
            }

            // Check stacked cards under 768px
            let tableDisplayOk = true;
            if (window.innerWidth < 768 && panel) {
              const tables = panel.querySelectorAll('.responsive-table');
              for (const t of tables) {
                if (t.closest('[hidden]')) continue;
                const tr = t.querySelector('tbody tr');
                if (tr && getComputedStyle(tr).display !== 'block') {
                  tableDisplayOk = false;
                }
              }
            }

            return {
              scrollWidth: doc.scrollWidth,
              innerWidth: window.innerWidth,
              mainWidth: mainRect?.width || 0,
              h1Width: h1Rect?.width || 0,
              h1Lines,
              topBarVisible: Boolean(topBar && topBar.getBoundingClientRect().height > 0),
              roleSwitchVisible: Boolean(roleSwitch && roleSwitch.getBoundingClientRect().width > 0),
              navVisible: Boolean(navTabs && navTabs.getBoundingClientRect().height > 0),
              adminBadgeVisible: adminBadge ? getComputedStyle(adminBadge).visibility : 'none',
              smallTargets,
              tableDisplayOk
            };
          });

          expect(check.scrollWidth, `${role} ${tabSelector} w=${w} horizontal scroll`).toBeLessThanOrEqual(check.innerWidth);
          if (w < 1024) {
            expect(check.mainWidth, `${role} ${tabSelector} w=${w} mainWidth`).toBeGreaterThanOrEqual(w - 10);
            expect(check.topBarVisible).toBe(true);
            expect(check.roleSwitchVisible).toBe(true);
            expect(check.navVisible).toBe(true);
            if (role === 'admin') expect(check.adminBadgeVisible).toBe('visible');
          } else {
            expect(check.mainWidth, `${role} ${tabSelector} w=${w} mainWidth`).toBeGreaterThanOrEqual(w - 280);
          }

          if (w === 360) {
            expect(check.h1Width).toBeGreaterThanOrEqual(check.mainWidth * 0.6);
            expect(check.h1Lines).toBeLessThanOrEqual(3);
          }
          expect(check.smallTargets, `${role} ${tabSelector} w=${w} small targets`).toEqual([]);
          expect(check.tableDisplayOk, `${role} ${tabSelector} w=${w} stacked table`).toBe(true);
        }

        // Scroll to bottom at 360x740 and confirm bottom bar does not cover footer / last interactive element
        await page.setViewportSize({ width: 360, height: 740 });
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const bottomOverlap = await page.evaluate(() => {
          const navRect = document.querySelector('.nav-tabs')?.getBoundingClientRect();
          const footerRect = document.querySelector('.footer')?.getBoundingClientRect();
          return {
            navTop: navRect?.top || 9999,
            footerBottom: footerRect?.bottom || 0
          };
        });
        expect(bottomOverlap.footerBottom).toBeLessThanOrEqual(bottomOverlap.navTop + 2);
      }
    }

    // Landscape 667x375 check
    await page.setViewportSize({ width: 667, height: 375 });
    const landscapeOk = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
      topH: document.querySelector('.sidebar-top')?.getBoundingClientRect().height || 0
    }));
    expect(landscapeOk.sw).toBeLessThanOrEqual(landscapeOk.iw);
    expect(landscapeOk.topH).toBeLessThan(90);

    // 200% text zoom simulation at 720px (equivalent to 1440px zoomed 200%)
    await page.setViewportSize({ width: 720, height: 600 });
    const zoomOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(zoomOverflow).toBe(false);
  });

  for (const vp of [
    { label: '360px', width: 360, height: 800 },
    { label: '1440px', width: 1440, height: 900 }
  ]) {
    test(`axe-core reports zero accessibility violations at ${vp.label} in both roles on every module`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      for (const role of ['student', 'admin']) {
        if (role === 'admin') {
          await page.click('#role-admin-btn');
          await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
        }

        const tabs = role === 'student'
          ? ['#tab-grievance', '#tab-planner', '#tab-attendance', '#tab-analytics']
          : ['#tab-grievance', '#tab-calendar', '#tab-admin-attendance', '#tab-analytics'];

        for (const tab of tabs) {
          await page.click(tab);
          await expect(page.locator(tab)).toHaveAttribute('aria-current', 'page');
          const results = await new AxeBuilder({ page }).analyze();
          expect(results.violations, `Axe violations at ${vp.label} in ${role} ${tab}`).toEqual([]);
        }
      }
    });
  }
});
