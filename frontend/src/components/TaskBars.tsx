import type { Task } from '../api/types';
import { useI18n } from '../i18n';
import { formatHours } from '../lib/dates';
import { computeBarScale, shareOfPlanned } from '../lib/progress';

type BarTask = Pick<
  Task,
  'planned_hours' | 'allocated_hours' | 'unallocated_hours' | 'logged_hours' | 'over_planned' | 'excess_hours'
>;

interface TaskBarsProps {
  task: BarTask;
  /** Variante compatta per righe/card: barre sottili e una riga di testo riassuntiva. */
  compact?: boolean;
}

/**
 * Le tre barre visive obbligatorie del task (specifica, sezione 6):
 * 1. durata totale (planned_hours) = contenitore di riferimento del 100%;
 * 2. durata assegnata (allocated_hours) con il residuo non assegnato evidenziato;
 * 3. durata completata (logged_hours) con l'eccedenza oltre il pianificato evidenziata.
 * La traccia è scalata su max(pianificate, assegnate, consuntivate); il marcatore indica il 100% pianificato.
 */
export function TaskBars({ task, compact = false }: TaskBarsProps) {
  const { t, lang } = useI18n();
  const h = (value: number) => formatHours(value, lang);
  const scale = computeBarScale({ planned: task.planned_hours, allocated: task.allocated_hours, logged: task.logged_hours });
  const overAllocated = Math.max(0, task.allocated_hours - task.planned_hours);
  const showMarker = scale.plannedPct > 0 && scale.plannedPct < 100;
  const marker = showMarker ? <span className="bar-marker" style={{ left: `${scale.plannedPct}%` }} /> : null;

  const plannedLabel = t('bars.plannedLabel', { hours: h(task.planned_hours) });
  const allocatedLabel = t('bars.allocatedLabel', {
    hours: h(task.allocated_hours),
    pct: shareOfPlanned(task.allocated_hours, task.planned_hours),
    unallocated: h(task.unallocated_hours),
  });
  const loggedLabel = t('bars.loggedLabel', {
    hours: h(task.logged_hours),
    pct: shareOfPlanned(task.logged_hours, task.planned_hours),
  });
  const excessLabel = task.over_planned ? t('bars.excessLabel', { hours: h(task.excess_hours) }) : null;

  return (
    <div className={compact ? 'task-bars compact' : 'task-bars'} data-testid="task-bars">
      <div className="bar-row" data-bar="planned">
        {!compact && <span className="bar-label">{plannedLabel}</span>}
        <div className="bar-track" role="img" aria-label={plannedLabel}>
          <span className="bar-seg seg-planned" style={{ width: `${scale.plannedPct}%` }} />
        </div>
      </div>

      <div className="bar-row" data-bar="allocated">
        {!compact && (
          <span className="bar-label">
            {allocatedLabel}
            {overAllocated > 0 && <strong className="text-warning"> · {t('bars.overAllocated', { hours: h(overAllocated) })}</strong>}
          </span>
        )}
        <div className="bar-track" role="img" aria-label={allocatedLabel}>
          <span className="bar-seg seg-allocated" style={{ width: `${scale.allocatedPct}%` }} data-testid="bar-allocated" />
          <span
            className="bar-seg seg-unallocated"
            style={{ width: `${scale.unallocatedPct}%` }}
            title={t('bars.unallocatedTitle', { hours: h(task.unallocated_hours) })}
            data-testid="bar-unallocated"
          />
          <span className="bar-seg seg-over-allocated" style={{ width: `${scale.overAllocatedPct}%` }} />
          {marker}
        </div>
      </div>

      <div className={task.over_planned ? 'bar-row is-excess' : 'bar-row'} data-bar="logged">
        {!compact && (
          <span className="bar-label">
            {loggedLabel}
            {excessLabel && (
              <strong className="excess-label" data-testid="excess-label">
                {' '}
                · {excessLabel}
              </strong>
            )}
          </span>
        )}
        <div className="bar-track" role="img" aria-label={excessLabel ? `${loggedLabel} · ${excessLabel}` : loggedLabel}>
          <span className="bar-seg seg-logged" style={{ width: `${scale.loggedPct}%` }} data-testid="bar-logged" />
          <span className="bar-seg seg-excess" style={{ width: `${scale.excessPct}%` }} data-testid="bar-excess" />
          {marker}
        </div>
      </div>

      {compact && (
        <p className="bar-summary">
          <span>{t('bars.compactSummary', { planned: h(task.planned_hours), allocated: h(task.allocated_hours), logged: h(task.logged_hours) })}</span>
          {task.unallocated_hours > 0 && <span className="text-muted"> · {t('bars.unallocatedShort', { hours: h(task.unallocated_hours) })}</span>}
          {excessLabel && (
            <strong className="excess-label" data-testid="excess-label">
              {' '}
              · {excessLabel}
            </strong>
          )}
        </p>
      )}
    </div>
  );
}
