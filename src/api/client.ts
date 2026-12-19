import { env } from '../config/env';

export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status = 500,
    code = 'API_ERROR',
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function isMockMode(): boolean {
  return env.useMockApi;
}

type MockHandlersModule = typeof import('./mocks/handlers');
let mockHandlersPromise: Promise<MockHandlersModule['mockHandlers']> | null = null;

export function getMockHandlers(): Promise<MockHandlersModule['mockHandlers']> {
  if (!mockHandlersPromise) {
    mockHandlersPromise = import('./mocks/handlers').then((m) => m.mockHandlers);
  }
  return mockHandlersPromise;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: Record<string, string | number | boolean | string[] | undefined | null>;
}

function buildUrl(path: string, query?: ApiRequestOptions['query']): string {
  const base = env.apiBaseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${base}${cleanPath}`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) {
        if (value.length > 0) {
          url.searchParams.set(key, value.join(','));
        }
        return;
      }
      url.searchParams.set(key, String(value));
    });
  }

  return url.toString();
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { body, query, headers, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      credentials: 'include',
      ...rest,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Unable to reach Pano right now. Check your connection and try again.',
      0,
      'NETWORK_ERROR',
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const errObj =
      typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
    const nested =
      errObj && typeof errObj.error === 'object' && errObj.error !== null
        ? (errObj.error as Record<string, unknown>)
        : null;

    let detailMessage: string | null = null;
    if (errObj && 'detail' in errObj) {
      if (typeof errObj.detail === 'string') {
        detailMessage = errObj.detail;
      } else if (Array.isArray(errObj.detail) && errObj.detail.length > 0) {
        const first = errObj.detail[0] as Record<string, unknown>;
        if (first && typeof first.msg === 'string') {
          detailMessage = first.msg;
        }
      }
    }

    const message =
      (nested && typeof nested.message === 'string' ? nested.message : null) ||
      detailMessage ||
      (response.status >= 500
        ? 'Something went wrong on our side. Please try again in a moment.'
        : 'Unable to complete that request. Please try again.');
    const code =
      (nested && typeof nested.code === 'string' ? nested.code : null) || 'API_ERROR';
    const fieldErrors =
      nested && typeof nested.fieldErrors === 'object' && nested.fieldErrors !== null
        ? (nested.fieldErrors as Record<string, string>)
        : undefined;

    throw new ApiError(message, response.status, code, fieldErrors);
  }

  return data as T;
}
