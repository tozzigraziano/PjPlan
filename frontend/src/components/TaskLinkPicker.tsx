import { useId, useState } from 'react';
import type { Task } from '../api/types';
import { useI18n } from '../i18n';
import { filterLinkCandidates } from '../lib/taskLinks';

interface TaskLinkPickerProps {
  label: string;
  hint: string;
  /** Task selezionabili (già limitati allo stesso progetto e senza il task stesso). */
  candidates: readonly Task[];
  value: readonly number[];
  onChange: (ids: number[]) => void;
  name: string;
}

/** Selezione multipla di task: elenco di caselle con filtro per nome e riepilogo a "chip" dei task scelti. */
export function TaskLinkPicker({ label, hint, candidates, value, onChange, name }: TaskLinkPickerProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const hintId = useId();
  const visible = filterLinkCandidates(candidates, query, value);
  const selected = candidates.filter((task) => value.includes(task.id));
  const toggle = (taskId: number) => onChange(value.includes(taskId) ? value.filter((item) => item !== taskId) : [...value, taskId]);

  return (
    <fieldset className="fieldset span-2 task-link-picker" aria-describedby={hintId} data-testid={`link-picker-${name}`}>
      <legend>{label}</legend>
      <div className="chip-row" aria-live="polite">
        {selected.length === 0 && <span className="text-muted text-small">{t('tasks.linksNone')}</span>}
        {selected.map((task) => (
          <span className="chip" key={task.id}>
            {task.name}
            <button type="button" className="chip-remove" onClick={() => toggle(task.id)} aria-label={t('tasks.linksRemove', { name: task.name })}>
              ×
            </button>
          </span>
        ))}
      </div>
      {candidates.length > 0 ? (
        <>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('tasks.linksFilter')}
            aria-label={`${label}: ${t('tasks.linksFilter')}`}
          />
          <ul className="check-list" aria-label={label}>
            {visible.map((task) => (
              <li key={task.id}>
                <label className="checkbox">
                  <input type="checkbox" checked={value.includes(task.id)} onChange={() => toggle(task.id)} name={`${name}-${task.id}`} />
                  <span>{task.name}</span>
                </label>
              </li>
            ))}
            {visible.length === 0 && <li className="text-muted text-small">{t('tasks.linksNoMatch')}</li>}
          </ul>
        </>
      ) : (
        <p className="text-muted text-small">{t('tasks.linksNoCandidates')}</p>
      )}
      <p className="field-hint" id={hintId}>
        {hint}
      </p>
    </fieldset>
  );
}
