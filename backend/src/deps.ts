import type { PrismaClient } from '@prisma/client';
import type { Env } from './config/env';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
}
