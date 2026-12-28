import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { loadEnv } from '../src/config/env';
import { getVersionInfo } from '../src/lib/version';

const baseEnv = { ...process.env, NODE_ENV: 'test' };
const root = path.resolve(__dirname, '..', '.test-db');
let dist: string;

beforeAll(() => {
  mkdirSync(root, { recursive: true });
  dist = mkdtempSync(path.join(root, 'frontend-'));
  mkdirSync(path.join(dist, 'assets'));
  writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>PjPlan</title>');
  writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log(1)');
  writeFileSync(path.join(dist, 'robots.txt'), 'User-agent: *');
});

afterAll(() => {
  rmSync(dist, { recursive: true, force: true });
});

describe('serve frontend (SERVE_FRONTEND=true)', () => {
  const build = () => createApp({ env: loadEnv({ ...baseEnv, SERVE_FRONTEND: 'true', FRONTEND_DIST: dist }) });

  it('serves index.html on / and on SPA routes without caching', async () => {
    const app = build();
    for (const url of ['/', '/projects/12/tasks', '/admin/settings']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.text).toContain('<title>PjPlan</title>');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('caches hashed assets for a long time and revalidates other files', async () => {
    const app = build();
    const asset = await request(app).get('/assets/app-abc123.js');
    expect(asset.status).toBe(200);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const robots = await request(app).get('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.headers['cache-control']).toBe('no-cache');
  });

  it('keeps unknown /api routes and missing files as JSON 404', async () => {
    const app = build();
    const notFound = { data: null, error: { message: 'Resource not found', code: 'NOT_FOUND' } };
    for (const url of ['/api/v1/does-not-exist', '/api/other', '/assets/missing.js', '/missing.png']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(404);
      expect(res.body, url).toEqual(notFound);
    }
    expect((await request(app).post('/projects/1')).status).toBe(404);
  });

  it('still serves the API', async () => {
    const res = await request(build()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it('fails fast when the build is missing', () => {
    const missing = path.join(dist, 'nope');
    expect(() => createApp({ env: loadEnv({ ...baseEnv, SERVE_FRONTEND: 'true', FRONTEND_DIST: missing }) })).toThrow(
      /index\.html/,
    );
  });
});

describe('frontend disabled by default', () => {
  it('does not serve / when SERVE_FRONTEND is not set', async () => {
    const env = loadEnv({ ...baseEnv, SERVE_FRONTEND: undefined, FRONTEND_DIST: dist });
    expect(env.SERVE_FRONTEND).toBe(false);
    expect((await request(createApp({ env })).get('/')).status).toBe(404);
  });
});

describe('TRUST_PROXY', () => {
  it.each([
    [undefined, false],
    ['false', false],
    ['true', true],
    ['2', 2],
    ['10.0.0.0/8', '10.0.0.0/8'],
  ])('parses %s', (value, expected) => {
    expect(loadEnv({ ...baseEnv, TRUST_PROXY: value }).TRUST_PROXY).toBe(expected);
  });

  it('is applied to the Express app setting', () => {
    expect(createApp({ env: loadEnv({ ...baseEnv, TRUST_PROXY: 'true' }) }).get('trust proxy')).toBe(true);
    expect(createApp({ env: loadEnv(baseEnv) }).get('trust proxy')).toBe(false);
  });
});

describe('getVersionInfo', () => {
  const packageVersion = (JSON.parse(readFileSync(path.resolve(__dirname, '../package.json'), 'utf8')) as { version: string })
    .version;

  it('falls back to the backend package.json version and a null commit', () => {
    expect(getVersionInfo({})).toEqual({ version: packageVersion, commit: null });
    expect(getVersionInfo({ APP_VERSION: ' ', APP_COMMIT: '' })).toEqual({ version: packageVersion, commit: null });
  });

  it('prefers APP_VERSION and APP_COMMIT', () => {
    expect(getVersionInfo({ APP_VERSION: '1.2.3', APP_COMMIT: 'abc1234' })).toEqual({ version: '1.2.3', commit: 'abc1234' });
  });

  it('is exposed by the health endpoint', async () => {
    const env = loadEnv({ ...baseEnv, APP_VERSION: '9.9.9', APP_COMMIT: 'deadbee' });
    const original = { v: process.env.APP_VERSION, c: process.env.APP_COMMIT };
    process.env.APP_VERSION = '9.9.9';
    process.env.APP_COMMIT = 'deadbee';
    try {
      const res = await request(createApp({ env })).get('/api/v1/health');
      expect(res.body).toEqual({ data: { status: 'ok', version: '9.9.9', commit: 'deadbee' }, error: null });
    } finally {
      if (original.v === undefined) delete process.env.APP_VERSION;
      else process.env.APP_VERSION = original.v;
      if (original.c === undefined) delete process.env.APP_COMMIT;
      else process.env.APP_COMMIT = original.c;
    }
  });
});
