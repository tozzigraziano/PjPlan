import { useState } from 'react';
import { exportsApi, type ReportKind } from '../api/endpoints';
import { saveFile } from '../api/download';
import { useI18n, type MessageKey } from '../i18n';
import { notifyError } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { prepareEmail, REPORT_SECTIONS, reportParams, type ReportLang } from '../lib/report';
import { useCan } from '../stores/auth';
import { toast } from '../stores/toast';
import { Icon } from './Icon';
import { Checkbox, Field } from './ui';

const EXPORT_KEY: Record<ReportKind, string> = {
  projects: SECTION.projects,
  tasks: SECTION.tasks,
  resources: SECTION.resources,
};

interface ReportPanelProps {
  kind: ReportKind;
  id: number;
  /** Titolo del pannello (default: "Report"). */
  title?: string;
}

/**
 * Pannello "Report" di progetto, task e risorsa: contenuti selezionabili, lingua e tre azioni — PDF,
 * preparazione email (HTML negli appunti + mailto) e, per i progetti, export Markdown. Richiede `can_export`.
 */
export function ReportPanel({ kind, id, title }: ReportPanelProps) {
  const { t, lang } = useI18n();
  const canExport = useCan(EXPORT_KEY[kind], 'export');
  const allSections = REPORT_SECTIONS[kind];
  const [selected, setSelected] = useState<string[]>([...allSections]);
  const [reportLang, setReportLang] = useState<ReportLang>(lang);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'email' | 'markdown' | null>(null);
  const [emailNote, setEmailNote] = useState<{ copied: boolean; recipients: number } | null>(null);

  if (!canExport) return null;

  const params = reportParams(kind, { sections: selected, lang: reportLang, from, to });
  const toggle = (section: string, on: boolean) =>
    setSelected((current) => (on ? [...current, section] : current.filter((item) => item !== section)));

  const run = async (action: 'pdf' | 'email' | 'markdown') => {
    if (!params) return;
    setBusy(action);
    try {
      if (action === 'pdf') {
        saveFile(await exportsApi.pdf(kind, id, params));
        toast.success(t('report.pdfDownloaded'));
      } else if (action === 'markdown') {
        saveFile(await exportsApi.projectMarkdown(id, params));
        toast.success(t('report.markdownDownloaded'));
      } else {
        const payload = await exportsApi.email(kind, id, params);
        const prepared = await prepareEmail(payload);
        setEmailNote({ copied: prepared.copied, recipients: prepared.recipients });
        if (prepared.copied) toast.success(t('report.emailCopied'));
        else toast.warning(t('report.emailCopyFailed'));
      }
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="panel report-panel" data-testid="report-panel">
      <div className="panel-header">
        <h2>{title ?? t('report.title')}</h2>
      </div>
      <p className="text-muted text-small">{t('report.intro')}</p>
      <fieldset className="fieldset">
        <legend>{t('report.contents')}</legend>
        <div className="checkbox-row">
          {allSections.map((section) => (
            <Checkbox
              key={section}
              label={t(`report.section.${section}` as MessageKey)}
              checked={selected.includes(section)}
              onChange={(on) => toggle(section, on)}
            />
          ))}
        </div>
        {!params && <p className="form-error">{t('report.noSections')}</p>}
      </fieldset>
      <div className="form-grid report-options">
        <Field label={t('report.language')}>
          <select value={reportLang} onChange={(event) => setReportLang(event.target.value as ReportLang)}>
            <option value="it">Italiano</option>
            <option value="en">English</option>
          </select>
        </Field>
        {kind === 'resources' && (
          <>
            <Field label={t('report.from')}>
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label={t('report.to')} hint={t('report.rangeHint')}>
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </Field>
          </>
        )}
      </div>
      <div className="report-actions">
        <button type="button" className="btn btn-primary" disabled={!params || busy !== null} onClick={() => void run('pdf')} data-testid="report-pdf">
          <Icon name="download" /> {t('report.downloadPdf')}
        </button>
        <button type="button" className="btn" disabled={!params || busy !== null} onClick={() => void run('email')} data-testid="report-email">
          <Icon name="mail" /> {t('report.prepareEmail')}
        </button>
        {kind === 'projects' && (
          <button type="button" className="btn" disabled={!params || busy !== null} onClick={() => void run('markdown')} data-testid="report-markdown">
            <Icon name="file" /> {t('report.downloadMarkdown')}
          </button>
        )}
      </div>
      {emailNote && (
        <div className={emailNote.copied ? 'banner banner-info' : 'banner banner-error'} role="status" data-testid="report-email-note">
          <Icon name={emailNote.copied ? 'check' : 'alert'} />
          <span>
            {emailNote.copied ? t('report.emailNoteCopied') : t('report.emailNoteNotCopied')}{' '}
            {emailNote.recipients === 0
              ? t(kind === 'resources' ? 'report.noRecipientsResource' : 'report.noRecipients')
              : t('report.recipientsCount', { count: emailNote.recipients })}
          </span>
        </div>
      )}
    </div>
  );
}
