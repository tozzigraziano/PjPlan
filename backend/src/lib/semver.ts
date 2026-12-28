// Confronto semver puro (senza dipendenze), usato per le versioni dell'app e delle release GitHub.

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export function parseSemver(value: string): ParsedSemver | null {
  const match = SEMVER.exec(value.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

export const isSemver = (value: string): boolean => parseSemver(value) !== null;

export const isPrerelease = (value: string): boolean => (parseSemver(value)?.prerelease.length ?? 0) > 0;

/** Negativo se a < b, 0 se uguali, positivo se a > b; lancia un Error se una delle due non e' semver. */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) throw new Error(`Invalid semver: ${!pa ? a : b}`);
  for (const key of ['major', 'minor', 'patch'] as const) {
    const diff = pa[key] - pb[key];
    if (diff !== 0) return diff;
  }
  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;
  for (let i = 0; i < Math.max(pa.prerelease.length, pb.prerelease.length); i += 1) {
    const ia = pa.prerelease[i];
    const ib = pb.prerelease[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const numericA = /^\d+$/.test(ia);
    const numericB = /^\d+$/.test(ib);
    if (numericA && numericB) {
      const diff = Number(ia) - Number(ib);
      if (diff !== 0) return diff;
    } else if (numericA !== numericB) {
      return numericA ? -1 : 1;
    } else if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
  }
  return 0;
}

/** Vero se entrambe sono semver valide e `candidate` e' strettamente maggiore di `current`. */
export function isNewerVersion(candidate: string, current: string): boolean {
  return isSemver(candidate) && isSemver(current) && compareSemver(candidate, current) > 0;
}

/** "v1.2.3" -> "1.2.3"; null se il tag non ha il formato vX.Y.Z (con eventuale suffisso prerelease). */
export function versionFromTag(tag: string): string | null {
  const match = /^v(.+)$/.exec(tag.trim());
  return match && isSemver(match[1]) ? match[1] : null;
}
