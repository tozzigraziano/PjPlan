import { useMemo, useState } from 'react';
import { permissionsApi } from '../../api/endpoints';
import { ACTIONS, ROLES, type PermissionAction, type PermissionRow, type Role } from '../../api/types';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { AsyncContent, PageHeader } from '../../components/ui';
import { hasMessage, useI18n, type MessageKey } from '../../i18n';
import { notifyError } from '../../lib/errors';
import { RESOURCE_TYPE_PREFIX, SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { useLookup } from '../../stores/lookups';
import { toast } from '../../stores/toast';

const FIELD: Record<PermissionAction, keyof PermissionRow> = {
  read: 'can_read',
  create: 'can_create',
  update: 'can_update',
  delete: 'can_delete',
  approve: 'can_approve',
  export: 'can_export',
};

// Valori noti di data_scope: solo "own" restringe i dati alla risorsa collegata all'utente
const SCOPES = ['', 'all', 'department', 'own'];

const rowKey = (row: Pick<PermissionRow, 'role' | 'resource_key'>) => `${row.role}|${row.resource_key}`;

/**
 * Matrice permessi dinamica: ruoli × chiavi di sezione (dalle righe di GET /permissions, quindi i nuovi
 * tipi risorsa compaiono automaticamente come "resource_type:<id>").
 */
function PermissionsMatrix({ initial }: { initial: PermissionRow[] }) {
  const { t } = useI18n();
  const canUpdate = useCan(SECTION.permissions, 'update');
  const resourceTypes = useLookup('resourceTypes') ?? [];
  const me = useAuthStore((s) => s.user);
  const reloadPermissions = useAuthStore((s) => s.reloadPermissions);
  const [rows, setRows] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [role, setRole] = useState<Role>('project_manager');
  const [busy, setBusy] = useState(false);

  const savedByKey = useMemo(() => new Map(saved.map((row) => [rowKey(row), row])), [saved]);
  const dirty = rows.filter((row) => JSON.stringify(row) !== JSON.stringify(savedByKey.get(rowKey(row))));
  const roleRows = rows.filter((row) => row.role === role);

  const label = (key: string) => {
    if (key.startsWith(RESOURCE_TYPE_PREFIX)) {
      const type = resourceTypes.find((rt) => `${RESOURCE_TYPE_PREFIX}${rt.id}` === key);
      return t('permissions.resourceTypeKey', { name: type?.name ?? key });
    }
    const messageKey = `section.${key}`;
    return hasMessage(messageKey) ? t(messageKey as MessageKey) : key;
  };

  const update = (target: PermissionRow, patch: Partial<PermissionRow>) =>
    setRows((current) => current.map((row) => (rowKey(row) === rowKey(target) ? { ...row, ...patch } : row)));

  const save = async () => {
    setBusy(true);
    try {
      const result = await permissionsApi.update(dirty);
      setRows(result);
      setSaved(result);
      toast.success(t('permissions.saved', { count: dirty.length }));
      if (dirty.some((row) => row.role === me?.role)) await reloadPermissions();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="tabs" role="tablist" aria-label={t('users.role')}>
        {ROLES.map((r) => {
          const changes = dirty.filter((row) => row.role === r).length;
          return (
            <button
              key={r}
              type="button"
              role="tab"
              id={`tab-${r}`}
              aria-selected={role === r}
              aria-controls="permissions-panel"
              className={role === r ? 'tab active' : 'tab'}
              onClick={() => setRole(r)}
            >
              {t(`role.${r}`)}
              {changes > 0 && <span className="tab-count">{changes}</span>}
            </button>
          );
        })}
      </div>
      <div id="permissions-panel" role="tabpanel" aria-labelledby={`tab-${role}`} className="table-wrap">
        <table className="table table-matrix" data-testid="permissions-matrix">
          <thead>
            <tr>
              <th scope="col">{t('permissions.section')}</th>
              {ACTIONS.map((action) => (
                <th key={action} scope="col" className="col-center">
                  {t(`action.${action}`)}
                </th>
              ))}
              <th scope="col">{t('permissions.dataScope')}</th>
            </tr>
          </thead>
          <tbody>
            {roleRows.map((row) => {
              const changed = dirty.some((d) => rowKey(d) === rowKey(row));
              return (
                <tr key={rowKey(row)} className={changed ? 'row-changed' : undefined} data-key={row.resource_key}>
                  <th scope="row">
                    {label(row.resource_key)}
                    <span className="text-muted text-small"> {row.resource_key}</span>
                  </th>
                  {ACTIONS.map((action) => (
                    <td key={action} className="col-center">
                      <input
                        type="checkbox"
                        checked={row[FIELD[action]] === true}
                        disabled={!canUpdate || busy}
                        onChange={(event) => update(row, { [FIELD[action]]: event.target.checked })}
                        aria-label={`${label(row.resource_key)} – ${t(`action.${action}`)}`}
                        data-action={action}
                      />
                    </td>
                  ))}
                  <td>
                    <select
                      value={row.data_scope ?? ''}
                      disabled={!canUpdate || busy}
                      onChange={(event) => update(row, { data_scope: event.target.value || null })}
                      aria-label={`${label(row.resource_key)} – ${t('permissions.dataScope')}`}
                    >
                      {[...new Set([...SCOPES, row.data_scope ?? ''])].map((scope) => (
                        <option key={scope} value={scope}>
                          {scope ? (hasMessage(`scope.${scope}`) ? t(`scope.${scope}` as MessageKey) : scope) : t('common.none')}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-muted text-small">{t('permissions.scopeHint')}</p>
      {canUpdate && (
        <div className="sticky-actions">
          <span>{dirty.length > 0 ? t('permissions.pending', { count: dirty.length }) : t('permissions.noChanges')}</span>
          <button type="button" className="btn" disabled={busy || dirty.length === 0} onClick={() => setRows(saved)}>
            {t('common.reset')}
          </button>
          <button type="button" className="btn btn-primary" disabled={busy || dirty.length === 0} onClick={() => void save()}>
            {t('common.save')}
          </button>
        </div>
      )}
    </>
  );
}

export function PermissionsPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.groupAdmin') }, { label: t('nav.permissions') }]);
  const state = useAsync(() => permissionsApi.matrix(), []);
  return (
    <section>
      <PageHeader title={t('nav.permissions')} subtitle={t('permissions.subtitle')} />
      <AsyncContent state={state}>{(rows) => <PermissionsMatrix initial={rows} />}</AsyncContent>
    </section>
  );
}
