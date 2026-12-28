import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { defaultChangelogPath, loadChangelog } from '../lib/changelog';
import { conflict, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { isNewerVersion, isSemver } from '../lib/semver';
import { queryBooleanSchema } from '../lib/validate';
import { getVersionInfo } from '../lib/version';
import { createAuthMiddleware } from '../middleware/auth';
import { UpdateChecker } from '../services/updateCheck';
import { getProgress, readAgent, readLogTail, startUpdate } from '../services/updater';

const releaseNotesQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) });
const updateQuerySchema = z.object({ refresh: queryBooleanSchema.optional() });
const startBodySchema = z.strictObject({ target_version: z.string().trim().min(1).max(100) });

export function createSystemRouter(deps: AppDeps): Router {
  const { env } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);
  const checker = new UpdateChecker({ repo: env.GITHUB_REPO, token: env.UPDATE_CHECK_TOKEN, fetchFn: deps.fetchFn });
  const changelog = () => loadChangelog(env.CHANGELOG_PATH ?? defaultChangelogPath());

  router.use(authenticate);

  router.get('/version', async (_req: Request, res: Response) => {
    const info = getVersionInfo();
    const entries = await changelog();
    sendOk(res, {
      ...info,
      updater_mode: env.UPDATER_MODE,
      release_notes: entries.find((entry) => entry.version === info.version) ?? null,
    });
  });

  router.get('/release-notes', async (req: Request, res: Response) => {
    const { limit } = releaseNotesQuerySchema.parse(req.query);
    sendOk(res, { current_version: getVersionInfo().version, releases: (await changelog()).slice(0, limit) });
  });

  router.get('/update', requirePermission(SECTION.settings, 'read'), async (req: Request, res: Response) => {
    const { refresh } = updateQuerySchema.parse(req.query);
    const current = getVersionInfo();
    const check = await checker.check(refresh === true);
    const [agent, progress, log] = await Promise.all([
      readAgent(env.UPDATER_DIR),
      getProgress(env.UPDATER_DIR),
      readLogTail(env.UPDATER_DIR),
    ]);
    const agentMode = env.UPDATER_MODE === 'agent';
    sendOk(res, {
      current,
      updater_mode: env.UPDATER_MODE,
      latest: check.latest,
      update_available: check.latest !== null && isNewerVersion(check.latest.version, current.version),
      check_error: check.check_error,
      checked_at: check.checked_at,
      agent: agentMode && agent ? { alive: agent.alive, last_seen: agent.last_seen } : null,
      in_progress: agentMode && progress.inProgress,
      pending_request: agentMode ? progress.pending : null,
      status: progress.status,
      log: agentMode ? log : [],
    });
  });

  router.post('/update', requirePermission(SECTION.settings, 'update'), async (req: Request, res: Response) => {
    const body = startBodySchema.parse(req.body);
    if (env.UPDATER_MODE !== 'agent') {
      throw conflict('Updates from the application are not enabled', 'UPDATER_DISABLED');
    }
    // Solo l'ultima release stabile trovata e solo se piu' recente: l'agente usa la versione nel tag dell'immagine
    const current = getVersionInfo().version;
    const { latest } = await checker.check(false);
    if (!isSemver(current)) {
      throw unprocessable('The current version is not a valid semantic version', 'INVALID_TARGET_VERSION');
    }
    if (!latest || latest.version !== body.target_version || !isNewerVersion(latest.version, current)) {
      throw unprocessable(
        'target_version must be the latest published release and newer than the current version',
        'INVALID_TARGET_VERSION',
      );
    }
    const started = await startUpdate({
      dir: env.UPDATER_DIR,
      targetVersion: latest.version,
      fromVersion: current,
      requestedBy: req.user!.email,
    });
    sendOk(res, started, 202);
  });

  return router;
}
