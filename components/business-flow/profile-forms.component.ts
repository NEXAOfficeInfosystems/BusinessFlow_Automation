import { expect, type Locator, type Page } from '@playwright/test';
import { TemplateEditorComponent } from '@components/business-flow/template-editor.component';
import { escapeRegExp } from '@utils/helpers';

/**
 * Data for the fill() methods. Every field is optional: fields that are left out are not touched,
 * so the same types serve for adding and for editing a profile.
 */
export interface MailProfile {
  name?: string;
  authType?: 'SMTP Auth' | 'MSAL OAuth' | 'Graph API';
  // SMTP Auth
  smtpHost?: string;
  smtpPort?: number;
  smtpSsl?: boolean;
  requiresAuthentication?: boolean;
  password?: string;
  imapSsl?: boolean;
  // SMTP Auth and MSAL OAuth
  username?: string;
  imapHost?: string;
  imapPort?: number;
  // MSAL OAuth and Graph API
  tenantId?: string;
  clientId?: string;
  clientSecret?: string;
  mailbox?: string;
}

export interface AiProfile {
  name?: string;
  provider?: 'gemini' | 'openai' | 'azure' | 'claude' | 'custom';
  apiKey?: string;
  /** Every provider except gemini. */
  endpointUrl?: string;
  /** Every provider except azure. */
  model?: string;
  /** azure only. */
  deploymentName?: string;
  /** azure only. */
  apiVersion?: string;
  enableMcp?: boolean;
  // Only when MCP is enabled
  mcpCommand?: string;
  mcpArguments?: string;
  mcpEnvironmentVariables?: string;
}

export interface WhatsAppProfile {
  name?: string;
  provider?: 'Meta' | 'Twilio';
  displayPhoneNumber?: string;
  webhookUrl?: string;
  // Meta
  phoneNumberId?: string;
  metaApiVersion?: string;
  businessAccountId?: string;
  accessToken?: string;
  webhookVerifyToken?: string;
  // Twilio
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
}

export interface EmailTemplate {
  name?: string;
  subject?: string;
  /** Plain text; use EmailTemplateForm.editor for formatting, images and placeholders. */
  body?: string;
}

export interface PaymentProfile {
  name?: string;
  provider?: 'Stripe' | 'Telr';
  testMode?: boolean;
  stripeSecretKey?: string;
  telrStoreId?: string;
  telrAuthenticationKey?: string;
}

export interface DatabaseProfile {
  name?: string;
  server?: string;
  port?: number;
  databaseName?: string;
  authType?: 'SQL Auth' | 'Windows Auth' | 'Azure AD';
  // SQL Auth only
  username?: string;
  password?: string;
  connectTimeout?: number;
  queryTimeout?: number;
  encrypt?: boolean;
  trustServerCertificate?: boolean;
}

export interface NewsFeedProfile {
  name?: string;
  feedUrl?: string;
  feedType?: 'rss' | 'json';
  maxArticles?: number;
  apiKey?: string;
}

export interface TeamsProfile {
  name?: string;
  webhookUrl?: string;
}

/** What all add / edit / copy windows of the Configuration page have in common. */
export abstract class ProfileForm<T extends { name?: string }> {
  readonly root: Locator;
  /** "Add ..." or "Edit ...". */
  readonly title: Locator;
  readonly nameInput: Locator;
  /** "Add Profile", "Add Template" or "Save Changes"; disabled while the name is empty. */
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly closeIcon: Locator;

  constructor(protected readonly page: Page) {
    this.root = page.locator('.modal-dialog:not(.logs-modal-dialog)');
    this.title = this.root.locator('.modal-header').getByRole('heading');
    this.nameInput = this.field('Template / Profile Name');
    this.saveButton = this.root.locator('.modal-footer .btn-primary');
    this.cancelButton = this.root.locator('.modal-footer .btn-secondary');
    this.closeIcon = this.root.locator('.modal-header .close-btn');
  }

  abstract fill(profile: T): Promise<void>;

  /** Saves and waits for the window to close. It stays open when the server rejects the data. */
  async save(): Promise<void> {
    await this.saveButton.click();
    await expect(this.root).toBeHidden();
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click();
    await expect(this.root).toBeHidden();
  }

