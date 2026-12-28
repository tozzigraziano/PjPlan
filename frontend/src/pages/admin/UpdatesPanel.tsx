import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { systemApi } from '../../api/endpoints';
import type { UpdateInfo } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Markdown } from '../../components/Markdown';
import { Modal } from '../../components/Modal';
import { Loading } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n';
import { formatDate, formatDateTime } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { isUpdateComplete, knownStep, lastLines, STEP_ORDER, updateBlocker, updatePhase, versionLabel } from '../../lib/updates';
import { useCan } from '../../stores/auth';
import { useSystemStore } from '../../stores/system';
import { toast } from '../../stores/toast';

export const POLL_MS = 2500;
export const RELOAD_DELAY_MS = 1500;

interface UpdatesPanelProps {
  /** Ricarica della pagina a fine aggiornamento (sostituibile nei test). */
  onReload?: () => void;
  /** Intervalli (ms) di controllo dell'avanzamento e di attesa prima della ricarica (ridotti nei test). */
  pollMs?: number;
  reloadDelayMs?: number;
}

/** Sezione «Aggiornamenti» di /admin/settings: versione, controllo, avvio dell'aggiornamento e avanzamento. */
export function UpdatesPanel({ onReload = () => window.location.reload(), pollMs = POLL_MS, reloadDelayMs = RELOAD_DELAY_MS }: UpdatesPanelProps) {
  const { t, lang } = useI18n();
  const canUpdate = useCan(SECTION.settings, 'update');
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [checking, setChecking] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [offline, setOffline] = useState(false);
  const reloaded = useRef(false);
  const onReloadRef = useRef(onReload);
  useEffect(() => {
    onReloadRef.current = onReload;
  });

  const load = useCallback(async (refresh = false) => {
    const data = await systemApi.update(refresh);
    setInfo(data);
    useSystemStore.setState({ update: data });
    return data;
  }, []);

  // Caricamento iniziale; se un aggiornamento e' gia' in corso lo si segue
  /* oxlint-disable react/set-state-in-effect */
  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (cancelled) return;
        if (updatePhase(data, null) !== null) setRequestId(data.status.id ?? data.pending_request?.id ?? null);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [load]);
  /* oxlint-enable react/set-state-in-effect */

  const phase = info ? updatePhase(info, requestId) : null;
  const active = phase === 'waiting' || phase === 'running' || (phase === 'ok' && info !== null && !isUpdateComplete(info, requestId));
  const complete = info !== null && phase === 'ok' && isUpdateComplete(info, requestId);

  // Arrivo dal banner (/admin/settings#updates): la sezione e' in fondo alla pagina
  const loaded = info !== null;
  useEffect(() => {
    if (loaded && window.location.hash === '#updates') document.getElementById('updates')?.scrollIntoView?.();
  }, [loaded]);

  // Polling durante l'aggiornamento: gli errori di rete (riavvio dell'app) sono attesi
  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        await load();
        if (!cancelled) setOffline(false);
      } catch {
        if (!cancelled) setOffline(true);
      }
      if (!cancelled) timer = setTimeout(() => void tick(), pollMs);
    };
    timer = setTimeout(() => void tick(), pollMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, load, pollMs]);

  useEffect(() => {
    if (!complete || reloaded.current) return undefined;
    const timer = setTimeout(() => {
      reloaded.current = true;
      onReloadRef.current();
    }, reloadDelayMs);
    return () => clearTimeout(timer);
  }, [complete, reloadDelayMs]);

  const check = async () => {
    setChecking(true);
    try {
      await load(true);
      setLoadError(null);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setChecking(false);
    }
  };

  const start = async () => {
    if (!info?.latest) return;
    setStarting(true);
    try {
      const started = await systemApi.startUpdate(info.latest.version);
      setRequestId(started.id);
      setConfirming(false);
      await load().catch(() => undefined);
    } catch (error) {
      setConfirming(false);
      toast.error(errorMessage(error));
      await load().catch(() => undefined);
    } finally {
      setStarting(false);
    }
  };

  if (loadError && !info) {
    return (
      <PanelShell>
        <p className="form-error" role="alert" data-testid="update-load-error">
          {t('update.loadError')} {errorMessage(loadError)}
        </p>
      </PanelShell>
    );
  }
  if (!info) {
    return (
      <PanelShell>
        <Loading />
      </PanelShell>
    );
  }

  const blocker = updateBlocker(info);
  const { status } = info;
  const latest = info.latest;
  const agentMode = info.updater_mode === 'agent';
  const modeLabel: MessageKey = !agentMode ? 'update.modeNone' : info.agent?.alive ? 'update.modeAgentOn' : 'update.modeAgentOff';
  const tracking = phase !== null;

  return (
    <PanelShell>
      <p className="text-muted">{t('update.intro')}</p>
      <dl className="info-list" data-testid="update-summary">
        <div>
          <dt>{t('update.currentVersion')}</dt>
          <dd data-testid="update-current">
            {versionLabel(info.current.version)}
            {info.current.commit ? ` (${t('update.commit')} ${info.current.commit.slice(0, 8)})` : ''}
          </dd>
        </div>
        <div>
          <dt>{t('update.mode')}</dt>
          <dd data-testid="update-mode">{t(modeLabel)}</dd>
        </div>
      </dl>

      <div className="form-actions start">
        <button type="button" className="btn" onClick={() => void check()} disabled={checking || active} data-testid="update-check">
          <Icon name="refresh" /> {checking ? t('update.checking') : t('update.check')}
        </button>
        {info.checked_at && <span className="text-muted text-small">{t('update.checkedAt', { date: formatDateTime(info.checked_at, lang) })}</span>}
      </div>

      {info.check_error && (
        <p className="banner banner-error" role="alert" data-testid="update-check-error">
          <Icon name="alert" />
          <span>{t(`update.checkError.${info.check_error}` as MessageKey)}</span>
        </p>
      )}

      {latest && (
        <div data-testid="update-latest">
          <h3>{t('update.latest')}</h3>
          <p>
            <strong>{versionLabel(latest.version)}</strong>
            {latest.published_at && <span className="text-muted"> · {t('update.published', { date: formatDate(latest.published_at.slice(0, 10), lang) })}</span>}
          </p>
          <p data-testid="update-availability" className={info.update_available ? undefined : 'text-muted'}>
            {info.update_available ? t('update.available', { version: versionLabel(latest.version) }) : t('update.upToDate')}
          </p>
          {latest.notes && (
            <details>
              <summary>{t('update.notes')}</summary>
              <Markdown source={latest.notes} />
            </details>
          )}
          {latest.url && /^https:\/\//.test(latest.url) && (
            <p>
              <a href={latest.url} target="_blank" rel="noopener noreferrer">
                {t('update.openRelease')}
              </a>
            </p>
          )}
        </div>
      )}
      {!latest && !info.check_error && <p className="text-muted">{t('update.noLatest')}</p>}

      {blocker === 'disabled' && info.update_available && (
        <p className="banner banner-info" data-testid="update-manual">
          <Icon name="alert" />
          <span>{latest ? t('update.manualHelp', { version: versionLabel(latest.version) }) : t('update.manualHelpGeneric')}</span>
        </p>
      )}

      {canUpdate && agentMode && info.update_available && (!tracking || phase === 'failed') && (
        <div className="form-actions start">
          <button
            type="button"
            className="btn btn-primary"
            disabled={blocker !== null}
            onClick={() => setConfirming(true)}
            data-testid="update-start"
          >
            <Icon name="download" /> {t('update.button')}
          </button>
        </div>
      )}
      {agentMode && blocker === 'agent-offline' && (
        <p className="text-muted" data-testid="update-agent-offline">
          {t('update.agentOffline')}
        </p>
      )}
      {agentMode && blocker === 'in-progress' && !tracking && <p className="text-muted">{t('update.inProgress')}</p>}

      {agentMode && tracking && (
        <div className="banner banner-info" role="status" data-testid="update-progress" aria-live="polite">
          <div>
            <h3>{phase === 'failed' ? t('update.failed') : t('update.progressTitle')}</h3>
            {phase === 'waiting' && <p>{t('update.waiting')}</p>}
            {(phase === 'running' || phase === 'ok') && !complete && (
              <p>{t('update.running', { version: versionLabel(status.to_version ?? latest?.version ?? '') })}</p>
            )}
            {complete && <p data-testid="update-done">{t('update.done', { version: versionLabel(info.current.version) })}</p>}
            {(phase === 'running' || phase === 'failed') && (
              <ol className="update-step-list" aria-label={t('update.progressTitle')}>
                {STEP_ORDER.filter((step) => step !== 'rollback' || status.step === 'rollback' || status.rolled_back).map((step) => (
                  <li key={step} className={knownStep(status) === step ? 'current' : undefined} aria-current={knownStep(status) === step ? 'step' : undefined}>
                    {t(`update.step.${step}` as MessageKey)}
                  </li>
                ))}
              </ol>
            )}
            {status.message && phase !== 'waiting' && <p className="text-small">{t('update.agentMessage', { message: status.message })}</p>}
            {offline && !complete && (
              <p className="text-small" data-testid="update-reconnecting">
                {t('update.reconnecting')}
              </p>
            )}
            {phase === 'failed' && (
              <>
                {status.rolled_back && <p data-testid="update-rolled-back">{t('update.rolledBack')}</p>}
                <LogTail lines={info.log} />
              </>
            )}
          </div>
        </div>
      )}

      {agentMode && !tracking && status.state === 'unknown' && <p className="text-muted">{t('update.statusUnknown')}</p>}
      {agentMode && !tracking && (status.state === 'ok' || status.state === 'failed') && (
        <div data-testid="update-last-run">
          <p className={status.state === 'failed' ? 'form-error' : 'text-muted'}>
            {t('update.lastRun', {
              state: t(status.state === 'ok' ? 'update.state.ok' : 'update.state.failed'),
              from: status.from_version ? versionLabel(status.from_version) : '—',
              to: status.to_version ? versionLabel(status.to_version) : '—',
            })}
            {status.finished_at ? ` · ${formatDateTime(status.finished_at, lang)}` : ''}
          </p>
          {status.state === 'failed' && (
            <>
              {status.rolled_back && <p>{t('update.rolledBack')}</p>}
              <LogTail lines={info.log} />
            </>
          )}
        </div>
      )}

      {confirming && latest && (
        <Modal
          title={t('update.confirmTitle')}
          size="sm"
          busy={starting}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setConfirming(false)} disabled={starting}>
                {t('common.cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void start()} disabled={starting} data-autofocus data-testid="update-confirm">
                {t('update.button')}
              </button>
            </>
          }
        >
          <p>{t('update.confirmMessage', { from: versionLabel(info.current.version), to: versionLabel(latest.version) })}</p>
        </Modal>
      )}
    </PanelShell>
  );
}

function LogTail({ lines }: { lines: string[] }) {
  const { t } = useI18n();
  const tail = lastLines(lines);
  if (tail.length === 0) return null;
  return (
    <details open>
      <summary>{t('update.log')}</summary>
      <pre className="update-log" data-testid="update-log">
        {tail.join('\n')}
      </pre>
    </details>
  );
}

function PanelShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="panel" id="updates" data-testid="settings-updates">
      <h2>{t('update.title')}</h2>
      {children}
    </div>
  );
}
