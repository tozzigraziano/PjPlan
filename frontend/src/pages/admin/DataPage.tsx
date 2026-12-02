import { useState, type ChangeEvent } from 'react';
import { exportsApi } from '../../api/endpoints';
import { saveBlob } from '../../api/download';
import type { ImportSummary } from '../../api/types';
import { Icon } from '../../components/Icon';
import { PageHeader } from '../../components/ui';
import { hasMessage, useI18n, type MessageKey } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { confirmDialog } from '../../lib/confirm';
import { todayISO } from '../../lib/dates';
import { errorDetails, errorMessage, notifyError } from '../../lib/errors';
import { parseImportFile, type ParsedImport } from '../../lib/importFile';
import { SECTION } from '../../lib/permissions';
import { useCan } from '../../stores/auth';
import { toast } from '../../stores/toast';

/** Import/Export JSON dell'archivio (permessi `import_export`: export per lo scarico, create per il caricamento). */
export function DataPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.data') }]);
  const canExport = useCan(SECTION.importExport, 'export');
  const canImport = useCan(SECTION.importExport, 'create');
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [file, setFile] = useState<{ name: string; parsed: ParsedImport } | null>(null);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const [failure, setFailure] = useState<{ message: string; details?: string[] } | null>(null);

  const exportDump = async () => {
    setExporting(true);
    try {
      const dump = await exportsApi.dump();
      saveBlob(new Blob([JSON.stringify(dump)], { type: 'application/json' }), `pjplan-export-${todayISO()}.json`);
      toast.success(t('data.exportDone'));
    } catch (error) {
      notifyError(error);
    } finally {
      setExporting(false);
    }
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    setResult(null);
    setFailure(null);
    if (!chosen) return;
    setFile({ name: chosen.name, parsed: parseImportFile(await chosen.text()) });
  };

  const runImport = async () => {
    if (!file?.parsed.ok) return;
    const confirmed = await confirmDialog({
      title: t('data.importConfirmTitle'),
      message: t('data.importConfirm', { name: file.name }),
      confirmLabel: t('data.import'),
      danger: true,
    });
    if (!confirmed) return;
    setImporting(true);
    setResult(null);
    setFailure(null);
    try {
      const { imported } = await exportsApi.import(file.parsed.dump);
      setResult(imported);
      setFile(null);
      toast.success(t('data.importDone'));
    } catch (error) {
      setFailure({ message: errorMessage(error), details: errorDetails(error) });
    } finally {
      setImporting(false);
    }
  };

  const parsed = file?.parsed;
  const entityLabel = (key: string) => (hasMessage(`importKey.${key}`) ? t(`importKey.${key}` as MessageKey) : key);

  return (
    <section>
      <PageHeader title={t('data.title')} subtitle={t('data.subtitle')} />
      <div className="detail-grid">
        {canExport && (
          <div className="panel" data-testid="data-export">
            <h2>{t('data.exportTitle')}</h2>
            <p className="text-muted">{t('data.exportHint')}</p>
            <button type="button" className="btn btn-primary" onClick={() => void exportDump()} disabled={exporting} data-testid="data-export-button">
              <Icon name="download" /> {t('data.export')}
            </button>
          </div>
        )}
        {canImport && (
          <div className="panel" data-testid="data-import">
            <h2>{t('data.importTitle')}</h2>
            <div className="banner banner-info" role="note">
              <Icon name="alert" />
              <span>{t('data.importWarning')}</span>
            </div>
            <div className="form">
              <input type="file" accept="application/json,.json" onChange={(event) => void chooseFile(event)} className="visually-hidden" id="import-file" data-testid="import-file" />
              <div className="form-actions start">
                <label htmlFor="import-file" className="btn">
                  <Icon name="upload" /> {t('data.chooseFile')}
                </label>
                <span className="text-muted text-small">{file ? file.name : t('data.noFile')}</span>
              </div>
              {parsed && !parsed.ok && (
                <p className="form-error" role="alert" data-testid="import-file-error">
                  {t(`data.fileError.${parsed.error}` as MessageKey)}
                </p>
              )}
              {parsed?.ok && (
                <div data-testid="import-preview">
                  <p className="text-small">{t('data.fileContents')}</p>
                  <ul className="plain-list text-small">
                    {Object.entries(parsed.entities).map(([key, count]) => (
                      <li key={key}>
                        {entityLabel(key)}: <strong>{count}</strong>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="btn btn-danger" onClick={() => void runImport()} disabled={importing} data-testid="import-run">
                    <Icon name="upload" /> {t('data.import')}
                  </button>
                </div>
              )}
              {failure && (
                <div className="banner banner-error" role="alert" data-testid="import-failure">
                  <Icon name="alert" />
                  <span>
                    {t('data.importFailed')} {failure.message}
                    {failure.details?.map((detail) => <span key={detail} className="block">{detail}</span>)}
                  </span>
                </div>
              )}
              {result && (
                <div className="banner banner-success" role="status" data-testid="import-result">
                  <Icon name="check" />
                  <div>
                    <strong>{t('data.importDone')}</strong>
                    <ul className="plain-list text-small">
                      {Object.entries(result)
                        .filter(([, count]) => count > 0)
                        .map(([key, count]) => (
                          <li key={key}>
                            {entityLabel(key)}: <strong>{count}</strong>
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
