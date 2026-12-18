import type { Page } from '@playwright/test';
import { BusinessFlowAuditLogPage } from '@pages/application/businessflow-auditlog.page';
import { BusinessFlowConfigurationPage } from '@pages/application/businessflow-configuration.page';
import { BusinessFlowDashboardPage } from '@pages/application/businessflow-dashboard.page';
import { BusinessFlowRecycleBinPage } from '@pages/application/businessflow-recyclebin.page';
import { BusinessFlowWorkflowPage } from '@pages/application/businessflow-workflow.page';
import { LoginPage } from '@pages/application/suite-login.page';
import { SuiteDashboardPage } from '@pages/application/suite-dashboard.page';

/**
 * Registry of the suite page objects bound to ONE browser page. Fixtures hand tests a single `app`,
 * so adding a page means touching only this class.
 */
export class AppPages {
  readonly login: LoginPage;
  readonly suiteDashboard: SuiteDashboardPage;

  constructor(public readonly page: Page) {
    this.login = new LoginPage(page);
    this.suiteDashboard = new SuiteDashboardPage(page);
  }
}

/** Registry of the Business Flow page objects. Bind it to the Business Flow tab, not the suite tab. */
export class BusinessFlowPages {
  readonly dashboard: BusinessFlowDashboardPage;
  readonly workflow: BusinessFlowWorkflowPage;
  readonly configuration: BusinessFlowConfigurationPage;
  readonly auditLog: BusinessFlowAuditLogPage;
  readonly recycleBin: BusinessFlowRecycleBinPage;

  constructor(public readonly page: Page) {
    this.dashboard = new BusinessFlowDashboardPage(page);
    this.workflow = new BusinessFlowWorkflowPage(page);
    this.configuration = new BusinessFlowConfigurationPage(page);
    this.auditLog = new BusinessFlowAuditLogPage(page);
    this.recycleBin = new BusinessFlowRecycleBinPage(page);
  }
}
