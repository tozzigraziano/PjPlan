import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client';
import { fileNameFromDisposition } from './download';

interface Call {
  url: string;
  auth: string | undefined;
}

/** Adapter finto: risponde come il backend (envelope { data, error }). */
function fakeBackend(options: { refreshOk: boolean; refreshDelay?: number }) {
  const calls: Call[] = [];
  let validToken = 'fresh-token';
  const respond = (config: InternalAxiosRequestConfig, status: number, body: unknown, headers: Record<string, string> = {}) => {
    const response = { data: body, status, statusText: String(status), headers, config };
    if (status >= 400) {
      const error = Object.assign(new Error(`HTTP ${status}`), { isAxiosError: true, config, response });
      return Promise.reject(error);
    }
    return Promise.resolve(response);
  };
  const adapter: AxiosAdapter = async (config) => {
    const auth = config.headers?.Authorization as string | undefined;
    calls.push({ url: config.url ?? '', auth });
    if (config.url === '/auth/refresh') {
      await new Promise((resolve) => setTimeout(resolve, options.refreshDelay ?? 10));
      if (!options.refreshOk) return respond(config, 401, { data: null, error: { code: 'INVALID_REFRESH_TOKEN', message: 'no' } });
      validToken = 'fresh-token';
      return respond(config, 200, { data: { access_token: validToken }, error: null });
    }
    if (config.url === '/auth/login') {
      return respond(config, 429, { data: null, error: { code: 'ACCOUNT_LOCKED', message: 'locked' } }, { 'retry-after': '120' });
    }
    if (auth !== `Bearer ${validToken}`) return respond(config, 401, { data: null, error: { code: 'INVALID_TOKEN', message: 'expired' } });
    return respond(config, 200, { data: { ok: config.url }, error: null });
  };
  return { adapter, calls };
}

function setup(refreshOk: boolean) {
  let token: string | null = 'expired-token';
  const onAuthFailure = vi.fn();
  const backend = fakeBackend({ refreshOk });
  const client = createApiClient({
    baseURL: '',
    getAccessToken: () => token,
    setAccessToken: (value) => {
      token = value;
    },
    onAuthFailure,
    adapter: backend.adapter,
  });
  return { client, backend, onAuthFailure, token: () => token };
}

describe('createApiClient', () => {
  it('refreshes once for concurrent 401s and retries every request with the new token', async () => {
    const { client, backend, onAuthFailure, token } = setup(true);
    const results = await Promise.all([client.get('/a'), client.get('/b'), client.post('/c', { x: 1 })]);
    expect(results).toEqual([{ ok: '/a' }, { ok: '/b' }, { ok: '/c' }]);
    expect(backend.calls.filter((call) => call.url === '/auth/refresh')).toHaveLength(1);
    expect(backend.calls.filter((call) => call.url !== '/auth/refresh' && call.auth === 'Bearer fresh-token')).toHaveLength(3);
    expect(token()).toBe('fresh-token');
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it('reports the auth failure (forced logout) when the refresh fails, without retry loops', async () => {
    const { client, backend, onAuthFailure } = setup(false);
    const outcomes = await Promise.allSettled([client.get('/a'), client.get('/b')]);
    expect(outcomes.every((outcome) => outcome.status === 'rejected')).toBe(true);
    const reason = (outcomes[0] as PromiseRejectedResult).reason;
    expect(reason).toBeInstanceOf(ApiError);
    expect(reason).toMatchObject({ status: 401, code: 'INVALID_TOKEN' });
    expect(backend.calls.filter((call) => call.url === '/auth/refresh')).toHaveLength(1);
    expect(backend.calls.filter((call) => call.url === '/a')).toHaveLength(1);
    expect(onAuthFailure).toHaveBeenCalled();
  });

  it('normalizes error envelopes including Retry-After, without refreshing on auth endpoints', async () => {
    const { client, backend } = setup(true);
    await expect(client.post('/auth/login', { email: 'x', password: 'y' })).rejects.toMatchObject({
      status: 429,
      code: 'ACCOUNT_LOCKED',
      retryAfter: 120,
    });
    expect(backend.calls.some((call) => call.url === '/auth/refresh')).toBe(false);
  });

  it('notifies successful writes (post/put/delete) but not reads or failures', async () => {
    const onMutation = vi.fn();
    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/fail') {
        const response = { data: { data: null, error: { code: 'CONFLICT', message: 'x' } }, status: 409, statusText: '409', headers: {}, config };
        throw Object.assign(new Error('HTTP 409'), { isAxiosError: true, config, response });
      }
      return { data: { data: {}, error: null }, status: 200, statusText: '200', headers: {}, config };
    };
    const client = createApiClient({ baseURL: '', getAccessToken: () => 't', setAccessToken: () => undefined, onAuthFailure: () => undefined, onMutation, adapter });
    await client.get('/projects');
    await client.post('/projects', {});
    await client.put('/projects/1', {});
    await client.del('/projects/1');
    await expect(client.post('/fail', {})).rejects.toBeInstanceOf(ApiError);
    expect(onMutation.mock.calls).toEqual([
      ['post', '/projects'],
      ['put', '/projects/1'],
      ['delete', '/projects/1'],
    ]);
  });

  it('rebuilds the error envelope when a blob download fails with a JSON error body', async () => {
    const adapter: AxiosAdapter = async (config) => {
      const body = new Blob([JSON.stringify({ data: null, error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } })], { type: 'application/json' });
      const response = { data: body, status: 403, statusText: '403', headers: {}, config };
      throw Object.assign(new Error('HTTP 403'), { isAxiosError: true, config, response });
    };
    const client = createApiClient({ baseURL: '', getAccessToken: () => 't', setAccessToken: () => undefined, onAuthFailure: () => undefined, adapter });
    await expect(client.http.get('/projects/1/export/pdf', { responseType: 'blob' })).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN', message: 'Insufficient permissions' });
  });
});

describe('fileNameFromDisposition', () => {
  it('reads the file name from Content-Disposition, with a fallback', () => {
    expect(fileNameFromDisposition('attachment; filename="project-3.pdf"', 'x.pdf')).toBe('project-3.pdf');
    expect(fileNameFromDisposition("attachment; filename*=UTF-8''report%20q1.pdf", 'x.pdf')).toBe('report q1.pdf');
    expect(fileNameFromDisposition(`attachment; filename="citt?.txt"; filename*=UTF-8''citt%C3%A0.txt`, 'x.txt')).toBe('città.txt');
    expect(fileNameFromDisposition(undefined, 'x.pdf')).toBe('x.pdf');
  });
});
