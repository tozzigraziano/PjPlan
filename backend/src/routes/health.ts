import { Router } from 'express';
import { sendOk } from '../lib/response';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  sendOk(res, { status: 'ok' });
});
