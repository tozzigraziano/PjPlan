import { Navigate, useParams } from 'react-router-dom';
import { tasksApi } from '../../api/endpoints';
import { AsyncContent } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';

/** Link breve /tasks/:id (usato dalle notifiche): risolve il progetto del task e rimanda al suo dettaglio. */
export function TaskRedirect() {
  const taskId = Number(useParams().taskId);
  const state = useAsync(() => tasksApi.get(taskId), [taskId]);
  return (
    <AsyncContent state={state}>
      {(task) => <Navigate to={`/projects/${task.project_id}/tasks/${task.id}`} replace />}
    </AsyncContent>
  );
}
