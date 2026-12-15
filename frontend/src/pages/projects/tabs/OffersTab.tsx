import { useState, type FormEvent } from 'react';
import { offersApi } from '../../../api/endpoints';
import { OFFER_STATUSES, type Offer, type OfferLine, type OfferStatus } from '../../../api/types';
import { Icon } from '../../../components/Icon';
import { Markdown } from '../../../components/Markdown';
import { MarkdownTextarea } from '../../../components/MarkdownTextarea';
import { Modal } from '../../../components/Modal';
import { AsyncContent, EmptyState, Field } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { confirmDialog } from '../../../lib/confirm';
import { formatHours } from '../../../lib/dates';
import { executionPeriod, formatMoney, lineCost, offerTotals } from '../../../lib/offers';
import { SECTION } from '../../../lib/permissions';
import { useAsync } from '../../../lib/useAsync';
import { useCan } from '../../../stores/auth';
import { toast } from '../../../stores/toast';
import { numberOrNull, textOrNull } from '../../../lib/forms';
import { EditDeleteButtons, FormActions, type ProjectTabProps } from './shared';
import { AttachmentsPanel } from './AttachmentsTab';

const withTotals = (offer: Offer, lines: OfferLine[]): Offer => {
  const sorted = [...lines].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  const totals = offerTotals(sorted);
  return { ...offer, lines: sorted, total_hours: totals.hours, total_cost: totals.cost };
};

