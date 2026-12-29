import { useEffect, useState } from 'react';
import { bugReportsApi } from '../../api/endpoints';
import { saveFile } from '../../api/download';
import type { BugReport, BugReportStatus } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Modal } from '../../components/Modal';
import { TechnicalDetails } from '../../components/BugReportDialog';
import { AsyncContent, EmptyState, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatBytes } from '../../lib/attachments';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { describeContext } from '../../lib/bugReport';
import { confirmDialog } from '../../lib/confirm';
import { formatDateTime } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useCan } from '../../stores/auth';
import { toast } from '../../stores/toast';

/** Screenshot della segnalazione, scaricato con la richiesta autenticata e mostrato come immagine (blob locale). */
function Screenshot({ report }: { report: BugReport }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const screenshotUrl = report.screenshot_url;

  useEffect(() => {
    if (!screenshotUrl) return undefined;
    let objectUrl: string | null = null;
    let cancelled = false;
    bugReportsApi
      .screenshot(screenshotUrl, `bug-report-${report.id}`)
      .then((file) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(file.blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [report.id, screenshotUrl]);

  const download = async () => {
    if (!screenshotUrl) return;
    try {
      saveFile(await bugReportsApi.screenshot(screenshotUrl, `bug-report-${report.id}`));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <div className="bug-screenshot" data-testid="bug-report-screenshot">
      <h3>{t('bugReports.screenshot')}</h3>
      {failed ? (
        <p className="form-error" role="alert">
          {t('bugReports.screenshotError')}
        </p>
      ) : url ? (
        <img className="bug-preview" src={url} alt={t('bugReport.previewAlt')} />
      ) : (
        <p className="text-muted">{t('common.loading')}</p>
      )}
      <div className="attachment-picker">
        <button type="button" className="btn btn-sm" onClick={() => void download()} data-testid="bug-report-download">
          <Icon name="download" /> {t('bugReports.downloadScreenshot')}
        </button>
        {report.screenshot_size !== null && <span className="text-muted text-small">{formatBytes(report.screenshot_size)}</span>}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: BugReportStatus }) {
  const { t } = useI18n();
  return <span className={status === 'open' ? 'badge badge-warning' : 'badge badge-neutral'}>{t(`bugReports.status.${status}`)}</span>;
}

function ReportDetail({
  id,
  onClose,
  onChanged,
  onRemoved,
}: {
  id: number;
  onClose: () => void;
  onChanged: (report: BugReport) => void;
  onRemoved: (id: number) => void;
}) {
  const { t, lang } = useI18n();
  const canUpdate = useCan(SECTION.bugReports, 'update');
  const canDelete = useCan(SECTION.bugReports, 'delete');
  const state = useAsync(() => bugReportsApi.get(id), [id]);
  const [busy, setBusy] = useState(false);

  const changeStatus = async (report: BugReport) => {
    setBusy(true);
    try {
      const saved = await bugReportsApi.setStatus(report.id, report.status === 'open' ? 'closed' : 'open');
      state.setData(saved);
      onChanged(saved);
      toast.success(t('common.saved'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (report: BugReport) => {
    if (!(await confirmDialog({ title: t('bugReports.delete'), message: t('common.deleteConfirm', { name: report.title }), danger: true, confirmLabel: t('common.delete') }))) return;
    setBusy(true);
    try {
      await bugReportsApi.remove(report.id);
      toast.success(t('common.deleted'));
      onRemoved(report.id);
    } catch (error) {
      notifyError(error);
      setBusy(false);
    }
  };

  return (
    <Modal title={t('bugReports.detail')} onClose={onClose} busy={busy} size="lg">
      <AsyncContent state={state}>
        {(report) => (
          <div data-testid="bug-report-detail">
            <div>
              <h3>{report.title}</h3>
              <p className="text-muted text-small">
                <StatusBadge status={report.status} /> {report.reporter_email ?? t('bugReports.unknownReporter')} · {formatDateTime(report.created_at, lang)}
                {report.closed_at && ` · ${t('bugReports.closedOn', { date: formatDateTime(report.closed_at, lang) })}`}
              </p>
              <p className="pre-wrap">{report.description}</p>
            </div>
            <div>
              <h3>{t('bugReport.technical')}</h3>
              <TechnicalDetails
                entries={describeContext(report.page_url, report.page_title, report.context, {
                  yes: t('bugReport.ctx.yes'),
                  no: t('bugReport.ctx.no'),
                  none: t('bugReport.ctx.none'),
                })}
              />
            </div>
            {report.has_screenshot && <Screenshot report={report} />}
            <div className="form-actions">
              {canDelete && (
                <button type="button" className="btn btn-danger-ghost" onClick={() => void remove(report)} disabled={busy} data-testid="bug-report-delete">
                  <Icon name="trash" /> {t('bugReports.delete')}
                </button>
              )}
              {canUpdate && (
                <button type="button" className="btn btn-primary" onClick={() => void changeStatus(report)} disabled={busy} data-testid="bug-report-toggle">
                  {report.status === 'open' ? t('bugReports.close') : t('bugReports.reopen')}
                </button>
              )}
            </div>
          </div>
        )}
      </AsyncContent>
    </Modal>
  );
}

/** Elenco delle segnalazioni di bug (permesso `bug_reports`): filtro per stato, dettaglio, chiusura/riapertura ed eliminazione. */
export function BugReportsPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.groupAdmin') }, { label: t('nav.bugReports') }]);
  const [status, setStatus] = useState<'' | BugReportStatus>('');
  const state = useAsync(() => bugReportsApi.list(status || undefined), [status]);
  const [selected, setSelected] = useState<number | null>(null);

  const replace = (report: BugReport) => state.setData((list) => list?.map((entry) => (entry.id === report.id ? { ...entry, ...report, context: undefined } : entry)));

  return (
    <section>
      <PageHeader title={t('nav.bugReports')} subtitle={t('bugReports.intro')} />
      <div className="toolbar">
        <label className="field-label" htmlFor="bug-status-filter">
          {t('common.status')}
        </label>
        <select id="bug-status-filter" value={status} onChange={(e) => setStatus(e.target.value as '' | BugReportStatus)} data-testid="bug-status-filter">
          <option value="">{t('common.all')}</option>
          <option value="open">{t('bugReports.status.open')}</option>
          <option value="closed">{t('bugReports.status.closed')}</option>
        </select>
      </div>
      <AsyncContent state={state}>
        {(reports) =>
          reports.length === 0 ? (
            <EmptyState>{t('bugReports.empty')}</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table" data-testid="bug-reports-table">
                <thead>
                  <tr>
                    <th>{t('common.date')}</th>
                    <th>{t('bugReport.titleLabel')}</th>
                    <th>{t('bugReports.reporter')}</th>
                    <th>{t('bugReports.page')}</th>
                    <th>{t('common.status')}</th>
                    <th className="col-actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => (
                    <tr key={report.id} data-testid={`bug-report-row-${report.id}`}>
                      <td>{formatDateTime(report.created_at, lang)}</td>
                      <td>
                        <strong>{report.title}</strong>
                        {report.has_screenshot && (
                          <span className="text-muted" title={t('bugReports.hasScreenshot')}>
                            {' '}
                            <Icon name="file" size={14} />
                          </span>
                        )}
                      </td>
                      <td>{report.reporter_email ?? '—'}</td>
                      <td className="break-all">{report.page_url ?? '—'}</td>
                      <td>
                        <StatusBadge status={report.status} />
                      </td>
                      <td className="col-actions">
                        <button type="button" className="btn btn-sm" onClick={() => setSelected(report.id)} aria-label={`${t('bugReports.open')}: ${report.title}`} data-testid="bug-report-open">
                          <Icon name="eye" /> {t('bugReports.open')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </AsyncContent>
      {selected !== null && (
        <ReportDetail
          id={selected}
          onClose={() => setSelected(null)}
          onChanged={(report) => {
            replace(report);
            // Con un filtro attivo la segnalazione può uscire dall'elenco
            if (status !== '' && report.status !== status) void state.reload();
          }}
          onRemoved={(id) => {
            setSelected(null);
            state.setData((list) => list?.filter((entry) => entry.id !== id));
          }}
        />
      )}
    </section>
  );
}