  /**
   * Checks the fields of the open window against `expected`, using the same keys as fill().
   * Saved secrets are never shown in the window, so leave them out.
   */
  async expectValues(expected: T): Promise<void> {
    for (const [key, value] of Object.entries(expected) as [string, unknown][]) {
      if (value === undefined) continue;
      if (key === 'authType') {
        await expect(this.authTypeButton(String(value))).toHaveClass(/\bactive\b/);
      } else if (typeof value === 'boolean') {
        await expect(this.fieldFor(key)).toBeChecked({ checked: value });
      } else {
        await expect(this.fieldFor(key)).toHaveValue(String(value));
      }
    }
  }

  /** The field that fill() uses for a key, e.g. "smtpPort" -> smtpPortInput. */
  private fieldFor(key: string): Locator {
    if (key === 'name') return this.nameInput;
    const members = this as unknown as Record<string, Locator | undefined>;
    const field = members[`${key}Input`] ?? members[`${key}Select`] ?? members[`${key}Checkbox`];
    if (!field) throw new Error(`${this.constructor.name} has no field for "${key}"`);
    return field;
  }

  /**
   * The input, list or checkbox under a label. The application does not link labels to their fields,
   * so getByLabel cannot be used. Only the start of the label is compared, because "*" or
   * "(leave blank to keep current)" may follow.
   */
  protected field(label: string, scope: Locator = this.root): Locator {
    return scope
      .locator('.form-group')
      .filter({
        has: this.page.locator('label', { hasText: new RegExp(`^\\s*${escapeRegExp(label)}`) }),
      })
      .locator('input, select, textarea');
  }

  /** A row of fields, found by a label in it; tells apart fields that share the same label. */
  protected rowWith(label: string): Locator {
    return this.root
      .locator('.form-row')
      .filter({ has: this.page.locator('label').getByText(label, { exact: true }) });
  }

  protected authTypeButton(name: string): Locator {
    return this.root.locator('.auth-type-btn').filter({ hasText: name });
  }

  protected async selectAuthType(name: string): Promise<void> {
    await this.authTypeButton(name).click();
    await expect(this.authTypeButton(name)).toHaveClass(/\bactive\b/);
  }

  protected async fillText(input: Locator, value: string | number | undefined): Promise<void> {
    if (value !== undefined) await input.fill(String(value));
  }

  protected async select(list: Locator, value: string | undefined): Promise<void> {
    if (value !== undefined) await list.selectOption(value);
  }

  protected async setChecked(checkbox: Locator, checked: boolean | undefined): Promise<void> {
    if (checked !== undefined) await checkbox.setChecked(checked);
  }
}

export class MailProfileForm extends ProfileForm<MailProfile> {
  private readonly smtpRow = this.rowWith('SMTP Host');
  private readonly imapRow = this.rowWith('IMAP Host');

  readonly smtpHostInput = this.field('SMTP Host');
  readonly smtpPortInput = this.field('Port', this.smtpRow);
  readonly smtpSslCheckbox = this.field('SSL', this.smtpRow);
  readonly usernameInput = this.field('Username');
  readonly requiresAuthenticationCheckbox = this.field('Requires Authentication');
  /** Hidden when "Requires Authentication" is off. */
  readonly passwordInput = this.field('Password');
  readonly imapHostInput = this.field('IMAP Host');
  readonly imapPortInput = this.field('Port', this.imapRow);
  readonly imapSslCheckbox = this.field('SSL', this.imapRow);
  readonly tenantIdInput = this.field('Tenant ID');
  readonly clientIdInput = this.field('Client ID');
  readonly clientSecretInput = this.field('Client Secret');
  readonly mailboxInput = this.field('Mailbox / From Address');

  authType(name: NonNullable<MailProfile['authType']>): Locator {
    return this.authTypeButton(name);
  }

