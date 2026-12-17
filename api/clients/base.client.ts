import { test, type APIRequestContext, type APIResponse } from '@playwright/test';
import { getLogger } from '@utils/logger';
import { maskSensitive } from '@utils/masker';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  data?: unknown;
}

export interface ApiResult<T> {
  response: APIResponse;
  status: number;
  body: T;
}

const log = getLogger('ApiClient');

/**
 * Thin typed wrapper over APIRequestContext. It adds exactly three things Playwright does not:
 * parsed bodies, structured (masked) logging, and a masked request/response attachment in the
 * report. Everything else (auth headers, baseURL, timeouts) is configured on the context.
 */
export abstract class BaseApiClient {
  constructor(protected readonly request: APIRequestContext) {}

  protected get<T>(url: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.send<T>('GET', url, options);
  }
  protected post<T>(url: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.send<T>('POST', url, options);
  }
  protected put<T>(url: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.send<T>('PUT', url, options);
  }
  protected patch<T>(url: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.send<T>('PATCH', url, options);
  }
  protected delete<T>(url: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.send<T>('DELETE', url, options);
  }

  private async send<T>(
    method: HttpMethod,
    url: string,
    options: RequestOptions = {},
  ): Promise<ApiResult<T>> {
    const response = await this.request.fetch(url, {
      method,
      headers: options.headers,
      params: options.params,
      data: options.data,
    });
    const body = parseBody(await response.text());
    await this.record(method, url, options, response.status(), body);
    return { response, status: response.status(), body: body as T };
  }

  private async record(
    method: HttpMethod,
    url: string,
    options: RequestOptions,
    status: number,
    body: unknown,
  ): Promise<void> {
    const entry = maskSensitive({
      method,
      url,
      status,
      requestHeaders: options.headers,
      query: options.params,
      requestBody: options.data,
      responseBody: body,
    });
    log.debug(`${method} ${url} -> ${status}`, { entry });
    try {
      await test.info().attach(`API ${method} ${url} -> ${status}`, {
        body: JSON.stringify(entry, null, 2),
        contentType: 'application/json',
      });
    } catch {
      // Not running inside a test (e.g. a worker fixture): logging above is enough.
    }
  }
}

function parseBody(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
