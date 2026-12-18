/**
 * Secrets of Configuration profiles (passwords, API keys, tokens, webhook URLs) are never stored in
 * test data: they are read from environment variables such as CONFIG_MAIL_ACCOUNTS_PASSWORD.
 */

/** e.g. CONFIG_MAIL_ACCOUNTS_PASSWORD for the "password" field of the "Mail Accounts" tab. */
export function secretVariable(tab: string, field: string): string {
  const tabPart = tab.replace(/\W+/g, '_');
  const fieldPart = field.replace(/[A-Z]/g, (letter) => `_${letter}`);
  return `CONFIG_${tabPart}_${fieldPart}`.toUpperCase();
}

export interface ProfileSecrets {
  /** The value of every secret field: the real one, or a placeholder when it is not set. */
  values: Record<string, string>;
  /** The variables that are not set. While any is missing, do not test the connection. */
  missing: string[];
}

/**
 * Reads the secrets of a tab. A missing one is replaced by a placeholder so that required fields
 * can still be saved; the connection must then not be tested, so that a real server never receives
 * a wrong password.
 */
export function readProfileSecrets(tab: string, fields: string[]): ProfileSecrets {
  const values: Record<string, string> = {};
  const missing: string[] = [];
  for (const field of fields) {
    const variable = secretVariable(tab, field);
    const value = process.env[variable];
    if (value) {
      values[field] = value;
    } else {
      values[field] =
        field === 'webhookUrl' ? 'https://teams.automation.invalid/webhook' : 'not-a-real-secret';
      missing.push(variable);
    }
  }
  return { values, missing };
}
