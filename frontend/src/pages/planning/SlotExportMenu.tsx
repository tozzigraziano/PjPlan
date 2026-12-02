import { useState } from 'react';
import { exportsApi } from '../../api/endpoints';
import { saveFile } from '../../api/download';
import { Icon } from '../../components/Icon';
import { Checkbox } from '../../components/ui';
import { useI18n } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { slotExportParams, type SlotExportFilters } from '../../lib/slots';
import { toast } from '../../stores/toast';

/** Export CSV / Excel degli slot di assegnazione con i filtri correnti del planner (progetto, risorsa, periodo). */
export function SlotExportMenu({ project, resources, range }: Omit<SlotExportFilters, 'onlyVisibleRange'>) {
  const { t } = useI18n();
  const [onlyVisibleRange, setOnlyVisibleRange] = useState(true);
  const [busy, setBusy] = useState<'csv' | 'xlsx' | null>(null);

  const download = async (format: 'csv' | 'xlsx') => {
    setBusy(format);
    try {
      saveFile(await exportsApi.slots(format, slotExportParams({ project, resources, range, onlyVisibleRange })));
      toast.success(t('planner.exportDone'));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <details className="dropdown">
      <summary className="btn btn-sm" data-testid="slot-export-menu">
        <Icon name="download" /> {t('planner.export')}
      </summary>
      <div className="dropdown-panel">
        <p className="text-small text-muted">{t('planner.exportHint')}</p>
        <Checkbox label={t('planner.exportVisibleRange')} checked={onlyVisibleRange} onChange={setOnlyVisibleRange} />
        {resources.length > 1 && <p className="text-small text-muted">{t('planner.exportAllResources')}</p>}
        <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => void download('csv')} data-testid="slot-export-csv">
          {t('planner.exportCsv')}
        </button>
        <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => void download('xlsx')} data-testid="slot-export-xlsx">
          {t('planner.exportExcel')}
        </button>
      </div>
    </details>
  );
}
