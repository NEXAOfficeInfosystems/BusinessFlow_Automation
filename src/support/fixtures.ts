import { test as base, expect } from '@playwright/test';
import { LoginPage } from '../pages/Loginpage';
import { DashboardPage } from '../pages/Dashboardpage';
import { AccountsPage } from '../pages/Accountspage';
import { SuiteDashboardPage } from '../pages/SuiteDashboardPage';
import { CrmOverviewPage } from '../pages/CrmOverviewPage';
import { ProfileChooser } from '../pages/ProfileChooser';

/**
 * Page-object fixtures shared by every test.
 * Import { test, expect } from '../support/fixtures' to get the page
 * objects injected automatically on Chrome, Edge and Safari projects.
 */
export type PageFixtures = {
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  accountsPage: AccountsPage;
  suiteDashboardPage: SuiteDashboardPage;
  crmOverviewPage: CrmOverviewPage;
  profileChooser: ProfileChooser;
};

export const test = base.extend<PageFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },
  accountsPage: async ({ page }, use) => {
    await use(new AccountsPage(page));
  },
  suiteDashboardPage: async ({ page }, use) => {
    await use(new SuiteDashboardPage(page));
  },
  crmOverviewPage: async ({ page }, use) => {
    await use(new CrmOverviewPage(page));
  },
  profileChooser: async ({ page }, use) => {
    await use(new ProfileChooser(page));
  },
});

export { expect };
