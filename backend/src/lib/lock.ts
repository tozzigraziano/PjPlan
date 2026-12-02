export function isLocked(state: { lockedUntil: Date | null }, now: Date): boolean {
  return state.lockedUntil !== null && state.lockedUntil.getTime() > now.getTime();
}

export function hasReachedLimit(failedAttempts: number, maxAttempts: number): boolean {
  return failedAttempts >= maxAttempts;
}

export function lockExpiry(now: Date, lockMinutes: number): Date {
  return new Date(now.getTime() + lockMinutes * 60_000);
}
