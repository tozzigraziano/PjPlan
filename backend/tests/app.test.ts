import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('API skeleton', () => {
  const app = createApp();

  it('GET /api/v1/health returns { data, error } envelope with version info', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.error).toBeNull();
    expect(res.body.data.status).toBe('ok');
    expect(typeof res.body.data.version).toBe('string');
    expect(res.body.data.commit).toBeNull();
  });

  it('unknown routes return a 404 error envelope', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ data: null, error: { message: 'Resource not found', code: 'NOT_FOUND' } });
  });
});
