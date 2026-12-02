import { Link } from 'react-router-dom';
import { commentsApi, projectsApi } from '../../../api/endpoints';
import type { Task, TaskComment } from '../../../api/types';
import { CommentText } from '../../../components/CommentText';
import { AsyncContent, EmptyState } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { formatDateTime } from '../../../lib/dates';
import { mapLimit, useAsync } from '../../../lib/useAsync';
import type { ProjectTabProps } from './shared';

interface ProjectComment extends TaskComment {
  task: Task;
}

/** Commenti del progetto: i commenti sono dei task, qui raccolti (sola lettura) dal più recente; si scrivono nel dettaglio task. */
export function CommentsTab({ project }: ProjectTabProps) {
  const { t, lang } = useI18n();
  const state = useAsync<ProjectComment[]>(async () => {
    const tasks = await projectsApi.tasks(project.id);
    const lists = await mapLimit(tasks, 4, async (task) => (await commentsApi.list(task.id)).map((comment) => ({ ...comment, task })));
    return lists.flat().sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
  }, [project.id]);

  return (
    <div className="panel" data-testid="tab-comments">
      <div className="panel-header">
        <h2>{t('comments.projectTitle')}</h2>
      </div>
      <p className="text-muted text-small">{t('comments.projectHint')}</p>
      <AsyncContent state={state}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState>{t('comments.empty')}</EmptyState>
          ) : (
            <ul className="comment-list">
              {list.map((comment) => (
                <li key={comment.id} className="comment">
                  <div className="comment-head">
                    <strong>{comment.author_email}</strong>
                    <span className="text-muted text-small">{formatDateTime(comment.created_at, lang)}</span>
                    <Link className="strong-link push-left" to={`/projects/${project.id}/tasks/${comment.task.id}`}>
                      {comment.task.name}
                    </Link>
                  </div>
                  <CommentText content={comment.content} mentions={comment.mentions} />
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </div>
  );
}
