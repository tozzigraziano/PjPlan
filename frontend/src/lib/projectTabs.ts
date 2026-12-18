import { SECTION, hasPermission, type PermissionMap, type Requirement } from './permissions';
import type { ProjectCounts } from '../api/types';
import type { MessageKey } from '../i18n';

export const PROJECT_TABS = ['overview', 'interventions', 'issues', 'attachments', 'meetings', 'offers', 'updates', 'comments', 'report'] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];
/** Tab con un badge contatore (feedback 28): tutte tranne il report. */
export type TabWithCount = Exclude<ProjectTab, 'report'>;

interface TabDefinition {
  id: ProjectTab;
  labelKey: MessageKey;
  requires: Requirement[];
}

const need = (key: string, action: Requirement['action'] = 'read'): Requirement => ({ key, action });

/** Sezioni di dettaglio del progetto (spec §9): ognuna compare solo con i relativi permessi. */
export const PROJECT_TAB_DEFINITIONS: TabDefinition[] = [
  { id: 'overview', labelKey: 'projectTabs.overview', requires: [] },
  { id: 'interventions', labelKey: 'projectTabs.interventions', requires: [need(SECTION.interventions)] },
  { id: 'issues', labelKey: 'projectTabs.issues', requires: [need(SECTION.issues)] },
  { id: 'attachments', labelKey: 'projectTabs.attachments', requires: [need(SECTION.attachments)] },
  { id: 'meetings', labelKey: 'projectTabs.meetings', requires: [need(SECTION.meetings)] },
  { id: 'offers', labelKey: 'projectTabs.offers', requires: [need(SECTION.offers)] },
  { id: 'updates', labelKey: 'projectTabs.updates', requires: [need(SECTION.projectUpdates)] },
  { id: 'comments', labelKey: 'projectTabs.comments', requires: [need(SECTION.taskComments), need(SECTION.tasks)] },
  { id: 'report', labelKey: 'projectTabs.report', requires: [need(SECTION.projects, 'export')] },
];

export function visibleProjectTabs(permissions: PermissionMap): TabDefinition[] {
  return PROJECT_TAB_DEFINITIONS.filter((tab) => tab.requires.every((req) => hasPermission(permissions, req.key, req.action)));
}

/** Tab selezionato dall'URL: se sconosciuto o non consentito si ricade sulla panoramica. */
export function resolveProjectTab(param: string | undefined, permissions: PermissionMap): ProjectTab {
  return visibleProjectTabs(permissions).find((tab) => tab.id === param)?.id ?? 'overview';
}

/**
 * Contatore mostrato come badge sulla tab (feedback 28): panoramica = attività aperte, segnalazioni = solo quelle
 * attive (non chiuse). null = nessun badge (tab senza contatore o sezione non leggibile).
 */
export function tabCount(tab: ProjectTab, counts: ProjectCounts | undefined): number | null {
  if (!counts) return null;
  switch (tab) {
    case 'overview':
      return counts.open_tasks;
    case 'interventions':
      return counts.interventions;
    case 'issues':
      return counts.active_issues;
    case 'attachments':
      return counts.attachments;
    case 'meetings':
      return counts.meetings;
    case 'offers':
      return counts.offers;
    case 'updates':
      return counts.updates;
    case 'comments':
      return counts.comments;
    default:
      return null;
  }
}
