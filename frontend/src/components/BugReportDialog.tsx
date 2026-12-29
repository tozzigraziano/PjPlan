import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { bugReportsApi } from '../api/endpoints';
import { useI18n, type MessageKey } from '../i18n';
import { formatBytes } from '../lib/attachments';
import {
  SCREENSHOT_ACCEPT,
  bugReportBody,
  collectBrowserBugContext,
  describeContext,
  imageFromClipboard,
  isScreenshotType,
} from '../lib/bugReport';
import { notifyError } from '../lib/errors';
import { useSystemStore } from '../stores/system';
import { toast } from '../stores/toast';
import { useUiStore } from '../stores/ui';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { Field } from './ui';

interface Screenshot {
  file: File;
  previewUrl: string | null;
}

const makePreview = (file: File): string | null => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null);
const revoke = (shot: Screenshot | null) => {
  if (shot?.previewUrl) URL.revokeObjectURL(shot.previewUrl);
};

/** Dati tecnici (sola lettura) di una segnalazione: elenco etichetta/valore in testo semplice. */
export function TechnicalDetails({ entries }: { entries: ReturnType<typeof describeContext> }) {
  const { t } = useI18n();
  return (
    <dl className="bug-context">
      {entries.map((entry) => (
        <div key={entry.key}>
          <dt>{t(`bugReport.ctx.${entry.key}` as MessageKey)}</dt>
          <dd>{entry.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Segnalazione di un bug da qualsiasi pagina: titolo e descrizione modificabili, dati tecnici precompilati in sola
 * lettura (mai token, cookie, password o contenuto dei campi) e screenshot facoltativo scelto o incollato dall'utente
 * (nessuna cattura automatica).
 */
export function BugReportDialog({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const location = useLocation();
  const theme = useUiStore((state) => state.theme);
  const appVersion = useSystemStore((state) => state.version?.version ?? null);
  // Raccolti all'apertura: durante la modale la pagina sottostante non cambia
  const [collected] = useState(() =>
    collectBrowserBugContext({ pathname: location.pathname, search: location.search, language: lang, theme, appVersion }),
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [shot, setShot] = useState<Screenshot | null>(null);
  const [fileError, setFileError] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const shotRef = useRef<Screenshot | null>(null);

  useEffect(() => () => revoke(shotRef.current), []);

  const setScreenshot = (file: File | null) => {
    revoke(shotRef.current);
    shotRef.current = file ? { file, previewUrl: makePreview(file) } : null;
    setShot(shotRef.current);
  };

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!isScreenshotType(file.type)) {
      setFileError(true);
      return;
    }
    setFileError(false);
    setScreenshot(file);
  };

  const onPaste = (event: ClipboardEvent) => {
    const image = imageFromClipboard(event.clipboardData);
    if (image) {
      event.preventDefault();
      pickFile(image);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await bugReportsApi.create(
        bugReportBody(
          { title, description, pageUrl: collected.pageUrl, pageTitle: collected.pageTitle, context: collected.context },
          shot?.file ?? null,
        ),
      );
      toast.success(t('bugReport.sent'));
      onClose();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  const entries = describeContext(collected.pageUrl, collected.pageTitle, collected.context, {
    yes: t('bugReport.ctx.yes'),
    no: t('bugReport.ctx.no'),
    none: t('bugReport.ctx.none'),
  });

  return (
    <Modal title={t('bugReport.title')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit} onPaste={onPaste} data-testid="bug-report-form">
        <p className="text-muted text-small">{t('bugReport.intro')}</p>
        <Field label={t('bugReport.titleLabel')}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} data-testid="bug-report-title" data-autofocus />
        </Field>
        <Field label={t('bugReport.descriptionLabel')} hint={t('bugReport.descriptionHint')}>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={5} maxLength={10000} data-testid="bug-report-description" />
        </Field>
        <details className="bug-details" data-testid="bug-report-details">
          <summary>{t('bugReport.technical')}</summary>
          <p className="text-muted text-small">{t('bugReport.technicalHint')}</p>
          <TechnicalDetails entries={entries} />
        </details>
        <div className="bug-screenshot">
          <p className="field-label">{t('bugReport.screenshot')}</p>
          <p className="field-hint">{t('bugReport.screenshotHint')}</p>
          <div className="attachment-picker">
            <input
              ref={fileInput}
              type="file"
              accept={SCREENSHOT_ACCEPT}
              className="visually-hidden"
              tabIndex={-1}
              data-testid="bug-report-file"
              onChange={(event) => {
                pickFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <button type="button" className="btn" onClick={() => fileInput.current?.click()} data-testid="bug-report-choose">
              <Icon name="upload" /> {t('bugReport.chooseFile')}
            </button>
            <span className="text-muted text-small" data-testid="bug-report-chosen">
              {shot ? t('attachments.chosenFile', { name: shot.file.name, size: formatBytes(shot.file.size) }) : t('bugReport.noScreenshot')}
            </span>
            {shot && (
              <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => setScreenshot(null)} data-testid="bug-report-remove">
                <Icon name="x" /> {t('bugReport.removeScreenshot')}
              </button>
            )}
          </div>
          {fileError && (
            <p className="form-error" role="alert" data-testid="bug-report-file-error">
              {t('bugReport.unsupported')}
            </p>
          )}
          {shot?.previewUrl && <img className="bug-preview" src={shot.previewUrl} alt={t('bugReport.previewAlt')} data-testid="bug-report-preview" />}
        </div>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy} data-testid="bug-report-submit">
            {t('bugReport.submit')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
