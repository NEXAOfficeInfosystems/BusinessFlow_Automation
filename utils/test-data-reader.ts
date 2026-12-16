import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';

const DATA_DIR = path.resolve(__dirname, '..', 'data', 'test-data');

/**
 * Reads data/test-data/<name>.json. An environment-specific file
 * data/test-data/<env>/<name>.json takes precedence when it exists.
 */
export function readTestData<T>(name: string): T {
  const candidates = [
    path.join(DATA_DIR, config.env, `${name}.json`),
    path.join(DATA_DIR, `${name}.json`),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) {
    throw new Error(`Test data "${name}" not found. Looked in:\n${candidates.join('\n')}`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as T;
}

export function testDataFile(relativePath: string): string {
  return path.join(DATA_DIR, relativePath);
}
