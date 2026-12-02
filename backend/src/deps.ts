import type { PrismaClient } from '@prisma/client';
import type { Env } from './config/env';
import type { Notifier } from './services/notifier';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  notifier: Notifier;
}
