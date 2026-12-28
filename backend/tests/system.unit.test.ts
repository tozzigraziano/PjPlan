import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseChangelog, loadChangelog } from '../src/lib/changelog';
import { compareSemver, isNewerVersion, isSemver, versionFromTag } from '../src/lib/semver';
import {
  MAX_NOTES_LENGTH,
  UpdateChecker,
  type UpdateCheckError,
} from '../src/services/updateCheck';
import {
  cleanLine,
  getProgress,
  readAgent,
  readLogTail,
  readStatus,
  startUpdate,
} from '../src/services/updater';

describe('semver', () => {
  it('orders versions, prereleases included', () => {
    expect(compareSemver('1.2.3', '1.2.3')).toBe(0);
    expect(compareSemver('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('2.0.0', '10.0.0')).toBeLessThan(0);
    expect(compareSemver('1.0.0-rc.1', '1.0.0')).toBeLessThan(0);
    expect(compareSemver('1.0.0-rc.2', '1.0.0-rc.10')).toBeLessThan(0);
    expect(compareSemver('1.0.0-alpha', '1.0.0-alpha.1')).toBeLessThan(0);
  });

  it('validates versions and tags', () => {
    expect(isSemver('1.2.3')).toBe(true);
    expect(isSemver('1.2')).toBe(false);
    expect(isSemver('v1.2.3')).toBe(false);
    expect(versionFromTag('v1.2.3')).toBe('1.2.3');
    expect(versionFromTag('1.2.3')).toBeNull();
    expect(versionFromTag('vnext')).toBeNull();
    expect(isNewerVersion('1.2.4', '1.2.3')).toBe(true);
    expect(isNewerVersion('1.2.3', '1.2.3')).toBe(false);
    expect(isNewerVersion('1.2.3', 'unknown')).toBe(false);
  });
});

const CHANGELOG = `# Changelog

## [Unreleased]

### Aggiunto
- Non ancora rilasciato.

## [1.1.0] - 2027-01-15

### Aggiunto
- Prima voce.
- Voce su
  piu' righe.

### Corretto
- Un errore.

### Modificato

## [1.0.0] - 2026-12-28

### Rimosso
- Qualcosa.

### Note
- Altro.

## [bozza]

### Aggiunto
- Ignorata.

[Unreleased]: https://example.com/compare/v1.1.0...HEAD
[1.0.0]: https://example.com/releases/tag/v1.0.0
`;

describe('changelog parser', () => {
  it('parses versions, dates and sections, ignoring Unreleased and empty sections', () => {
    const entries = parseChangelog(CHANGELOG.replace(/\n/g, '\r\n'));
    expect(entries.map((entry) => entry.version)).toEqual(['1.1.0', '1.0.0']);
    expect(entries[0]).toEqual({
      version: '1.1.0',
      date: '2027-01-15',
      sections: [
        { type: 'added', title: 'Aggiunto', items: ['Prima voce.', "Voce su piu' righe."] },
        { type: 'fixed', title: 'Corretto', items: ['Un errore.'] },
      ],
    });
    expect(entries[1].sections.map((s) => s.type)).toEqual(['removed', 'other']);
  });

  it('tolerates missing and empty files', async () => {
    expect(parseChangelog('')).toEqual([]);
    expect(await loadChangelog(path.join(__dirname, 'does-not-exist.md'))).toEqual([]);
  });
});

function release(overrides: Record<string, unknown> = {}) {
  return {
    tag_name: 'v1.2.0',
    draft: false,
    prerelease: false,
    html_url: 'https://github.com/o/r/releases/tag/v1.2.0',
    published_at: '2027-01-01T10:00:00Z',
    body: '## Notes',
    ...overrides,
  };
}

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe('UpdateChecker', () => {
  let clock = 1_800_000_000_000;
  const now = () => clock;
  beforeEach(() => {
    clock = 1_800_000_000_000;
  });

  const checker = (fetchFn: typeof fetch, token?: string) =>
    new UpdateChecker({ repo: 'o/r', token, fetchFn, now });

  it('reads the latest release and sends the expected headers', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(release({ body: 'x'.repeat(MAX_NOTES_LENGTH + 5) })));
    const result = await checker(fetchFn as unknown as typeof fetch, 'secret').check();
    expect(result.check_error).toBeNull();
    expect(result.latest).toMatchObject({
      version: '1.2.0',
      url: 'https://github.com/o/r/releases/tag/v1.2.0',
      published_at: '2027-01-01T10:00:00Z',
    });
    expect(result.latest?.notes).toHaveLength(MAX_NOTES_LENGTH);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/repos/o/r/releases/latest');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer secret');
    expect(headers['User-Agent']).toBeTruthy();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('omits the token when not configured', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(release()));
    await checker(fetchFn as unknown as typeof fetch).check();
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it.each<[string, () => Response | Promise<Response>, UpdateCheckError]>([
    ['offline', () => Promise.reject(new TypeError('fetch failed')) as never, 'OFFLINE'],
    ['rate limited (403)', () => jsonResponse({}, 403), 'RATE_LIMITED'],
    ['private repository (404)', () => jsonResponse({}, 404), 'NOT_FOUND'],
    ['bad token (401)', () => jsonResponse({}, 401), 'UNAUTHORIZED'],
    ['server error', () => jsonResponse({}, 502), 'OFFLINE'],
    ['invalid JSON', () => new Response('not json', { status: 200 }), 'INVALID_RESPONSE'],
    ['unexpected tag', () => jsonResponse(release({ tag_name: 'nightly' })), 'INVALID_RESPONSE'],
  ])('reports %s without throwing', async (_name, respond, code) => {
    const result = await checker((async () => respond()) as unknown as typeof fetch).check();
    expect(result).toMatchObject({ latest: null, check_error: code });
  });

  it('ignores drafts and prereleases', async () => {
    for (const body of [release({ draft: true }), release({ prerelease: true })]) {
      const result = await checker((async () => jsonResponse(body)) as unknown as typeof fetch).check();
      expect(result).toMatchObject({ latest: null, check_error: null });
    }
  });

  it('caches successes for an hour, errors for five minutes, and throttles forced refreshes to 60 s', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(release()));
    const subject = checker(fetchFn as unknown as typeof fetch);
    await subject.check();
    await subject.check();
    expect(fetchFn).toHaveBeenCalledTimes(1);

    clock += 30_000;
    await subject.check(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    clock += 31_000;
    await subject.check(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);

    clock += 59 * 60_000;
    await subject.check();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    clock += 2 * 60_000;
    await subject.check();
    expect(fetchFn).toHaveBeenCalledTimes(3);

    const failing = vi.fn(async () => jsonResponse({}, 500));
    const errors = checker(failing as unknown as typeof fetch);
    await errors.check();
    clock += 4 * 60_000;
    await errors.check();
    expect(failing).toHaveBeenCalledTimes(1);
    clock += 2 * 60_000;
    await errors.check();
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it('shares a single request between concurrent checks', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(release()));
    const subject = checker(fetchFn as unknown as typeof fetch);
    await Promise.all([subject.check(), subject.check(true), subject.check()]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

const ROOT = path.resolve(__dirname, '..', '.test-db', 'updater-unit');
let counter = 0;
async function freshDir(): Promise<string> {
  counter += 1;
  const dir = path.join(ROOT, String(counter));
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  return dir;
}
afterAll(() => rm(ROOT, { recursive: true, force: true }));

describe('updater protocol files', () => {
  const NOW = Date.parse('2027-01-01T12:00:00Z');

  it('treats missing files as idle/no agent and corrupt ones as unknown', async () => {
    const dir = await freshDir();
    expect(await readStatus(dir)).toMatchObject({ state: 'idle', id: null });
    expect(await readAgent(dir, NOW)).toBeNull();
    expect(await readLogTail(dir)).toEqual([]);
    expect((await getProgress(dir, NOW)).inProgress).toBe(false);

    await writeFile(path.join(dir, 'status.json'), '{ not json');
    await writeFile(path.join(dir, 'agent.json'), '[]');
    await writeFile(path.join(dir, 'request.json'), '\u0000\u0000');
    expect(await readStatus(dir)).toMatchObject({ state: 'unknown' });
    expect(await readAgent(dir, NOW)).toBeNull();
    expect((await getProgress(dir, NOW)).inProgress).toBe(false);

    await writeFile(path.join(dir, 'status.json'), JSON.stringify({ state: 'exploded' }));
    expect((await readStatus(dir)).state).toBe('unknown');
  });

  it('reads the status written by the agent', async () => {
    const dir = await freshDir();
    await writeFile(
      path.join(dir, 'status.json'),
      JSON.stringify({
        id: 'abc',
        state: 'failed',
        step: 'rollback',
        message: 'Health check failed',
        from_version: '1.0.0',
        to_version: '1.1.0',
        started_at: '2027-01-01T11:59:00Z',
        finished_at: '2027-01-01T11:59:50Z',
        rolled_back: true,
      }),
    );
    expect(await readStatus(dir)).toEqual({
      id: 'abc',
      state: 'failed',
      step: 'rollback',
      message: 'Health check failed',
      from_version: '1.0.0',
      to_version: '1.1.0',
      started_at: '2027-01-01T11:59:00Z',
      finished_at: '2027-01-01T11:59:50Z',
      rolled_back: true,
    });
  });

  it('considers the agent alive only with a recent heartbeat', async () => {
    const dir = await freshDir();
    const write = (lastSeen: string) =>
      writeFile(path.join(dir, 'agent.json'), JSON.stringify({ last_seen: lastSeen, agent_version: '1', platform: 'linux' }));
    await write('2027-01-01T11:59:30Z');
    expect(await readAgent(dir, NOW)).toMatchObject({ alive: true, platform: 'linux' });
    await write('2027-01-01T11:58:00Z');
    expect(await readAgent(dir, NOW)).toMatchObject({ alive: false });
    await write('garbage');
    expect(await readAgent(dir, NOW)).toMatchObject({ alive: false, last_seen: null });
  });

  it('returns the last 50 log lines without control characters', async () => {
    const dir = await freshDir();
    const lines = Array.from({ length: 80 }, (_, i) => `line ${i}`);
    lines[79] = '\u001b[31mred\u001b[0m\u0007 text\ttab';
    await writeFile(path.join(dir, 'update.log'), lines.join('\r\n'));
    const tail = await readLogTail(dir);
    expect(tail).toHaveLength(50);
    expect(tail[0]).toBe('line 30');
    expect(tail[49]).toBe('red text tab');
    expect(cleanLine('a\u0000b')).toBe('ab');
  });

  it('writes the request atomically, records the history and allows one update at a time', async () => {
    const dir = await freshDir();
    const agent = { last_seen: new Date(NOW).toISOString(), agent_version: '1', platform: 'linux' };
    const input = { dir, targetVersion: '1.1.0', fromVersion: '1.0.0', requestedBy: 'admin@test.local', now: () => NOW };

    await expect(startUpdate(input)).rejects.toMatchObject({ status: 409, code: 'UPDATER_UNAVAILABLE' });

    await writeFile(path.join(dir, 'agent.json'), JSON.stringify(agent));
    const results = await Promise.allSettled([startUpdate(input), startUpdate(input), startUpdate(input)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const failed of results.filter((r) => r.status === 'rejected')) {
      expect((failed as PromiseRejectedResult).reason).toMatchObject({ status: 409, code: 'UPDATE_IN_PROGRESS' });
    }

    const request = JSON.parse(await readFile(path.join(dir, 'request.json'), 'utf8')) as Record<string, string>;
    expect(request).toMatchObject({
      target_version: '1.1.0',
      from_version: '1.0.0',
      requested_by: 'admin@test.local',
      requested_at: new Date(NOW).toISOString(),
    });
    expect(request.id).toMatch(/^[0-9a-f-]{36}$/);
    const history = (await readFile(path.join(dir, 'history.jsonl'), 'utf8')).trim().split('\n');
    expect(history).toHaveLength(1);
    expect(JSON.parse(history[0])).toMatchObject({ event: 'requested', id: request.id, to_version: '1.1.0' });

    // la richiesta e' stata presa in carico: finche' lo stato e' running resta bloccato, poi si puo' ripartire
    await rm(path.join(dir, 'request.json'));
    await writeFile(
      path.join(dir, 'status.json'),
      JSON.stringify({ id: request.id, state: 'running', step: 'pull', started_at: new Date(NOW - 5000).toISOString() }),
    );
    await expect(startUpdate(input)).rejects.toMatchObject({ code: 'UPDATE_IN_PROGRESS' });
    await writeFile(path.join(dir, 'status.json'), JSON.stringify({ id: request.id, state: 'ok', step: 'done' }));
    await expect(startUpdate(input)).resolves.toMatchObject({ target_version: '1.1.0' });
  });

  it('does not stay blocked by an abandoned request', async () => {
    const dir = await freshDir();
    await writeFile(
      path.join(dir, 'request.json'),
      JSON.stringify({ id: 'old', target_version: '1.1.0', requested_at: new Date(NOW - 30 * 60_000).toISOString() }),
    );
    expect((await getProgress(dir, NOW)).inProgress).toBe(false);
  });
});
