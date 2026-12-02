import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { utilsApi } from '../../api/endpoints';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Loading, PageHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { countWarnings, DAYS_AHEAD_OPTIONS, DEFAULT_DAYS_AHEAD, groupWarnings, type AlertItem } from '../../lib/alerts';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import { formatDate, formatDateTime, formatHours } from '../../lib/dates';
import { useAsync } from '../../lib/useAsync';
import { useAlertsStore } from '../../stores/alerts';

const LINK_LABEL = { project: 'alerts.linkProject', resource: 'alerts.linkResource', task: 'alerts.linkTask' } as const;

function AlertRow({ item }: { item: AlertItem }) {
  const { t, lang } = useI18n();
  // Parametri numerici e date sono formattati qui, nella lingua dell'interfaccia
  const params = Object.fromEntries(
    Object.entries(item.params).map(([key, value]) => {
      if (key === 'date' && typeof value === 'string') return [key, formatDate(value, lang)];
      if (['hours', 'planned', 'logged', 'excess'].includes(key) && typeof value === 'number') return [key, formatHours(value, lang)];
      return [key, value];
    }),
  );
  return (
    <li className={`alert-item alert-${item.severity}`} data-testid="alert-item">
      <Icon name="alert" />
      <div className="alert-body">
        <p>
          {item.kindKey && <span className="badge badge-neutral">{t(item.kindKey)}</span>} {t(item.messageKey, params)}
        </p>
        <p className="alert-links text-small">
          <Link to={item.to}>{t('alerts.open')}</Link>
          {item.extraLinks.map((link) => (
            <Link key={link.to} to={link.to}>
              {t(LINK_LABEL[link.kind])}
            </Link>
          ))}
        </p>
      </div>
    </li>
  );
}

/** Avvisi correnti (GET /utils/warnings) raggruppati per tipo, con filtro sui giorni di anticipo e collegamenti alle entità. */
export function AlertsPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('nav.alerts') }]);
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get('days'));
  const days = (DAYS_AHEAD_OPTIONS as readonly number[]).includes(requested) ? requested : DEFAULT_DAYS_AHEAD;
  const state = useAsync(() => utilsApi.warnings({ days }), [days]);
  const warnings = state.data;
  const setCount = useAlertsStore((store) => store.setCount);

  // Mantiene allineato il badge del menu (calcolato sulla finestra predefinita)
  useEffect(() => {
    if (warnings && days === DEFAULT_DAYS_AHEAD) setCount(countWarnings(warnings));
  }, [warnings, days, setCount]);

  const groups = warnings ? groupWarnings(warnings) : [];

  return (
    <section className="alerts-page">
      <PageHeader title={t('nav.alerts')} subtitle={t('alerts.subtitle')} />
      <div className="toolbar" role="group" aria-label={t('alerts.filters')}>
        <label className="inline-field">
          <span>{t('alerts.daysAhead')}</span>
          <select
            value={days}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              if (Number(e.target.value) === DEFAULT_DAYS_AHEAD) next.delete('days');
              else next.set('days', e.target.value);
              setParams(next, { replace: true });
            }}
            data-testid="alerts-days"
          >
            {DAYS_AHEAD_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {t('alerts.daysOption', { days: option })}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-sm" onClick={() => void state.reload()} disabled={state.loading} data-testid="alerts-refresh">
          <Icon name="refresh" /> {t('common.refresh')}
        </button>
        {warnings && (
          <span className="text-muted text-small" aria-live="polite">
            {t('alerts.window', { from: formatDate(warnings.from, lang), to: formatDate(warnings.to, lang) })} · {t('alerts.updated', { time: formatDateTime(warnings.generated_at, lang) })}
          </span>
        )}
      </div>

      {state.error && !warnings ? (
        <ErrorState error={state.error} onRetry={() => void state.reload()} />
      ) : !warnings ? (
        <Loading />
      ) : groups.length === 0 ? (
        <EmptyState>
          <Icon name="check" size={28} />
          <p>{t('alerts.none')}</p>
        </EmptyState>
      ) : (
        <>
          <p className="visually-hidden" role="status">
            {t('alerts.total', { count: countWarnings(warnings) })}
          </p>
          <div className="alert-groups">
            {groups.map((group) => (
              <section key={group.type} className="card alert-group" aria-labelledby={`alerts-${group.type}`} data-testid={`alerts-group-${group.type}`}>
                <h2 id={`alerts-${group.type}`} className="alert-group-title">
                  {t(group.titleKey)} <span className="badge badge-neutral">{group.items.length}</span>
                </h2>
                <ul className="alert-list">
                  {group.items.map((item) => (
                    <AlertRow key={item.key} item={item} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
