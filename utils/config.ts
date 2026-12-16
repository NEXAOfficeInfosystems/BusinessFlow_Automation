import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { ConfigError } from './errors';
import type { Credentials, EnvironmentFile, Role } from '../types';

const ROOT = path.resolve(__dirname, '..');
const ENVIRONMENTS = ['dev', 'qa', 'uat', 'prod'] as const;
export type EnvName = (typeof ENVIRONMENTS)[number];

function resolveEnvName(): EnvName {
  const raw = (process.env.ENV || readEnvFromDotenv() || 'qa').toLowerCase();
  if (!(ENVIRONMENTS as readonly string[]).includes(raw)) {
    throw new ConfigError(`Unknown ENV "${raw}". Allowed values: ${ENVIRONMENTS.join(', ')}`);
  }
  return raw as EnvName;
}

/** Reads only ENV from .env, so that .env.<ENV> can be loaded before .env. */
function readEnvFromDotenv(): string | undefined {
  const file = path.join(ROOT, '.env');
  return fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)).ENV : undefined;
}

// dotenv never overrides variables that are already set, so the order of precedence is:
// real environment variables (e.g. CI secrets), then .env.<ENV>, then .env.
const envName = resolveEnvName();
dotenv.config({ path: path.join(ROOT, `.env.${envName}`) });
dotenv.config({ path: path.join(ROOT, '.env') });

function readEnvironmentFile(env: EnvName): EnvironmentFile {
  const file = path.join(ROOT, 'data', 'environments', `${env}.json`);
  if (!fs.existsSync(file)) {
    throw new ConfigError(`Environment file not found: ${file}`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as EnvironmentFile;
}

function toInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new ConfigError(`${name} must be a non-negative integer, received "${raw}"`);
  }
  return value;
}

function parseWorkers(raw: string | undefined): number | string | undefined {
  if (!raw) return undefined;
  return /^\d+$/.test(raw) ? Number(raw) : raw; // "50%" is valid for Playwright
}

const environment = readEnvironmentFile(envName);
const isCI = Boolean(process.env.CI);

// Headed runs wait 1000 ms between browser actions unless PW_SLOW_MO says otherwise.
// Stored in the environment because worker processes do not receive --headed.
if (process.argv.includes('--headed') && process.env.PW_SLOW_MO === undefined) {
  process.env.PW_SLOW_MO = '1000';
}
const slowMo = toInt('PW_SLOW_MO', 0);

export const config = {
  env: envName,
  isCI,
  // `||` (not `??`): CI systems pass unset variables as empty strings.
  baseUrl: process.env.BASE_URL || environment.baseUrl,
  apiBaseUrl: process.env.API_BASE_URL || environment.apiBaseUrl,
  allowDestructive: environment.allowDestructive,
  retries: toInt('RETRIES', isCI ? 2 : 0),
  workers: parseWorkers(process.env.WORKERS) ?? 1,
  slowMo,
  timeouts: {
    test: toInt('TEST_TIMEOUT', slowMo > 0 ? 180_000 : 60_000),
    expect: toInt('EXPECT_TIMEOUT', 10_000),
    action: toInt('ACTION_TIMEOUT', 15_000),
    navigation: toInt('NAVIGATION_TIMEOUT', 30_000),
    api: toInt('API_TIMEOUT', 15_000),
  },
} as const;

/**
 * Credentials are read lazily so that loading the config (e.g. for `--list`) never fails,
 * while any test that needs them fails immediately with a clear message.
 */
export function getCredentials(role: Role): Credentials {
  const prefix = role.toUpperCase();
  const username = process.env[`${prefix}_USERNAME`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!username || !password) {
    throw new ConfigError(
      `Missing credentials for role "${role}". Set ${prefix}_USERNAME and ${prefix}_PASSWORD ` +
        `in .env (local) or in your CI secret store.`,
    );
  }
  return { username, password };
}
