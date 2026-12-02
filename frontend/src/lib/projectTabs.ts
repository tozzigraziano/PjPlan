import { SECTION, hasPermission, type PermissionMap, type Requirement } from './permissions';
import type { MessageKey } from '../i18n';

export const PROJECT_TABS = ['overview', 'interventions', 'issues', 'attachments', 'meetings', 'offers', 'updates', 'comments', 'report'] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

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
