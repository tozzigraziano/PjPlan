const UNIT_SECONDS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

export const DURATION_PATTERN = /^\d+[smhd]$/;

/** Converte durate tipo "15m", "7d" in secondi. */
export function durationToSeconds(value: string): number {
  if (!DURATION_PATTERN.test(value)) {
    throw new Error(`Invalid duration "${value}" (expected e.g. 30s, 15m, 12h, 7d)`);
  }
  return Number(value.slice(0, -1)) * UNIT_SECONDS[value.slice(-1)];
}