function OfferDialog({ projectId, offer, onClose, onSaved, onFail }: { projectId: number; offer: Offer | null; onClose: () => void; onSaved: (offer: Offer) => void; onFail: (error: unknown) => void }) {
  const { t } = useI18n();
  const [title, setTitle] = useState(offer?.title ?? '');
  const [code, setCode] = useState(offer?.code ?? '');
  const [status, setStatus] = useState<OfferStatus>(offer?.status ?? 'in-corso');
  const [start, setStart] = useState(offer?.execution_start ?? '');
  const [end, setEnd] = useState(offer?.execution_end ?? '');
  const [notes, setNotes] = useState(offer?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const periodInvalid = start !== '' && end !== '' && start > end;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (periodInvalid) return;
    setBusy(true);
    try {
      const body = {
        title: title.trim(),
        code: textOrNull(code),
        status,
        execution_start: start || null,
        execution_end: end || null,
        notes: textOrNull(notes),
      };
      const saved = offer ? await offersApi.update(projectId, offer.id, body) : await offersApi.create(projectId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={offer ? t('offers.edit') : t('offers.new')} onClose={onClose} busy={busy}>
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          <Field label={t('offers.titleLabel')} className="span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} data-testid="offer-title" />
          </Field>
          <Field label={t('offers.code')}>
            <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={100} data-testid="offer-code" />
          </Field>
          <Field label={t('common.status')}>
            <select value={status} onChange={(e) => setStatus(e.target.value as OfferStatus)} data-testid="offer-status">
              {OFFER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`offerStatus.${value}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('offers.executionStart')} hint={t('offers.executionHint')}>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} data-testid="offer-start" />
          </Field>
          <Field label={t('offers.executionEnd')}>
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} data-testid="offer-end" />
          </Field>
          {periodInvalid && (
            <p className="form-error span-2" role="alert">
              {t('offers.periodInvalid')}
            </p>
          )}
          <Field label={t('common.notes')} className="span-2" hint={t('common.markdownHint')}>
            <MarkdownTextarea value={notes} onValueChange={setNotes} rows={6} maxLength={100000} data-testid="offer-notes" />
          </Field>
        </div>
        <FormActions busy={busy || periodInvalid} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function LineDialog({ offerId, line, nextOrder, onClose, onSaved, onFail }: { offerId: number; line: OfferLine | null; nextOrder: number; onClose: () => void; onSaved: (line: OfferLine) => void; onFail: (error: unknown) => void }) {
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState(line?.phase ?? '');
  const [hours, setHours] = useState(line ? String(line.estimated_hours) : '');
  const [unitCost, setUnitCost] = useState(line ? String(line.unit_cost) : '');
  const [order, setOrder] = useState(String(line?.sort_order ?? nextOrder));
  const [notes, setNotes] = useState(line?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const preview = lineCost({ estimated_hours: numberOrNull(hours) ?? 0, unit_cost: numberOrNull(unitCost) ?? 0 });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const body = {
        phase: phase.trim(),
        estimated_hours: numberOrNull(hours) ?? 0,
        unit_cost: numberOrNull(unitCost) ?? 0,
        sort_order: numberOrNull(order) ?? 0,
        notes: textOrNull(notes),
      };
      const saved = line ? await offersApi.updateLine(offerId, line.id, body) : await offersApi.createLine(offerId, body);
      toast.success(t('common.saved'));
      onSaved(saved);
    } catch (error) {
      onFail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={line ? t('offers.editLine') : t('offers.newLine')} onClose={onClose} busy={busy} size="sm">
      <form className="form" onSubmit={submit}>
        <Field label={t('offers.phase')}>
          <input value={phase} onChange={(e) => setPhase(e.target.value)} required maxLength={200} />
        </Field>
        <div className="form-grid">
          <Field label={t('offers.estimatedHours')}>
            <input type="number" min={0} step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
          </Field>
          <Field label={t('offers.unitCost')} hint={t('offers.unitCostHint')}>
            <input type="number" min={0} step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
          </Field>
          <Field label={t('common.order')}>
            <input type="number" step="1" value={order} onChange={(e) => setOrder(e.target.value)} />
          </Field>
          <p className="stat-inline">
            {t('offers.lineCost')}: <strong>{formatMoney(preview, lang)}</strong>
          </p>
        </div>
        <Field label={t('common.notes')}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={10000} />
        </Field>
        <FormActions busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

/** Offerte del progetto con righe di fase, totali (ore e costo) e copia. */
export function OffersTab({ project, open, onFail }: ProjectTabProps) {
  const { t, lang } = useI18n();
  const canCreate = useCan(SECTION.offers, 'create') && open;
  const canUpdate = useCan(SECTION.offers, 'update') && open;
  const canDelete = useCan(SECTION.offers, 'delete') && open;
  const canReadAttachments = useCan(SECTION.attachments);
  const state = useAsync(() => offersApi.list(project.id), [project.id]);
  const [offerDialog, setOfferDialog] = useState<Offer | 'new' | null>(null);
  const [lineDialog, setLineDialog] = useState<{ offer: Offer; line: OfferLine | null } | null>(null);

  const replaceOffer = (offer: Offer) =>
    state.setData((list) => {
      const current = list ?? [];
      return current.some((entry) => entry.id === offer.id) ? current.map((entry) => (entry.id === offer.id ? offer : entry)) : [...current, offer];
    });

  const removeOffer = async (offer: Offer) => {
    if (!(await confirmDialog({ title: t('offers.delete'), message: t('common.deleteConfirm', { name: offer.title }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await offersApi.remove(project.id, offer.id);
      state.setData((list) => list?.filter((entry) => entry.id !== offer.id));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  const copyOffer = async (offer: Offer) => {
    try {
      replaceOffer(await offersApi.copy(offer.id, `${offer.title} (${t('offers.copySuffix')})`.slice(0, 200)));
      toast.success(t('offers.copied'));
    } catch (error) {
      onFail(error);
    }
  };

  const removeLine = async (offer: Offer, line: OfferLine) => {
    if (!(await confirmDialog({ title: t('offers.deleteLine'), message: t('common.deleteConfirm', { name: line.phase }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await offersApi.removeLine(offer.id, line.id);
      replaceOffer(withTotals(offer, offer.lines.filter((entry) => entry.id !== line.id)));
      toast.success(t('common.deleted'));
    } catch (error) {
      onFail(error);
    }
  };

  return (
    <div className="panel" data-testid="tab-offers">
      <div className="panel-header">
        <h2>{t('offers.title')}</h2>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setOfferDialog('new')} data-testid="offer-new">
            <Icon name="plus" /> {t('offers.new')}
          </button>
        )}
      </div>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('offers.empty')}</EmptyState>
          ) : (
            <ul className="record-list">
              {list.map((offer) => (
                <li key={offer.id} className="record" data-testid={`offer-${offer.id}`}>
                  <div className="record-head">
                    <strong>{offer.title}</strong>
                    {offer.code && <code data-testid={`offer-${offer.id}-code`}>{offer.code}</code>}
                    <span className={`badge badge-offer-${offer.status}`} data-testid={`offer-${offer.id}-status`}>
                      {t(`offerStatus.${offer.status}`)}
                    </span>
                    <span className="text-muted text-small">
                      {t('offers.totals', { hours: formatHours(offer.total_hours, lang), cost: formatMoney(offer.total_cost, lang) })}
                    </span>
                    <span className="push-left row-actions">
                      {canCreate && (
                        <button type="button" className="btn btn-sm" onClick={() => void copyOffer(offer)} aria-label={`${t('offers.copy')} ${offer.title}`} title={t('offers.copy')}>
                          <Icon name="copy" />
                        </button>
                      )}
                      <EditDeleteButtons name={offer.title} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setOfferDialog(offer)} onDelete={() => void removeOffer(offer)} />
                    </span>
                  </div>
                  {(offer.execution_start || offer.execution_end) && (
                    <p className="text-small" data-testid={`offer-${offer.id}-period`}>
                      <strong>{t('offers.executionPeriod')}:</strong> {executionPeriod(offer, lang)}
                    </p>
                  )}
                  {offer.notes && <Markdown source={offer.notes} />}
                  {offer.lines.length === 0 ? (
                    <p className="text-muted text-small">{t('offers.noLines')}</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>{t('offers.phase')}</th>
                            <th className="col-num">{t('offers.estimatedHours')}</th>
                            <th className="col-num">{t('offers.unitCost')}</th>
                            <th className="col-num">{t('offers.lineCost')}</th>
                            <th>{t('common.notes')}</th>
                            <th className="col-actions">{t('common.actions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {offer.lines.map((line) => (
                            <tr key={line.id}>
                              <td>{line.phase}</td>
                              <td className="col-num">{formatHours(line.estimated_hours, lang)}</td>
                              <td className="col-num">{formatMoney(line.unit_cost, lang)}</td>
                              <td className="col-num">{formatMoney(lineCost(line), lang)}</td>
                              <td className="pre-wrap">{line.notes ?? '—'}</td>
                              <td className="col-actions">
                                <EditDeleteButtons name={line.phase} canEdit={canUpdate} canDelete={canDelete} onEdit={() => setLineDialog({ offer, line })} onDelete={() => void removeLine(offer, line)} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <th>{t('offers.total')}</th>
                            <th className="col-num" data-testid={`offer-${offer.id}-hours`}>{formatHours(offer.total_hours, lang)}</th>
                            <th />
                            <th className="col-num" data-testid={`offer-${offer.id}-cost`}>{formatMoney(offer.total_cost, lang)}</th>
                            <th colSpan={2} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                  {canCreate && (
                    <div className="record-actions">
                      <button type="button" className="btn btn-sm" onClick={() => setLineDialog({ offer, line: null })} data-testid={`offer-${offer.id}-add-line`}>
                        <Icon name="plus" /> {t('offers.newLine')}
                      </button>
                    </div>
                  )}
                  {canReadAttachments && <AttachmentsPanel project={project} open={open} onFail={onFail} offerId={offer.id} />}
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
      {offerDialog && (
        <OfferDialog
          projectId={project.id}
          offer={offerDialog === 'new' ? null : offerDialog}
          onClose={() => setOfferDialog(null)}
          onFail={onFail}
          onSaved={(saved) => {
            replaceOffer(saved);
            setOfferDialog(null);
          }}
        />
      )}
      {lineDialog && (
        <LineDialog
          offerId={lineDialog.offer.id}
          line={lineDialog.line}
          nextOrder={Math.max(-1, ...lineDialog.offer.lines.map((line) => line.sort_order)) + 1}
          onClose={() => setLineDialog(null)}
          onFail={onFail}
          onSaved={(saved) => {
            const { offer } = lineDialog;
            const lines = offer.lines.some((entry) => entry.id === saved.id) ? offer.lines.map((entry) => (entry.id === saved.id ? saved : entry)) : [...offer.lines, saved];
            replaceOffer(withTotals(offer, lines));
            setLineDialog(null);
          }}
        />
      )}
    </div>
  );
}
