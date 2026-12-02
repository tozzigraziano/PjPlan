import { useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Project, Resource, Slot, Task } from '../../api/types';
import { EmptyState } from '../../components/ui';
import { useI18n } from '../../i18n';
import { DAY_WIDTH, type PlannerView, type TimelineRange } from '../../lib/planner';
import { PlannerGrid, type DragPayload } from '../planning/PlannerGrid';
import { useResourceLanes } from './useResourceLanes';

interface ResourceGanttProps {
  resources: readonly Resource[];
  projects: readonly Project[];
  tasks: readonly Task[];
  slots: readonly Slot[];
  view: PlannerView;
  range: TimelineRange;
  projectId: number | null;
  resourceId: number | null;
  showHidden: boolean;
}

const noop = () => undefined;
const never = () => false;

/**
 * Gantt per risorsa: una corsia per risorsa con i suoi slot nel tempo, festività, assenze approvate, permessi e blocchi
 * trasferte. Riusa la griglia e i calcoli del planner in sola lettura (nessun trascinamento): per modificare gli slot
 * si usa la Pianificazione; cliccando uno slot si apre il task.
 */
export function ResourceGantt({ resources, projects, tasks, slots, view, range, projectId, resourceId, showHidden }: ResourceGanttProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const dragRef = useRef<DragPayload | null>(null);
  const { lanes, holidays } = useResourceLanes({ resources, slots, tasks, range, projectId, resourceId, showHidden });
  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const projectsById = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const empty = useMemo(() => new Set<number>(), []);

  if (lanes.length === 0) return <EmptyState>{t('planner.noResources')}</EmptyState>;
  return (
    <div className="planner-scroll" data-testid="resource-gantt">
      <PlannerGrid
        view={view}
        range={range}
        dayWidth={DAY_WIDTH[view]}
        lanes={lanes}
        tasksById={tasksById}
        projectsById={projectsById}
        holidays={holidays}
        selected={empty}
        flagged={empty}
        canEdit={never}
        canDrop={false}
        dragRef={dragRef}
        onDropTask={noop}
        onMoveSlot={noop}
        onResizeSlot={noop}
        onOpenSlot={(slot) => {
          const task = tasksById.get(slot.task_id);
          if (task) navigate(`/projects/${task.project_id}/tasks/${task.id}`);
        }}
        onToggleSelect={noop}
      />
    </div>
  );
}
