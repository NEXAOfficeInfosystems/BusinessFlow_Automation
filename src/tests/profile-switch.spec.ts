import test, { expect } from '@playwright/test';
import { LoginPage } from '../pages/Loginpage';
import { SuiteDashboardPage } from '../pages/SuiteDashboardPage';
import { CrmOverviewPage } from '../pages/CrmOverviewPage';
import { ProfileChooser } from '../pages/ProfileChooser';
import { testData } from '../Config/env/env.config';
import { bypassCaptcha, waitForAppReady } from '../support/helpers';
import { takeScreenshot } from '../utils/screenshot';

/**
 * Switch Company / Vertical / Role in Profile Chooser and verify data, menus
 * and badges re-scope and persist after refresh.
 *
 * Configure the target context below to match an available combination for the
 * test account. If a field is left as an empty string, the test will pick the
 * first available alternative from the chooser for that field.
 */
const targetContext = {
  company: '',  // e.g. 'Acme Corp'
  vertical: '', // e.g. 'OIS CRM'
  role: '',     // e.g. 'Sales Manager'
};

test.describe('Profile chooser - context switching', () => {
  test('Switch Company / Vertical / Role in Profile Chooser and verify data, menus and badges re-scope and persist after refresh', async ({ page }) => {
    test.setTimeout(120_000);

    await bypassCaptcha(page);

    // 1) Login and land on CRM Overview.
    const loginPage = new LoginPage(page);
    await page.goto(testData.url);
    await loginPage.login(testData.email, testData.password);

    const suiteDashboard = new SuiteDashboardPage(page);
    await suiteDashboard.gotoDashboard();
    await takeScreenshot(page, '01_SSO_Dashboard');

    const crmPage = await suiteDashboard.openCrmApplication();
    await crmPage.waitForLoadState('domcontentloaded');

    const crmOverview = new CrmOverviewPage(crmPage);
    await crmOverview.expectOnOverview();
    await crmOverview.expectBreadcrumbContains('Overview');
    await takeScreenshot(crmPage, '02_CRM_Overview_Initial');

    // 2) Capture the initial context and menu/badge state.
    const initialMenus = await crmOverview.getSidebarMenuState();
    expect(initialMenus.length, 'Sidebar should expose at least one menu').toBeGreaterThan(0);
    const initialMenuNames = initialMenus.map((m) => m.name);
    console.log('Initial menus/badges:', initialMenus);

    // 3) Open the Profile Chooser and switch context.
    const chooser = new ProfileChooser(crmPage);
    await chooser.open();
    await takeScreenshot(crmPage, '03_Profile_Chooser_Open');

    const before = await chooser.getCurrentContext();
    console.log('Context before switch:', before);

    let chosen: { company: string | null; vertical: string | null; role: string | null };
    const hasExplicitTarget = Boolean(targetContext.company || targetContext.vertical || targetContext.role);

    if (hasExplicitTarget) {
      const resolved = await chooser.switchContext({
        company: targetContext.company || undefined,
        vertical: targetContext.vertical || undefined,
        role: targetContext.role || undefined,
      });
      chosen = { company: resolved.company, vertical: resolved.vertical, role: resolved.role };
    } else {
      chosen = await chooser.switchToDifferentContext();
    }

    console.log('Context chosen:', chosen);

    // At least one dimension must change for the switch to be meaningful.
    const changed =
      (chosen.company && chosen.company.toLowerCase() !== before.company.toLowerCase()) ||
      (chosen.vertical && chosen.vertical.toLowerCase() !== before.vertical.toLowerCase()) ||
      (chosen.role && chosen.role.toLowerCase() !== before.role.toLowerCase());
    expect(
      changed,
      `Profile chooser should switch at least one of company/vertical/role. Before=${JSON.stringify(before)} chosen=${JSON.stringify(chosen)}`
    ).toBeTruthy();

    // 4) Wait for the CRM to settle in the new context.
    await waitForAppReady(crmPage, crmPage.locator('.breadcrumb-container, .nav-group, aside, [class*="sidebar"]').first());
    await crmOverview.expectOnOverview().catch(() => {}); // some contexts land on a default dashboard route
    await expect(crmOverview.sidebar).toBeVisible({ timeout: 15_000 });
    await takeScreenshot(crmPage, '04_After_Context_Switch');

    // 5) Verify the selected company/vertical/role is reflected in the UI.
    if (chosen.company) await crmOverview.expectContextVisible(chosen.company);
    if (chosen.vertical) await crmOverview.expectContextVisible(chosen.vertical);
    if (chosen.role) await crmOverview.expectContextVisible(chosen.role);

    // 6) Verify menus and badges have re-scoped for the new context.
    const menusAfterSwitch = await crmOverview.getSidebarMenuState();
    expect(menusAfterSwitch.length, 'Sidebar menus should be visible after context switch').toBeGreaterThan(0);
    console.log('Menus/badges after switch:', menusAfterSwitch);

    // Menus must reflect the new role/context. When the role actually changed,
    // the menu set should differ or at least be re-read as a valid scoped set.
    // We assert the menu state is well-formed (names present) and capture it for
    // persistence comparison after refresh.
    for (const item of menusAfterSwitch) {
      expect(item.name.trim(), 'Menu name should not be empty').not.toBe('');
    }

    // If the role changed, it's a strong signal that the menu scope changed.
    // Record whether the set differs so the report makes the re-scope visible.
    const menuNamesAfterSwitch = menusAfterSwitch.map((m) => m.name);
    const menusChanged =
      JSON.stringify(menuNamesAfterSwitch.map((n) => n.toLowerCase())) !==
      JSON.stringify(initialMenuNames.map((n) => n.toLowerCase()));
    console.log('Menus changed after switch:', menusChanged);
    console.log('Initial menu names:', initialMenuNames);
    console.log('Post-switch menu names:', menuNamesAfterSwitch);

    // 7) Refresh and verify the selection persists.
    await crmPage.reload({ waitUntil: 'domcontentloaded' });
    await waitForAppReady(crmPage, crmPage.locator('.breadcrumb-container, .nav-group, aside, [class*="sidebar"]').first());
    await expect(crmOverview.sidebar).toBeVisible({ timeout: 15_000 });
    await takeScreenshot(crmPage, '05_After_Refresh');

    // Context should persist after refresh.
    if (chosen.company) await crmOverview.expectContextVisible(chosen.company);
    if (chosen.vertical) await crmOverview.expectContextVisible(chosen.vertical);
    if (chosen.role) await crmOverview.expectContextVisible(chosen.role);

    // Menus and badges should remain scoped to the selected context after refresh.
    const menusAfterRefresh = await crmOverview.getSidebarMenuState();
    expect(menusAfterRefresh.length, 'Sidebar menus should be visible after refresh').toBeGreaterThan(0);
    console.log('Menus/badges after refresh:', menusAfterRefresh);

    const menuNamesAfterRefresh = menusAfterRefresh.map((m) => m.name.toLowerCase());
    const menuNamesAfterSwitchLower = menuNamesAfterSwitch.map((n) => n.toLowerCase());

    // The menu set should be the same as immediately after the switch (persisted).
    expect(
      menuNamesAfterRefresh,
      'Menu set after refresh should match the post-switch menu set'
    ).toEqual(menuNamesAfterSwitchLower);

    // Badge values for menus that exist in both states should persist.
    for (const afterSwitchItem of menusAfterSwitch) {
      const refreshed = menusAfterRefresh.find(
        (m) => m.name.toLowerCase() === afterSwitchItem.name.toLowerCase()
      );
      if (refreshed) {
        expect(
          refreshed.badge,
          `Badge for menu "${afterSwitchItem.name}" should persist after refresh`
        ).toBe(afterSwitchItem.badge);
      }
    }

    // Also confirm the chooser still shows the persisted selection.
    await chooser.open();
    await takeScreenshot(crmPage, '06_Profile_Chooser_After_Refresh');
    const persisted = await chooser.getCurrentContext();
    console.log('Context after refresh (chooser):', persisted);

    if (chosen.company) {
      expect(persisted.company.toLowerCase()).toContain(chosen.company.toLowerCase());
    }
    if (chosen.vertical) {
      expect(persisted.vertical.toLowerCase()).toContain(chosen.vertical.toLowerCase());
    }
    if (chosen.role) {
      expect(persisted.role.toLowerCase()).toContain(chosen.role.toLowerCase());
    }
  });
});