  async fill(profile: MailProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    if (profile.authType) await this.selectAuthType(profile.authType);
    await this.fillText(this.smtpHostInput, profile.smtpHost);
    await this.fillText(this.smtpPortInput, profile.smtpPort);
    await this.setChecked(this.smtpSslCheckbox, profile.smtpSsl);
    await this.fillText(this.tenantIdInput, profile.tenantId);
    await this.fillText(this.clientIdInput, profile.clientId);
    await this.fillText(this.clientSecretInput, profile.clientSecret);
    await this.fillText(this.mailboxInput, profile.mailbox);
    await this.fillText(this.usernameInput, profile.username);
    await this.setChecked(this.requiresAuthenticationCheckbox, profile.requiresAuthentication);
    await this.fillText(this.passwordInput, profile.password);
    await this.fillText(this.imapHostInput, profile.imapHost);
    await this.fillText(this.imapPortInput, profile.imapPort);
    await this.setChecked(this.imapSslCheckbox, profile.imapSsl);
  }
}

export class AiProfileForm extends ProfileForm<AiProfile> {
  readonly providerSelect = this.field('AI Provider');
  /** Its label changes with the provider, e.g. "Gemini API Key". */
  readonly apiKeyInput = this.root.locator('input[type="password"]');
  readonly endpointUrlInput = this.field('Endpoint URL');
  readonly modelInput = this.field('Model');
  readonly deploymentNameInput = this.field('Deployment Name');
  readonly apiVersionInput = this.field('API Version');
  readonly enableMcpCheckbox = this.root.getByRole('checkbox');
  readonly mcpCommandInput = this.field('MCP Command');
  readonly mcpArgumentsInput = this.field('MCP Arguments');
  readonly mcpEnvironmentVariablesInput = this.field('MCP Environment Variables');

  async fill(profile: AiProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    // Selecting a provider resets the model and the endpoint, so it has to come before them.
    await this.select(this.providerSelect, profile.provider);
    await this.fillText(this.apiKeyInput, profile.apiKey);
    await this.fillText(this.endpointUrlInput, profile.endpointUrl);
    await this.fillText(this.modelInput, profile.model);
    await this.fillText(this.deploymentNameInput, profile.deploymentName);
    await this.fillText(this.apiVersionInput, profile.apiVersion);
    await this.setChecked(this.enableMcpCheckbox, profile.enableMcp);
    await this.fillText(this.mcpCommandInput, profile.mcpCommand);
    await this.fillText(this.mcpArgumentsInput, profile.mcpArguments);
    await this.fillText(this.mcpEnvironmentVariablesInput, profile.mcpEnvironmentVariables);
  }
}

export class WhatsAppProfileForm extends ProfileForm<WhatsAppProfile> {
  readonly providerSelect = this.field('WhatsApp API Provider');
  readonly displayPhoneNumberInput = this.field('Display Phone Number');
  readonly webhookUrlInput = this.field('Webhook URL Override');
  readonly phoneNumberIdInput = this.field('Phone Number ID');
  readonly metaApiVersionInput = this.field('Meta API Version');
  readonly businessAccountIdInput = this.field('WhatsApp Business Account ID');
  readonly accessTokenInput = this.field('Permanent Access Token');
  readonly webhookVerifyTokenInput = this.field('Webhook Verify Token');
  readonly accountSidInput = this.field('Account SID');
  readonly authTokenInput = this.field('Auth Token');
  readonly fromNumberInput = this.field('Twilio From Number');

  async fill(profile: WhatsAppProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    await this.select(this.providerSelect, profile.provider);
    await this.fillText(this.displayPhoneNumberInput, profile.displayPhoneNumber);
    await this.fillText(this.webhookUrlInput, profile.webhookUrl);
    await this.fillText(this.phoneNumberIdInput, profile.phoneNumberId);
    await this.fillText(this.metaApiVersionInput, profile.metaApiVersion);
    await this.fillText(this.businessAccountIdInput, profile.businessAccountId);
    await this.fillText(this.accessTokenInput, profile.accessToken);
    await this.fillText(this.webhookVerifyTokenInput, profile.webhookVerifyToken);
    await this.fillText(this.accountSidInput, profile.accountSid);
    await this.fillText(this.authTokenInput, profile.authToken);
    await this.fillText(this.fromNumberInput, profile.fromNumber);
  }
}

export class EmailTemplateForm extends ProfileForm<EmailTemplate> {
  readonly subjectInput = this.field('Email Subject');
  readonly editor = new TemplateEditorComponent(this.page);

