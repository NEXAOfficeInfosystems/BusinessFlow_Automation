import Ajv, { type AnySchema } from 'ajv';

const ajv = new Ajv({ allErrors: true, strict: true });

/** Throws a readable error listing every violation when `data` does not match `schema`. */
export function assertMatchesSchema(data: unknown, schema: AnySchema, label = 'response'): void {
  const validate = ajv.compile(schema);
  if (!validate(data)) {
    throw new Error(
      `${label} failed JSON schema validation:\n${ajv.errorsText(validate.errors, { separator: '\n' })}`,
    );
  }
}
