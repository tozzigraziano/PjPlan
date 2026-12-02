import { useState } from 'react';
import { tasksApi } from '../api/endpoints';
import type { Task, TaskStatus } from '../api/types';
import { useI18n } from '../i18n';
import { useBoardStore } from '../stores/board';
import { toast } from '../stores/toast';
import { notifyError } from './errors';
import { changeTaskStatus } from './kanban';

/**
 * Cambio di stato di un task dalle viste (Kanban, Revisione attività): aggiornamento ottimistico della cache condivisa
 * con rollback e toast di esito/errore (i toast sono già una regione live per gli screen reader).
 */
export function useStatusChange() {
  const { t } = useI18n();
  const [busy, setBusy] = useState<Set<number>>(new Set());

  const move = async (task: Task, status: TaskStatus) => {
    if (task.status === status || busy.has(task.id)) return;
    setBusy((current) => new Set(current).add(task.id));
    const result = await changeTaskStatus(task, status, {
      update: (id, body) => tasksApi.update(id, body),
      apply: (next) => useBoardStore.getState().patchTask(next),
    });
    setBusy((current) => {
      const next = new Set(current);
      next.delete(task.id);
      return next;
    });
    if (result.ok) toast.success(t('kanban.moved', { name: task.name, status: t(`taskStatus.${status}`) }));
    else notifyError(result.error);
  };

  return { move, busy };
}
