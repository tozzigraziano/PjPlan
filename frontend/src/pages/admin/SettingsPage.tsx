import { useState, type FormEvent } from 'react';
import { attachmentsApi, settingsApi } from '../../api/endpoints';
import type { AttachmentsMode, DailyHours, LocationType } from '../../api/types';
import { LOCATION_TYPES } from '../../api/types';
import { ApiError } from '../../api/client';
import { Icon } from '../../components/Icon';
import { AsyncContent, Field, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { errorMessage } from '../../lib/errors';
import { parseDailyHours, rootsFromText, rootsToText } from '../../lib/settings';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { toast } from '../../stores/toast';
import { UpdatesPanel } from './UpdatesPanel';

interface AttachmentSettingsData {
  mode: AttachmentsMode;
  /** Valore salvato (vuoto = predefinito) e cartella predefinita/effettiva */
  storageDir: string;
  effectiveDir: string;
  isDefaultDir: boolean;
  roots: string[];
  maxMb: number | null;
}

async function loadAttachmentSettings(): Promise<AttachmentSettingsData> {
  const [mode, dir, roots, config] = await Promise.all([
    settingsApi.get<AttachmentsMode>('attachments_mode'),
    settingsApi.get<string>('attachments_storage_dir'),
    settingsApi.get<string[]>('attachments_source_roots'),
    attachmentsApi.config().catch(() => null),
  ]);
  return {
    mode: mode.value,
    storageDir: dir.is_default ? '' : dir.value,
    effectiveDir: dir.value,
    isDefaultDir: dir.is_default,
    roots: roots.value,
    maxMb: config?.max_mb ?? null,
  };
}

function AttachmentSettingsForm({ initial, onSaved }: { initial: AttachmentSettingsData; onSaved: (data: AttachmentSettingsData) => void }) {
  const { t } = useI18n();
  const canUpdate = useCan(SECTION.settings, 'update');
  const [mode, setMode] = useState<AttachmentsMode>(initial.mode);
  const [storageDir, setStorageDir] = useState(initial.storageDir);
  const [roots, setRoots] = useState(rootsToText(initial.roots));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const rootList = rootsFromText(roots);
  const dirty = mode !== initial.mode || storageDir.trim() !== initial.storageDir || rootsToText(rootList) !== rootsToText(initial.roots);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      // Prima la cartella dedicata e poi le cartelle consentite: il server verifica che non si contengano a vicenda
      if (storageDir.trim() !== initial.storageDir) await settingsApi.set('attachments_storage_dir', storageDir.trim());
      if (rootsToText(rootList) !== rootsToText(initial.roots)) await settingsApi.set('attachments_source_roots', rootList);
      if (mode !== initial.mode) await settingsApi.set('attachments_mode', mode);
      toast.success(t('settings.attachments.saved'));
      onSaved(await loadAttachmentSettings());
    } catch (error) {
      // Il messaggio del server (in inglese) nomina la cartella che ha causato l'errore
      setFailure(error instanceof ApiError && error.status === 422 ? `${errorMessage(error)} (${error.message})` : errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={save} data-testid="attachment-settings">
      <p className="text-muted">{t('settings.attachments.intro')}</p>
      <fieldset className="form-fieldset" disabled={!canUpdate || busy}>
        <legend>{t('settings.attachments.mode')}</legend>
        <label className="radio-row">
          <input type="radio" name="attachments-mode" value="link" checked={mode === 'link'} onChange={() => setMode('link')} data-testid="attachments-mode-link" />
          <span>{t('settings.attachments.modeLink')}</span>
        </label>
        <label className="radio-row">
          <input type="radio" name="attachments-mode" value="copy" checked={mode === 'copy'} onChange={() => setMode('copy')} data-testid="attachments-mode-copy" />
          <span>{t('settings.attachments.modeCopy')}</span>
        </label>
        <p className="text-muted text-small">{t('settings.attachments.modeCopyHint')}</p>
      </fieldset>
      <Field
        label={t('settings.attachments.storageDir')}
        hint={
          initial.isDefaultDir
            ? `${t('settings.attachments.storageDirHint')} ${t('settings.attachments.storageDirDefault', { dir: initial.effectiveDir })}`
            : t('settings.attachments.storageDirHint')
        }
      >
        <input
          value={storageDir}
          onChange={(event) => setStorageDir(event.target.value)}
          placeholder={initial.isDefaultDir ? initial.effectiveDir : ''}
          maxLength={500}
          disabled={!canUpdate || busy}
          data-testid="attachments-storage-dir"
        />
      </Field>
      <Field label={t('settings.attachments.roots')} hint={t('settings.attachments.rootsHint')}>
        <textarea value={roots} onChange={(event) => setRoots(event.target.value)} rows={4} disabled={!canUpdate || busy} data-testid="attachments-roots" />
      </Field>
      {mode === 'copy' && rootList.length === 0 && (
        <p className="banner banner-info" role="note" data-testid="attachments-roots-empty">
          <Icon name="alert" />
          <span>{t('settings.attachments.rootsEmpty')}</span>
        </p>
      )}
      {initial.maxMb !== null && <p className="text-muted text-small">{t('settings.attachments.maxSize', { mb: initial.maxMb })}</p>}
      {failure && (
        <p className="form-error" role="alert" data-testid="attachment-settings-error">
          {failure}
        </p>
      )}
      {canUpdate && (
        <div className="form-actions start">
          <button type="submit" className="btn btn-primary" disabled={busy || !dirty} data-testid="attachment-settings-save">
            {t('common.save')}
          </button>
        </div>
      )}
    </form>
  );
}

const DAILY_HOURS_KEY = 'task_daily_hours';

function DailyHoursForm({ initial, onSaved }: { initial: DailyHours; onSaved: (data: DailyHours) => void }) {
  const { t } = useI18n();
  const canUpdate = useCan(SECTION.settings, 'update');
  const toDraft = (hours: DailyHours) => ({ sede: String(hours.sede), remoto: String(hours.remoto), cliente: String(hours.cliente) });
  const [draft, setDraft] = useState<Record<LocationType, string>>(toDraft(initial));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const parsed = LOCATION_TYPES.map((location) => [location, parseDailyHours(draft[location])] as const);
  const valid = parsed.every(([, value]) => value !== null);
  const dirty = parsed.some(([location, value]) => value !== initial[location]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setBusy(true);
    setFailure(null);
    try {
      const value = Object.fromEntries(parsed) as DailyHours;
      const saved = await settingsApi.set<DailyHours>(DAILY_HOURS_KEY, value);
      toast.success(t('settings.dailyHours.saved'));
      onSaved(saved.value);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={save} data-testid="daily-hours-settings">
      <p className="text-muted">{t('settings.dailyHours.intro')}</p>
      <div className="form-grid">
        {LOCATION_TYPES.map((location) => (
          <Field key={location} label={t(`location.${location}`)} hint={parseDailyHours(draft[location]) === null ? t('settings.dailyHours.invalid') : undefined}>
            <input
              inputMode="decimal"
              value={draft[location]}
              onChange={(event) => setDraft((current) => ({ ...current, [location]: event.target.value }))}
              disabled={!canUpdate || busy}
              data-testid={`daily-hours-${location}`}
            />
          </Field>
        ))}
      </div>
      <p className="text-muted text-small">{t('settings.dailyHours.hint')}</p>
      {failure && (
        <p className="form-error" role="alert">
          {failure}
        </p>
      )}
      {canUpdate && (
        <div className="form-actions start">
          <button type="submit" className="btn btn-primary" disabled={busy || !dirty || !valid} data-testid="daily-hours-save">
            {t('common.save')}
          </button>
        </div>
      )}
    </form>
  );
}

/** Impostazioni applicazione (permesso `settings`): ore giornaliere dei task e gestione dei file allegati. */
export function SettingsPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.settings') }]);
  const canUpdate = useCan(SECTION.settings, 'update');
  const state = useAsync(loadAttachmentSettings, []);
  const dailyHours = useAsync(async () => (await settingsApi.get<DailyHours>(DAILY_HOURS_KEY)).value, []);

  return (
    <section>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      {!canUpdate && <p className="banner banner-info">{t('settings.readOnly')}</p>}
      <div className="panel" data-testid="settings-daily-hours">
        <h2>{t('settings.dailyHours.title')}</h2>
        <AsyncContent state={dailyHours}>{(data) => <DailyHoursForm key={JSON.stringify(data)} initial={data} onSaved={dailyHours.setData} />}</AsyncContent>
      </div>
      <div className="panel" data-testid="settings-attachments">
        <h2>{t('settings.attachments.title')}</h2>
        <AsyncContent state={state}>{(data) => <AttachmentSettingsForm key={JSON.stringify(data)} initial={data} onSaved={state.setData} />}</AsyncContent>
      </div>
      <UpdatesPanel />
    </section>
  );
}
