// Controllo dell'ultima release pubblicata su GitHub: timeout, cache in memoria, nessuna eccezione verso i chiamanti.
import { logger } from '../lib/logger';
import { isPrerelease, versionFromTag } from '../lib/semver';

export type UpdateCheckError = 'OFFLINE' | 'RATE_LIMITED' | 'NOT_FOUND' | 'UNAUTHORIZED' | 'INVALID_RESPONSE';

export interface LatestRelease {
  version: string;
  url: string | null;
  published_at: string | null;
  notes: string;
}

export interface UpdateCheckResult {
  latest: LatestRelease | null;
  check_error: UpdateCheckError | null;
  checked_at: string | null;
}

export interface UpdateCheckerOptions {
  repo: string;
  token?: string;
  fetchFn?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

export const SUCCESS_TTL_MS = 60 * 60_000;
export const ERROR_TTL_MS = 5 * 60_000;
export const MIN_REFRESH_INTERVAL_MS = 60_000;
export const MAX_NOTES_LENGTH = 20_000;

export class UpdateChecker {
  private cached: { result: UpdateCheckResult; at: number; ttl: number } | null = null;
  private inFlight: Promise<UpdateCheckResult> | null = null;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  private readonly timeoutMs: number;

  constructor(private readonly options: UpdateCheckerOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 5000;
  }

  /**
   * Restituisce l'esito del controllo, dalla cache se ancora valida (1 h; 5 min se era un errore).
   * Con `force` rifa' la richiesta, ma non piu' di una volta ogni 60 secondi.
   */
  async check(force = false): Promise<UpdateCheckResult> {
    const cached = this.cached;
    if (cached) {
      const age = this.now() - cached.at;
      if (age < (force ? MIN_REFRESH_INTERVAL_MS : cached.ttl)) return cached.result;
    }
    this.inFlight ??= this.fetchLatest().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async fetchLatest(): Promise<UpdateCheckResult> {
    const checkedAt = new Date(this.now()).toISOString();
    const fail = (check_error: UpdateCheckError): UpdateCheckResult => ({ latest: null, check_error, checked_at: checkedAt });
    let result: UpdateCheckResult;
    try {
      result = await this.request(checkedAt, fail);
    } catch (error) {
      logger.warn('Update check failed', { error: error instanceof Error ? error.message : String(error) });
      result = fail('OFFLINE');
    }
    this.cached = { result, at: this.now(), ttl: result.check_error ? ERROR_TTL_MS : SUCCESS_TTL_MS };
    return result;
  }

  private async request(
    checkedAt: string,
    fail: (error: UpdateCheckError) => UpdateCheckResult,
  ): Promise<UpdateCheckResult> {
    const headers: Record<string, string> = {
      'User-Agent': 'PjPlan-update-check',
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.options.token) headers.Authorization = `Bearer ${this.options.token}`;

    const response = await this.fetchFn(`https://api.github.com/repos/${this.options.repo}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (response.status === 401) return fail('UNAUTHORIZED');
    if (response.status === 403 || response.status === 429) return fail('RATE_LIMITED');
    if (response.status === 404) return fail('NOT_FOUND');
    if (!response.ok) return fail(response.status >= 500 ? 'OFFLINE' : 'INVALID_RESPONSE');

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return fail('INVALID_RESPONSE');
    }
    if (typeof body !== 'object' || body === null) return fail('INVALID_RESPONSE');
    const release = body as Record<string, unknown>;
    if (release.draft === true || release.prerelease === true) {
      return { latest: null, check_error: null, checked_at: checkedAt };
    }
    const version = typeof release.tag_name === 'string' ? versionFromTag(release.tag_name) : null;
    if (!version || isPrerelease(version)) return fail('INVALID_RESPONSE');

    const url = typeof release.html_url === 'string' && release.html_url.startsWith('https://') ? release.html_url : null;
    const publishedAt =
      typeof release.published_at === 'string' && !Number.isNaN(Date.parse(release.published_at))
        ? release.published_at
        : null;
    const notes = typeof release.body === 'string' ? release.body.slice(0, MAX_NOTES_LENGTH) : '';
    return { latest: { version, url, published_at: publishedAt, notes }, check_error: null, checked_at: checkedAt };
  }
}
