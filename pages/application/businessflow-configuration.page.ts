import { expect, type Locator } from '@playwright/test';
import {
  ConnectionTestLogsComponent,
  WebhookLogsComponent,
} from '@components/business-flow/log-windows.component';
import { ProfileCardComponent } from '@components/business-flow/profile-card.component';
import {
  AiProfileForm,
  DatabaseProfileForm,
  EmailTemplateForm,
  MailProfileForm,
  NewsFeedProfileForm,
  PaymentProfileForm,
  TeamsProfileForm,
  WhatsAppProfileForm,
  type AiProfile,
  type DatabaseProfile,
  type EmailTemplate,
  type MailProfile,
  type NewsFeedProfile,
  type PaymentProfile,
  type ProfileForm,
  type TeamsProfile,
  type WhatsAppProfile,
} from '@components/business-flow/profile-forms.component';
import { BusinessFlowBasePage } from '@pages/base/businessflow-base.page';
import { settledTexts } from '@utils/wait';

/** The data that belongs to each tab, so addProfile('AI Models', ...) only accepts an AiProfile. */
export interface ProfileData {
  'Mail Accounts': MailProfile;
  'AI Models': AiProfile;
  'WhatsApp Profiles': WhatsAppProfile;
  'Email Templates': EmailTemplate;
  'Payment Gateways': PaymentProfile;
  'Database Connections': DatabaseProfile;
  'News Feed Profiles': NewsFeedProfile;
  'MS Teams': TeamsProfile;
}

/** The form that belongs to each tab, so openAddForm('AI Models') returns an AiProfileForm. */
export interface ProfileForms {
  'Mail Accounts': MailProfileForm;
  'AI Models': AiProfileForm;
  'WhatsApp Profiles': WhatsAppProfileForm;
  'Email Templates': EmailTemplateForm;
  'Payment Gateways': PaymentProfileForm;
  'Database Connections': DatabaseProfileForm;
  'News Feed Profiles': NewsFeedProfileForm;
  'MS Teams': TeamsProfileForm;
}

export type ProfileTab = keyof ProfileForms;
/** Email templates have no connection to test. */
export type TestableTab = Exclude<ProfileTab, 'Email Templates'>;
export type ConfigurationTab = ProfileTab | 'System Settings';
/** News Feed and MS Teams profiles cannot be copied. */
export type CopyableTab = Exclude<ProfileTab, 'News Feed Profiles' | 'MS Teams'>;

/**
 * Business Flow configuration: one tab per kind of profile, plus the system settings. Which tabs
 * are shown depends on the user's permissions; MS Teams and System Settings are always there.
 */
export class BusinessFlowConfigurationPage extends BusinessFlowBasePage {
  protected readonly menu = 'Configuration';
  protected readonly title = 'Settings';

  private readonly root = this.page.locator('app-settings');

  readonly heading = this.root.getByRole('heading', { level: 1, name: 'Settings' });
  /** Title of the open tab, e.g. "Mail Account Profiles". */
  readonly sectionTitle = this.root.locator('.settings-content').getByRole('heading', { level: 2 });
  readonly addButton = this.root.locator('.section-header .btn-primary');
  readonly profileCards = this.root.locator('.profile-card');
  readonly emptyState = this.root.locator('.settings-content .empty-state');

  readonly logRetentionInput = this.root.locator('.settings-content input[type="number"]');
  readonly saveSystemSettingsButton = this.root.getByRole('button', {
    name: 'Save System Settings',
  });

  /** Opens after testing an AI or MS Teams profile. */
  readonly testLogs = new ConnectionTestLogsComponent(this.page);
  readonly webhookLogs = new WebhookLogsComponent(this.page);

  private readonly loadingIndicator = this.root.locator('.settings-content .loading-state');

  private readonly forms: ProfileForms = {
    'Mail Accounts': new MailProfileForm(this.page),
    'AI Models': new AiProfileForm(this.page),
    'WhatsApp Profiles': new WhatsAppProfileForm(this.page),
    'Email Templates': new EmailTemplateForm(this.page),
    'Payment Gateways': new PaymentProfileForm(this.page),
    'Database Connections': new DatabaseProfileForm(this.page),
    'News Feed Profiles': new NewsFeedProfileForm(this.page),
    'MS Teams': new TeamsProfileForm(this.page),
  };

  tab(name: ConfigurationTab): Locator {
    return this.root.locator('.settings-tabs').getByRole('button', { name });
  }

  /** The card of a profile or template on the open tab, by its exact name. */
  profile(name: string): ProfileCardComponent {
    const heading = this.page.getByRole('heading', { name, exact: true });
    return new ProfileCardComponent(this.page, this.profileCards.filter({ has: heading }));
  }

  async openTab(name: ConfigurationTab): Promise<void> {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveClass(/\bactive\b/);
    await expect(this.loadingIndicator).toBeHidden();
  }

  /**
   * Waits until a profile tab shows its list: at least one card, or the empty message. The loading
   * indicator can appear only after openTab has checked it, so that check alone is not enough.
   */
  async waitForProfileList(): Promise<void> {
    await expect(this.profileCards.first().or(this.emptyState)).toBeVisible();
  }

