import { useState, type FormEvent } from 'react';
import { usersApi } from '../../api/endpoints';
import { ROLES, type Role, type User } from '../../api/types';
import { confirmDialog } from '../../lib/confirm';
import { Icon } from '../../components/Icon';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { Modal } from '../../components/Modal';
import { AsyncContent, Checkbox, EmptyState, Field, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../../lib/dates';
import { notifyError } from '../../lib/errors';
import { SECTION } from '../../lib/permissions';
import { useAsync } from '../../lib/useAsync';
import { useAuthStore, useCan } from '../../stores/auth';
import { resourceName, useLookup, useLookupStore } from '../../stores/lookups';
import { toast } from '../../stores/toast';

function UserDialog({ user, onClose, onSaved }: { user: User | null; onClose: () => void; onSaved: (user: User) => void }) {
  const { t } = useI18n();
  const resources = useLookup('resources') ?? [];
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(user?.role ?? 'resource');
  const [resourceId, setResourceId] = useState<string>(user?.resource_id ? String(user.resource_id) : '');
  const [active, setActive] = useState(user?.is_active ?? true);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { email, role, resource_id: resourceId ? Number(resourceId) : null, is_active: active };
      const saved = user ? await usersApi.update(user.id, body) : await usersApi.create({ ...body, password });
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={user ? t('users.edit') : t('users.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <Field label={t('auth.email')}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
        </Field>
        {!user && (
          <Field label={t('auth.password')} hint={t('auth.passwordRule')}>
            <input type="password" value={password} minLength={8} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
          </Field>
        )}
        <Field label={t('users.role')}>
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('users.linkedResource')} hint={t('users.linkedResourceHint')}>
          <select key={resources.length} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
            <option value="">{t('common.none')}</option>
            {resources.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceName(resource)}
              </option>
            ))}
          </select>
        </Field>
        <Checkbox label={t('users.active')} checked={active} onChange={setActive} />
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await usersApi.resetPassword(user.id, password);
      toast.success(t('users.passwordReset'));
      onClose();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={t('users.resetPasswordFor', { email: user.email })} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <p className="text-muted">{t('users.resetPasswordHint')}</p>
        <Field label={t('auth.newPassword')} hint={t('auth.passwordRule')}>
          <input type="password" value={password} minLength={8} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t('users.resetPassword')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function UsersPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.groupAdmin') }, { label: t('nav.users') }]);
  const state = useAsync(() => usersApi.list(), []);
  const resources = useLookup('resources') ?? [];
  const me = useAuthStore((s) => s.user);
  const reloadUser = useAuthStore((s) => s.reloadUser);
  const canCreate = useCan(SECTION.users, 'create');
  const canUpdate = useCan(SECTION.users, 'update');
  const canDelete = useCan(SECTION.users, 'delete');
  const [editing, setEditing] = useState<User | null | 'new'>(null);
  const [resetting, setResetting] = useState<User | null>(null);

  const replace = (user: User) =>
    state.setData((list) => {
      const current = list ?? [];
      return current.some((u) => u.id === user.id) ? current.map((u) => (u.id === user.id ? user : u)) : [...current, user];
    });

  const toggleActive = async (user: User) => {
    try {
      replace(await usersApi.update(user.id, { is_active: !user.is_active }));
      toast.success(user.is_active ? t('users.deactivated') : t('users.activated'));
    } catch (error) {
      notifyError(error);
    }
  };

  const remove = async (user: User) => {
    if (!(await confirmDialog({ title: t('users.delete'), message: t('users.deleteConfirm', { email: user.email }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await usersApi.remove(user.id);
      state.setData((list) => list?.filter((u) => u.id !== user.id));
      useLookupStore.getState().invalidate('users');
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section>
      <PageHeader
        title={t('nav.users')}
        actions={
          canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Icon name="plus" /> {t('users.new')}
            </button>
          )
        }
      />
      <AsyncContent state={state}>
        {(users) =>
          users.length === 0 ? (
            <EmptyState>{t('common.empty')}</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('auth.email')}</th>
                    <th>{t('users.role')}</th>
                    <th>{t('users.linkedResource')}</th>
                    <th>{t('users.status')}</th>
                    <th>{t('users.lastLogin')}</th>
                    <th className="col-actions">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className={user.is_active ? undefined : 'row-muted'}>
                      <td>
                        {user.email}
                        {user.id === me?.id && <span className="badge badge-neutral">{t('users.you')}</span>}
                      </td>
                      <td>{t(`role.${user.role}`)}</td>
                      <td>{user.resource_id ? resourceName(resources.find((r) => r.id === user.resource_id)) : '—'}</td>
                      <td>
                        <span className={user.is_active ? 'badge badge-success' : 'badge badge-neutral'}>
                          {user.is_active ? t('users.active') : t('users.inactive')}
                        </span>
                        {user.locked_until && new Date(user.locked_until) > new Date() && (
                          <span className="badge badge-danger">{t('users.locked')}</span>
                        )}
                      </td>
                      <td>{formatDateTime(user.last_login, lang)}</td>
                      <td className="col-actions">
                        {canUpdate && (
                          <>
                            <button type="button" className="btn btn-sm" onClick={() => setEditing(user)} aria-label={`${t('common.edit')} ${user.email}`}>
                              <Icon name="edit" />
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => setResetting(user)} aria-label={`${t('users.resetPassword')} ${user.email}`} title={t('users.resetPassword')}>
                              <Icon name="key" />
                            </button>
                            {user.id !== me?.id && (
                              <button type="button" className="btn btn-sm" onClick={() => void toggleActive(user)}>
                                {user.is_active ? t('users.deactivate') : t('users.activate')}
                              </button>
                            )}
                          </>
                        )}
                        {canDelete && user.id !== me?.id && (
                          <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void remove(user)} aria-label={`${t('common.delete')} ${user.email}`}>
                            <Icon name="trash" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </AsyncContent>
      {editing && (
        <UserDialog
          user={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(user) => {
            replace(user);
            setEditing(null);
            useLookupStore.getState().invalidate('users');
            if (user.id === me?.id) void reloadUser();
          }}
        />
      )}
      {resetting && <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />}
    </section>
  );
}
