import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { clientsApi, projectsApi } from '../api/endpoints';
import type { Client, ClientAddress } from '../api/types';
import { confirmDialog } from '../lib/confirm';
import { Icon } from '../components/Icon';
import { useBreadcrumbs } from '../lib/breadcrumbs';
import { Modal } from '../components/Modal';
import { AsyncContent, EmptyState, Field, PageHeader, ProjectStatusBadge } from '../components/ui';
import { useI18n } from '../i18n';
import { formatHours } from '../lib/dates';
import { contactsText, coordinateText, formatAddress, parseCoordinate } from '../lib/format';
import { notifyError } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { compareProjects } from '../lib/projectSort';
import { useAsync } from '../lib/useAsync';
import { useCan } from '../stores/auth';
import { useLookupStore } from '../stores/lookups';
import { toast } from '../stores/toast';
import { ProjectDialog } from './projects/ProjectDialog';

function ClientDialog({ client, onClose, onSaved }: { client: Client | null; onClose: () => void; onSaved: (c: Client) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(client?.name ?? '');
  const [contacts, setContacts] = useState(contactsText(client?.contacts));
  const [notes, setNotes] = useState(client?.notes ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = { name, contacts: contacts.trim() || null, notes: notes.trim() || null };
      const saved = client ? await clientsApi.update(client.id, body) : await clientsApi.create(body);
      toast.success(t('common.saved'));
      useLookupStore.getState().invalidate('clients');
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={client ? t('clients.edit') : t('clients.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        </Field>
        <Field label={t('clients.contacts')} hint={t('clients.contactsHint')}>
          <textarea value={contacts} onChange={(e) => setContacts(e.target.value)} rows={3} />
        </Field>
        <Field label={t('common.notes')}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </Field>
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

export function ClientsPage() {
  const { t } = useI18n();
  useBreadcrumbs([{ label: t('nav.clients') }]);
  const [q, setQ] = useState('');
  const state = useAsync(() => clientsApi.list(), []);
  const canCreate = useCan(SECTION.clients, 'create');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const filtered = state.data?.filter((client) => client.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <section>
      <PageHeader
        title={t('nav.clients')}
        actions={
          canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" /> {t('clients.new')}
            </button>
          )
        }
      />
      <div className="toolbar">
        <input type="search" placeholder={t('common.search')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <AsyncContent state={{ ...state, data: filtered }}>
        {(clients) =>
          clients.length === 0 ? (
            <EmptyState>{t('clients.empty')}</EmptyState>
          ) : (
            <ul className="card-list">
              {clients.map((client) => (
                <li key={client.id} className="card card-link">
                  <Link to={`/clients/${client.id}`}>
                    <Icon name="building" />
                    <span className="card-title">{client.name}</span>
                  </Link>
                  {client.notes && <p className="text-muted text-small">{client.notes}</p>}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
      {creating && (
        <ClientDialog client={null} onClose={() => setCreating(false)} onSaved={(client) => navigate(`/clients/${client.id}`)} />
      )}
    </section>
  );
}

function AddressDialog({
  clientId,
  address,
  onClose,
  onSaved,
}: {
  clientId: number;
  address: ClientAddress | null;
  onClose: () => void;
  onSaved: (a: ClientAddress) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    label: address?.label ?? '',
    address: address?.address ?? '',
    city: address?.city ?? '',
    postal_code: address?.postal_code ?? '',
    province: address?.province ?? '',
    country: address?.country ?? '',
    lat: coordinateText(address?.lat),
    lng: coordinateText(address?.lng),
    notes: address?.notes ?? '',
  });
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const lat = parseCoordinate(form.lat, 90);
  const lng = parseCoordinate(form.lng, 180);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!lat.ok || !lng.ok) return;
    setBusy(true);
    try {
      const { lat: _lat, lng: _lng, ...text } = form;
      const body = {
        ...Object.fromEntries(Object.entries(text).map(([key, value]) => [key, key === 'address' ? value : value.trim() || null])),
        lat: lat.value,
        lng: lng.value,
      };
      const saved = address
        ? await clientsApi.updateAddress(clientId, address.id, body)
        : await clientsApi.createAddress(clientId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={address ? t('addresses.edit') : t('addresses.new')} onClose={onClose} busy={busy}>
      <form className="form form-grid" onSubmit={submit}>
        <Field label={t('addresses.label')}>
          <input value={form.label} onChange={set('label')} maxLength={200} />
        </Field>
        <Field label={t('addresses.address')} className="span-2">
          <input value={form.address} onChange={set('address')} required maxLength={500} />
        </Field>
        <Field label={t('addresses.city')}>
          <input value={form.city} onChange={set('city')} maxLength={200} />
        </Field>
        <Field label={t('addresses.postalCode')}>
          <input value={form.postal_code} onChange={set('postal_code')} maxLength={20} />
        </Field>
        <Field label={t('addresses.province')}>
          <input value={form.province} onChange={set('province')} maxLength={100} />
        </Field>
        <Field label={t('addresses.country')}>
          <input value={form.country} onChange={set('country')} maxLength={100} />
        </Field>
        <Field label={t('addresses.lat')} hint={lat.ok ? t('addresses.coordinatesHint') : t('addresses.latInvalid')}>
          <input value={form.lat} onChange={set('lat')} inputMode="decimal" placeholder="45.4642" aria-invalid={!lat.ok} />
        </Field>
        <Field label={t('addresses.lng')} hint={lng.ok ? undefined : t('addresses.lngInvalid')}>
          <input value={form.lng} onChange={set('lng')} inputMode="decimal" placeholder="9.1900" aria-invalid={!lng.ok} />
        </Field>
        <Field label={t('common.notes')} className="span-2">
          <textarea value={form.notes} onChange={set('notes')} rows={2} />
        </Field>
        <div className="form-actions span-2">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !lat.ok || !lng.ok}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ClientDetailPage() {
  const { t, lang } = useI18n();
  const clientId = Number(useParams().clientId);
  const navigate = useNavigate();
  const client = useAsync(() => clientsApi.get(clientId), [clientId]);
  const addresses = useAsync(() => clientsApi.addresses(clientId), [clientId]);
  const canReadProjects = useCan(SECTION.projects);
  const projects = useAsync(() => (canReadProjects ? projectsApi.list({ client_id: clientId }) : Promise.resolve([])), [clientId, canReadProjects]);
  const canUpdate = useCan(SECTION.clients, 'update');
  const canDelete = useCan(SECTION.clients, 'delete');
  const canCreateAddress = useCan(SECTION.clients, 'create');
  const canCreateProject = useCan(SECTION.projects, 'create');
  const [editing, setEditing] = useState(false);
  const [editingAddress, setEditingAddress] = useState<ClientAddress | 'new' | null>(null);
  const [creatingProject, setCreatingProject] = useState(false);
  useBreadcrumbs([{ label: t('nav.clients'), to: '/clients' }, { label: client.data?.name ?? '…' }]);

  const removeClient = async () => {
    if (!client.data) return;
    if (!(await confirmDialog({ title: t('clients.delete'), message: t('clients.deleteConfirm', { name: client.data.name }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await clientsApi.remove(clientId);
      useLookupStore.getState().invalidate('clients');
      toast.success(t('common.deleted'));
      navigate('/clients');
    } catch (error) {
      notifyError(error);
    }
  };

  const removeAddress = async (address: ClientAddress) => {
    if (!(await confirmDialog({ title: t('addresses.delete'), message: t('common.deleteConfirm', { name: address.label ?? address.address }), danger: true, confirmLabel: t('common.delete') })))
      return;
    try {
      await clientsApi.removeAddress(clientId, address.id);
      addresses.setData((list) => list?.filter((item) => item.id !== address.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <AsyncContent state={client}>
      {(data) => (
        <section>
          <PageHeader
            title={data.name}
            actions={
              <>
                {canUpdate && (
                  <button type="button" className="btn" onClick={() => setEditing(true)}>
                    <Icon name="edit" /> {t('common.edit')}
                  </button>
                )}
                {canDelete && (
                  <button type="button" className="btn btn-danger-ghost" onClick={() => void removeClient()}>
                    <Icon name="trash" /> {t('common.delete')}
                  </button>
                )}
              </>
            }
          />
          <div className="detail-grid">
            <div className="panel">
              <h2>{t('clients.info')}</h2>
              <dl className="info-list">
                <dt>{t('clients.contacts')}</dt>
                <dd className="pre-wrap">{contactsText(data.contacts) || '—'}</dd>
                <dt>{t('common.notes')}</dt>
                <dd className="pre-wrap">{data.notes || '—'}</dd>
              </dl>
            </div>
            <div className="panel">
              <div className="panel-header">
                <h2>{t('addresses.title')}</h2>
                {canCreateAddress && (
                  <button type="button" className="btn btn-sm" onClick={() => setEditingAddress('new')}>
                    <Icon name="plus" /> {t('addresses.new')}
                  </button>
                )}
              </div>
              <AsyncContent state={addresses}>
                {(list) =>
                  list.length === 0 ? (
                    <EmptyState>{t('addresses.empty')}</EmptyState>
                  ) : (
                    <ul className="simple-list">
                      {list.map((address) => (
                        <li key={address.id}>
                          <div>
                            <strong>{address.label ?? t('addresses.address')}</strong>
                            <p className="text-muted text-small">{formatAddress(address)}</p>
                            <p className="text-muted text-small">
                              {address.lat !== null && address.lng !== null
                                ? t('addresses.coordinates', { lat: address.lat, lng: address.lng })
                                : t('addresses.noCoordinates')}
                            </p>
                          </div>
                          <div className="row-actions">
                            {canUpdate && (
                              <button type="button" className="btn btn-sm" onClick={() => setEditingAddress(address)} aria-label={`${t('common.edit')} ${address.label ?? address.address}`}>
                                <Icon name="edit" />
                              </button>
                            )}
                            {canDelete && (
                              <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => void removeAddress(address)} aria-label={`${t('common.delete')} ${address.label ?? address.address}`}>
                                <Icon name="trash" />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )
                }
              </AsyncContent>
            </div>
          </div>

          {canReadProjects && (
            <div className="panel">
              <div className="panel-header">
                <h2>{t('nav.projects')}</h2>
                {canCreateProject && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => setCreatingProject(true)}>
                    <Icon name="plus" /> {t('projects.new')}
                  </button>
                )}
              </div>
              <AsyncContent state={projects}>
                {(list) =>
                  list.length === 0 ? (
                    <EmptyState>{t('projects.emptyForClient')}</EmptyState>
                  ) : (
                    <ul className="simple-list">
                      {[...list].sort(compareProjects).map((project) => (
                        <li key={project.id}>
                          <Link to={`/projects/${project.id}`} className="list-link">
                            <Icon name="folder" /> {project.code ? `${project.code} · ` : ''}
                            {project.name}
                          </Link>
                          {project.client_code && (
                            <span className="badge badge-neutral" data-testid={`client-project-client-code-${project.id}`} title={t('projects.clientCode')}>
                              {t('projects.clientCode')}: {project.client_code}
                            </span>
                          )}
                          <span className="text-muted text-small">
                            {t('projects.plannedHoursShort', { hours: formatHours(project.planned_hours, lang) })}
                          </span>
                          <ProjectStatusBadge status={project.status} />
                        </li>
                      ))}
                    </ul>
                  )
                }
              </AsyncContent>
            </div>
          )}

          {editing && (
            <ClientDialog
              client={data}
              onClose={() => setEditing(false)}
              onSaved={(saved) => {
                client.setData(saved);
                setEditing(false);
              }}
            />
          )}
          {editingAddress && (
            <AddressDialog
              clientId={clientId}
              address={editingAddress === 'new' ? null : editingAddress}
              onClose={() => setEditingAddress(null)}
              onSaved={(saved) => {
                addresses.setData((list) =>
                  list?.some((item) => item.id === saved.id) ? list.map((item) => (item.id === saved.id ? saved : item)) : [...(list ?? []), saved],
                );
                setEditingAddress(null);
              }}
            />
          )}
          {creatingProject && (
            <ProjectDialog
              project={null}
              defaultClientId={clientId}
              onClose={() => setCreatingProject(false)}
              onSaved={(project) => navigate(`/projects/${project.id}`)}
            />
          )}
        </section>
      )}
    </AsyncContent>
  );
}
