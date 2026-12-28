import { describe, expect, it } from 'vitest';
import type { UpdateInfo, UpdateStatus } from '../api/types';
import {
  dismissStorageKey,
  isUpdateComplete,
  lastLines,
  readDismissedVersion,
  shouldShowBanner,
  updateBlocker,
  updatePhase,
  versionLabel,
  writeDismissedVersion,
} from './updates';

const status = (over: Partial<UpdateStatus> = {}): UpdateStatus => ({
  id: null,
  state: 'idle',
  step: null,
  message: null,
  from_version: null,
  to_version: null,
  started_at: null,
  finished_at: null,
  rolled_back: false,
  ...over,
});

const info = (over: Partial<UpdateInfo> = {}): UpdateInfo => ({
  current: { version: '1.0.0', commit: null },
  updater_mode: 'agent',
  latest: { version: '1.1.0', url: null, published_at: null, notes: '' },
  update_available: true,
  check_error: null,
  checked_at: null,
  agent: { alive: true, last_seen: null },
  in_progress: false,
  pending_request: null,
  status: status(),
  log: [],
  ...over,
});

describe('updateBlocker', () => {
  it('allows the update only with an agent, a newer release, a live agent and nothing running', () => {
    expect(updateBlocker(info())).toBeNull();
    expect(updateBlocker(info({ updater_mode: 'none' }))).toBe('disabled');
    expect(updateBlocker(info({ latest: null, update_available: false }))).toBe('unknown-latest');
    expect(updateBlocker(info({ update_available: false }))).toBe('up-to-date');
    expect(updateBlocker(info({ in_progress: true }))).toBe('in-progress');
    expect(updateBlocker(info({ agent: { alive: false, last_seen: null } }))).toBe('agent-offline');
    expect(updateBlocker(info({ agent: null }))).toBe('agent-offline');
  });
});

describe('updatePhase and isUpdateComplete', () => {
  it('follows the request started here until the agent reports on it', () => {
    expect(updatePhase(info(), 'r1')).toBe('waiting');
    expect(updatePhase(info({ status: status({ id: 'old', state: 'ok' }) }), 'r1')).toBe('waiting');
    expect(updatePhase(info({ status: status({ id: 'r1', state: 'running' }) }), 'r1')).toBe('running');
    expect(updatePhase(info({ status: status({ id: 'r1', state: 'failed' }) }), 'r1')).toBe('failed');
    expect(updatePhase(info({ status: status({ id: 'r1', state: 'ok' }) }), 'r1')).toBe('ok');
  });

  it('without a request id only reports what is happening now, never an old result', () => {
    expect(updatePhase(info({ status: status({ id: 'old', state: 'ok' }) }), null)).toBeNull();
    expect(updatePhase(info({ status: status({ id: 'old', state: 'failed' }) }), null)).toBeNull();
    expect(updatePhase(info({ in_progress: true, status: status({ id: 'x', state: 'running' }) }), null)).toBe('running');
    expect(
      updatePhase(info({ in_progress: true, pending_request: { id: 'p', target_version: '1.1.0', from_version: null, requested_by: null, requested_at: null } }), null),
    ).toBe('waiting');
  });

  it('is complete when the agent says ok and the new version answers', () => {
    const ok = status({ id: 'r1', state: 'ok', to_version: '1.1.0' });
    expect(isUpdateComplete(info({ status: ok }), 'r1')).toBe(false);
    expect(isUpdateComplete(info({ status: ok, current: { version: '1.1.0', commit: null } }), 'r1')).toBe(true);
    expect(isUpdateComplete(info({ status: ok, current: { version: '1.1.0', commit: null } }), 'other')).toBe(false);
    expect(isUpdateComplete(info({ status: status({ id: 'r1', state: 'running' }) }), 'r1')).toBe(false);
  });
});

describe('banner dismissal', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it('is remembered per user and per version', () => {
    const storage = memory();
    expect(readDismissedVersion(storage, 1)).toBeNull();
    writeDismissedVersion(storage, 1, '1.1.0');
    expect(readDismissedVersion(storage, 1)).toBe('1.1.0');
    expect(readDismissedVersion(storage, 2)).toBeNull();
    expect(dismissStorageKey(1)).not.toBe(dismissStorageKey(2));
  });

  it('shows the banner only for a newer version not yet dismissed', () => {
    expect(shouldShowBanner(info(), null)).toBe(true);
    expect(shouldShowBanner(info(), '1.1.0')).toBe(false);
    expect(shouldShowBanner(info(), '1.0.5')).toBe(true);
    expect(shouldShowBanner(info({ update_available: false }), null)).toBe(false);
    expect(shouldShowBanner(null, null)).toBe(false);
  });

  it('survives an unavailable storage', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readDismissedVersion(broken, 1)).toBeNull();
    expect(() => writeDismissedVersion(broken, 1, '1.1.0')).not.toThrow();
  });
});

describe('small helpers', () => {
  it('formats versions and trims the log', () => {
    expect(versionLabel('1.2.3')).toBe('v1.2.3');
    expect(versionLabel('unknown')).toBe('unknown');
    expect(lastLines(['a', '', '  ', 'b', 'c'], 2)).toEqual(['b', 'c']);
  });
});
