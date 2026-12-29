# Screens index

This table lists all the application's screens, the path (address) used to reach them and the minimum **read** permissions required (section keys described in [Section keys](#roles-permissions-keys)). A menu item appears only if all the permissions listed are present.

## Menu screens {#menu}

| Group | Screen | Path | Requires (read) | What it is for |
| --- | --- | --- | --- | --- |
| Work | Dashboard | `/dashboard` | `projects`, `tasks` | Customizable indicators and charts ([Dashboard](#advanced-views-dashboard)) |
| Work | My assignments | `/my` | `tasks`, `allocation_slots` and a linked resource | Personal slots and hour logging ([My assignments](#resources-my-assignments)) |
| Work | Planning | `/planning` | `allocation_slots`, `resources`, `projects`, `tasks` | Slot assignment with drag-and-drop ([Slot planning](#slot-planning)) |
| Work | Projects | `/projects` | `projects` | List of projects by client ([Projects](#projects)) |
| Views | Gantt | `/gantt` | `projects`, `tasks` | Gantt by project or by resource ([Gantt](#advanced-views-gantt)) |
| Views | Kanban board | `/kanban` | `projects`, `tasks` | Task status in columns ([Kanban board](#advanced-views-kanban)) |
| Views | Resource load | `/resource-load` | `resources`, `allocation_slots`, `projects`, `tasks` | Load heat map ([Resource load](#advanced-views-resource-load)) |
| Views | Controls calendar | `/calendar` | `projects`, `tasks` | Monthly calendar of deadlines and events ([Controls calendar](#advanced-views-calendar)) |
| Views | Alerts | `/alerts` | `tasks`, `allocation_slots` | Deadlines, hours over plan, conflicts ([Alerts](#advanced-views-alerts)) |
| Views | Task review | `/review` | `projects`, `tasks` | Task control table ([Task review](#advanced-views-review)) |
| Views | Annotations | `/annotations` | `projects`, `tasks` | Task annotations ([Annotations](#advanced-views-annotations)) |
| Views | Activity map | `/map` | `clients`, `projects`, `tasks` | Work places on a map ([Activity map](#advanced-views-map)) |
| Registry | Clients | `/clients` | `clients` | Clients and addresses ([Clients](#registries-clients)) |
| Registry | Resources | `/resources` | `resources` | Resources and availability ([Resources and availability](#resources)) |
| Registry | Leave requests | `/leave-requests` | `leave_requests` | Requests and approvals ([Leave requests](#resources-leave-requests)) |
| Registry | Holidays | `/holidays` | `holidays` | National and local holidays, default country ([Holidays](#holidays)) |
| Registry | Templates | `/templates` | `templates` | Project templates ([Templates](#projects-templates)) |
| Administration | Users | `/admin/users` | `users` | User management ([User management](#roles-permissions-users)) |
| Administration | Permissions | `/admin/permissions` | `permissions` | Permissions matrix ([The permissions matrix](#roles-permissions-matrix)) |
| Administration | Resource types | `/admin/resource-types` | `resource_types` | Resource types ([Resource types](#roles-permissions-resource-types)) |
| Administration | Application settings | `/admin/settings` | `settings` | Daily hours of tasks, attachment settings and updates ([Application settings](#admin-data-settings), [Updates](#admin-data-updates)) |
| Administration | Import/Export | `/admin/data` | `import_export` (export or create) | JSON copy of the data ([JSON Import/Export](#admin-data)) |
| Administration | Bug reports | `/admin/bug-reports` | `bug_reports` | Bug reports sent by users ([Bug reports](#admin-data-bug-reports)) |

## Detail and service screens {#detail}

They have no menu item: you reach them from lists, from notifications or from the breadcrumb.

| Screen | Path | Requires (read) | Notes |
| --- | --- | --- | --- |
| Sign-in | `/login` | None | Sign-in page; with a valid session it leads to the home page |
| Guide | `/guide` | Sign-in only | This guide, available to every authenticated user in the interface language |
| What's new | `/whats-new` | Sign-in only | Installed version and notes of the latest versions ([What's new](#getting-started-whats-new)); the application-updated notification leads here |
| Project page | `/projects/:projectId` | `projects` | With the archive and report tabs, according to permissions |
| Task page | `/projects/:projectId/tasks/:taskId` | `projects`, `tasks` | Bars, slots, time log, attachments, comments, reports |
| Link to a task | `/tasks/:taskId` | `tasks` | Redirects to the task page (used by notifications) |
| Client page | `/clients/:clientId` | `clients` | Information, addresses and projects of the client |
| Resource page | `/resources/:resourceId` | `resources` | Absences, permits, travel blocks, requests, reports |
| No access | `/no-access` | None | Appears if the role has no access to any section |

A non-existent address shows «Page not found».
