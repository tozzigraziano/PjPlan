import { readFileSync } from 'node:fs';
import path from 'node:path';

export interface VersionInfo {
  version: string;
  commit: string | null;
}

function packageVersion(): string {
  try {
    // backend/package.json è raggiungibile con lo stesso percorso relativo da src/lib e da dist/lib
    const raw = readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8');
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === 'string' && parsed.version ? parsed.version : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Versione e commit dell'app: APP_VERSION/APP_COMMIT (impostati nell'immagine), altrimenti package.json e null. */
export function getVersionInfo(source: NodeJS.ProcessEnv = process.env): VersionInfo {
  const version = source.APP_VERSION?.trim();
  const commit = source.APP_COMMIT?.trim();
  return { version: version || packageVersion(), commit: commit || null };
}
