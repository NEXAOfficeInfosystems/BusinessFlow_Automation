import { randomUUID } from 'node:crypto';

/** Collision-free name for test data, safe across parallel workers and re-runs. */
export function uniqueName(prefix = 'auto'): string {
  return `${prefix}-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
}
