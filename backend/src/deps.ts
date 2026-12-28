import type { PrismaClient } from '@prisma/client';
import type { Env } from './config/env';
import type { Notifier } from './services/notifier';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  notifier: Notifier;
  /** fetch usato per il controllo delle release GitHub (sostituibile nei test). */
  fetchFn?: typeof fetch;
}