  /**
   * Cleanup: opens the tab and deletes the profile if it is listed. Waits for the list first:
   * deciding before it has loaded would find nothing and leave the profile behind.
   */
  async deleteProfileIfPresent(tab: ProfileTab, name: string): Promise<void> {
    await this.openTab(tab);
    await this.waitForProfileList();
    await this.profile(name).deleteIfPresent(5_000);
  }

  /** Names of the profiles on the open tab, sorted. */
  async profileNames(): Promise<string[]> {
    const names = await this.profileCards
      .locator('.profile-info')
      .getByRole('heading')
      .allInnerTexts();
    return names.map((name) => name.trim()).sort();
  }

  /**
   * Opens a profile tab and returns its profile names once the list has settled: a tab can show its
   * empty message for a moment before the profiles arrive, so the list must read the same twice,
   * a second apart.
   */
  async settledProfileNames(tab: ProfileTab): Promise<string[]> {
    await this.openTab(tab);
    await this.waitForProfileList();
    const names = await settledTexts(
      this.profileCards.locator('.profile-info').getByRole('heading'),
      {
        what: `The ${tab} list`,
      },
    );
    return names.sort();
  }

  /** Opens the tab and its "Add" window. Continue with fill() and save() on the returned form. */
  async openAddForm<T extends ProfileTab>(tab: T): Promise<ProfileForms[T]> {
    await this.openTab(tab);
    await this.addButton.click();
    return this.openedForm(tab, /^Add /);
  }

  /** Secrets are empty in the "Edit" window; leaving them empty keeps the saved ones. */
  async openEditForm<T extends ProfileTab>(tab: T, profileName: string): Promise<ProfileForms[T]> {
    await this.openTab(tab);
    await this.profile(profileName).editButton.click();
    return this.openedForm(tab, /^Edit /);
  }

  /** Opens an "Add" window filled with a copy, named "<name> - Copy". Secrets are not copied. */
  async openCopyForm<T extends CopyableTab>(tab: T, profileName: string): Promise<ProfileForms[T]> {
    await this.openTab(tab);
    await this.profile(profileName).copyButton.click();
    return this.openedForm(tab, /^Add /);
  }

  /** Creates a profile on the tab and waits until its card is shown. */
  async addProfile<T extends ProfileTab>(
    tab: T,
    data: ProfileData[T] & { name: string },
  ): Promise<ProfileCardComponent> {
    await this.openAddForm(tab);
    return this.fillAndSave(tab, data, data.name);
  }

  /** Changes only the given fields of a profile; pass `name` to rename it. */
  async updateProfile<T extends ProfileTab>(
    tab: T,
    profileName: string,
    changes: ProfileData[T],
  ): Promise<ProfileCardComponent> {
    await this.openEditForm(tab, profileName);
    return this.fillAndSave(tab, changes, changes.name ?? profileName);
  }

  /**
   * Runs the connection test of a saved profile and returns the result shown on its card. With a
   * working MS Teams profile this posts a message to the channel.
   */
  async testConnection(tab: TestableTab, profileName: string): Promise<string> {
    await this.openTab(tab);
    const result = await this.profile(profileName).testConnection();
    // These two tabs also open a log window, which covers the page until it is closed.
    if (tab === 'AI Models' || tab === 'MS Teams') await this.testLogs.close();
    return result;
  }

  /**
   * Opens the Edit window of a profile, checks the given fields and closes it without saving.
   * Saved secrets are never shown in the window, so leave them out.
   */
  async expectProfileSaved<T extends ProfileTab>(
    tab: T,
    profileName: string,
    expected: ProfileData[T],
  ): Promise<void> {
    const forms: { [K in ProfileTab]: ProfileForm<ProfileData[K]> } = this.forms;
    await this.openEditForm(tab, profileName);
    try {
      await forms[tab].expectValues(expected);
    } finally {
      await forms[tab].cancel();
    }
  }

  async deleteProfile(tab: ProfileTab, profileName: string): Promise<void> {
    await this.openTab(tab);
    await this.profile(profileName).delete();
  }

  async openWebhookLogs(whatsAppProfileName: string): Promise<WebhookLogsComponent> {
    await this.openTab('WhatsApp Profiles');
    await this.profile(whatsAppProfileName).viewLogsButton.click();
    await this.webhookLogs.waitUntilLoaded();
    return this.webhookLogs;
  }

  /** Sets how many days logs are kept (1-365). This applies to the whole environment. */
  async saveLogRetention(days: number): Promise<void> {
    await this.openTab('System Settings');
    await this.logRetentionInput.fill(String(days));
    await this.saveSystemSettingsButton.click();
    await this.dialog.accept('Success');
  }

  private async fillAndSave<T extends ProfileTab>(
    tab: T,
    data: ProfileData[T],
    savedName: string,
  ): Promise<ProfileCardComponent> {
    const forms: { [K in ProfileTab]: ProfileForm<ProfileData[K]> } = this.forms;
    await forms[tab].fill(data);
    await forms[tab].save();
    const card = this.profile(savedName);
    await expect(card.root).toBeVisible();
    return card;
  }

  private async openedForm<T extends ProfileTab>(tab: T, title: RegExp): Promise<ProfileForms[T]> {
    const form = this.forms[tab];
    await expect(form.title).toHaveText(title);
    return form;
  }
}
