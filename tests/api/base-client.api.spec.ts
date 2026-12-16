import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { BaseApiClient, type ApiResult } from '@api/clients/index';
import { test, expect } from '@fixtures/base.fixture';
import { MASK } from '@utils/masker';
import { assertMatchesSchema } from '@utils/schema-validator';

/**
 * Checks the API layer itself against a local echo server, so it needs no environment or
 * credentials. Business Flow API specs belong next to this file, one per endpoint group.
 */
interface Echo {
  method: string;
  body: Record<string, string>;
}

class EchoClient extends BaseApiClient {
  echo(url: string, data: Record<string, string>): Promise<ApiResult<Echo>> {
    return this.post<Echo>(url, { data });
  }
}

test.describe('API client base', () => {
  let server: http.Server;
  let url: string;

  test.beforeAll(async () => {
    server = http.createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify({ method: request.method, body: JSON.parse(body) }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/echo`;
  });

  test.afterAll(() => {
    server.close();
  });

  test(
    'parses the response and masks secrets in the report',
    { tag: ['@smoke', '@api'] },
    async ({ anonApiContext }, testInfo) => {
      const payload = { name: 'demo', password: 'top-secret' };

      const result = await new EchoClient(anonApiContext).echo(url, payload);

      expect(result.status).toBe(200);
      expect(result.body).toEqual({ method: 'POST', body: payload });
      assertMatchesSchema(result.body, {
        type: 'object',
        required: ['method', 'body'],
        properties: { method: { type: 'string' }, body: { type: 'object' } },
      });

      const attached = testInfo.attachments.map((a) => a.body?.toString() ?? '').join('\n');
      expect(attached).toContain(MASK);
      expect(attached).not.toContain(payload.password);
    },
  );
});