  async fill(template: EmailTemplate): Promise<void> {
    await this.fillText(this.nameInput, template.name);
    await this.fillText(this.subjectInput, template.subject);
    if (template.body !== undefined) await this.editor.setText(template.body);
  }

  override async expectValues({ body, ...fields }: EmailTemplate): Promise<void> {
    await super.expectValues(fields);
    if (body === undefined) return;
    // Paragraph breaks are not kept the same way, so only the words are compared.
    const words = (text: string): string => text.replace(/\s+/g, ' ').trim();
    await expect.poll(async () => words(await this.editor.body.innerText())).toBe(words(body));
  }
}

export class PaymentProfileForm extends ProfileForm<PaymentProfile> {
  readonly providerSelect = this.field('Payment Provider');
  readonly testModeCheckbox = this.field('Test Mode');
  readonly stripeSecretKeyInput = this.field('Stripe Secret Key');
  readonly telrStoreIdInput = this.field('Store ID');
  readonly telrAuthenticationKeyInput = this.field('Authentication Key');

  async fill(profile: PaymentProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    await this.select(this.providerSelect, profile.provider);
    await this.setChecked(this.testModeCheckbox, profile.testMode);
    await this.fillText(this.stripeSecretKeyInput, profile.stripeSecretKey);
    await this.fillText(this.telrStoreIdInput, profile.telrStoreId);
    await this.fillText(this.telrAuthenticationKeyInput, profile.telrAuthenticationKey);
  }
}

export class DatabaseProfileForm extends ProfileForm<DatabaseProfile> {
  readonly serverInput = this.field('Server / Host');
  readonly portInput = this.field('Port');
  readonly databaseNameInput = this.field('Database Name');
  readonly usernameInput = this.field('Username');
  readonly passwordInput = this.field('Password');
  readonly connectTimeoutInput = this.field('Connect Timeout');
  readonly queryTimeoutInput = this.field('Query Timeout');
  readonly encryptCheckbox = this.field('Encrypt Connection');
  readonly trustServerCertificateCheckbox = this.field('Trust Server Certificate');

  authType(name: NonNullable<DatabaseProfile['authType']>): Locator {
    return this.authTypeButton(name);
  }

  async fill(profile: DatabaseProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    await this.fillText(this.serverInput, profile.server);
    await this.fillText(this.portInput, profile.port);
    await this.fillText(this.databaseNameInput, profile.databaseName);
    if (profile.authType) await this.selectAuthType(profile.authType);
    await this.fillText(this.usernameInput, profile.username);
    await this.fillText(this.passwordInput, profile.password);
    await this.fillText(this.connectTimeoutInput, profile.connectTimeout);
    await this.fillText(this.queryTimeoutInput, profile.queryTimeout);
    await this.setChecked(this.encryptCheckbox, profile.encrypt);
    await this.setChecked(this.trustServerCertificateCheckbox, profile.trustServerCertificate);
  }
}

export class NewsFeedProfileForm extends ProfileForm<NewsFeedProfile> {
  readonly feedUrlInput = this.field('News Feed URL');
  readonly feedTypeSelect = this.field('Feed Format Type');
  readonly maxArticlesInput = this.field('Max Articles to Fetch');
  readonly apiKeyInput = this.field('API Key / Access Token');

  async fill(profile: NewsFeedProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    await this.fillText(this.feedUrlInput, profile.feedUrl);
    await this.select(this.feedTypeSelect, profile.feedType);
    await this.fillText(this.maxArticlesInput, profile.maxArticles);
    await this.fillText(this.apiKeyInput, profile.apiKey);
  }
}

export class TeamsProfileForm extends ProfileForm<TeamsProfile> {
  readonly webhookUrlInput = this.field('Teams Channel Webhook URL');
  /** Tests the URL before saving; the result opens in the connection test log window. */
  readonly testWebhookButton = this.root.getByRole('button', { name: 'Test Webhook Connection' });

  async fill(profile: TeamsProfile): Promise<void> {
    await this.fillText(this.nameInput, profile.name);
    await this.fillText(this.webhookUrlInput, profile.webhookUrl);
  }
}
