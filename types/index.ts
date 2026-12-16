/** Test accounts. Adding a role here requires <ROLE>_USERNAME and <ROLE>_PASSWORD in .env. */
export type Role = 'user';

export interface Credentials {
  username: string;
  password: string;
}

/** Shape of an environment file in data/environments/<env>.json */
export interface EnvironmentFile {
  name: string;
  baseUrl: string;
  apiBaseUrl: string;
  /** false for environments where tests must not create/modify/delete data (e.g. prod). */
  allowDestructive: boolean;
}
