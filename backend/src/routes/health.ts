import { Router } from 'express';
import { sendOk } from '../lib/response';
import { getVersionInfo } from '../lib/version';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  sendOk(res, { status: 'ok', ...getVersionInfo() });
});
