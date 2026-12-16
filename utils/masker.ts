const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|credential/i;
const BEARER = /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi;
export const MASK = '***MASKED***';

/**
 * Returns a deep copy of `value` where sensitive keys (password, token, authorization, cookie...)
 * are replaced by MASK and Bearer tokens embedded in strings are redacted.
 * Used by the logger and by every API request/response attached to a report.
 */
export function maskSensitive(value: unknown, key?: string): unknown {
  if (key && SENSITIVE_KEY.test(key)) return MASK;
  if (typeof value === 'string') return value.replace(BEARER, `$1${MASK}`);
  if (Array.isArray(value)) return value.map((item) => maskSensitive(item));
  if (value instanceof Error)
    return { name: value.name, message: value.message, stack: value.stack };
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, maskSensitive(v, k)]),
    );
  }
  return value;
}
