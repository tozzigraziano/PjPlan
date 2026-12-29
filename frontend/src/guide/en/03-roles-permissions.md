# Roles and permissions

## The four roles {#roles}

Every user has a role. There are four roles and their **default** permissions (assigned to new installations) are those in the table. The administrator can change them at any time without code changes ([The permissions matrix](#roles-permissions-matrix)): if your installation has been customised, the settings in the matrix apply.

| Role | What they usually do | Main default permissions |
| --- | --- | --- |
| Administrator (`admin`) | Configures the application and manages everything | All actions on all sections, including users, permissions, settings and import/export |
| Project manager (`project_manager`) | Manages clients, projects, tasks, slots and time logs | Read, create, update, delete and export on clients, projects, tasks and slots; project archives (interventions, issues, attachments, meetings, offers, updates), comments and templates; read-only on resources (with export) and on leave requests |
| Department manager (`department_manager`) | Manages resources, their availability and slots | Full management of resources, absences, hourly permits, travel blocks and slots; approves leave and permit requests; comments; read-only on the rest |
| Resource (`resource`) | Works on assigned tasks | Read-only on their own data, leave and permit requests, hour logging, comments; «Own only» scope |

Each user only sees the menus and buttons allowed by their role; the server checks every request anyway.

## The permissions matrix {#matrix}

The «Administration» › «Permissions» page (path `/admin/permissions`) shows, for each role, one row per application section and one column per action: «Read», «Create», «Update», «Delete», «Approve» and «Export», plus «Data scope».

To change permissions:

1. Choose the role with the tabs at the top.
2. Tick or untick the actions of the section you want and, if needed, change the «Data scope».
3. Modified rows are highlighted and the counter shows how many changes are waiting to be saved; «Discard changes» discards them.
4. Press «Save». If you changed your own role, your permissions are re-read immediately; for other users the update arrives when they reopen the window or at their next sign-in.

A section with no row or with all actions turned off is equivalent to no permission. The administrator cannot remove read and update permissions on permissions from their own role, so as not to lock themselves out of the application.

## Section keys {#keys}

Every section has a key. The table explains what it controls and which actions it applies to.

| Key | Section | What it controls |
| --- | --- | --- |
| `users` | Users | List and management of users; read is also needed for @mention autocompletion |
| `permissions` | Permissions | The permissions matrix |
| `resource_types` | Resource types | List and management of resource types |
| `resources` | Resources | Resource registry; export enables the resource's planning report |
| `absences` | Absences | Resource absences |
| `permits` | Hourly permits | Hourly permits of resources |
| `travel_blocks` | Travel blocks | Periods in which the resource cannot travel |
| `leave_requests` | Leave requests | Requests and their workflow; «Approve» enables «Approve» and «Reject» |
| `clients` | Clients | Clients and addresses |
| `plants` | Sites | Company and client sites (view-only in the interface) |
| `holidays` | Holidays | Local and company holidays |
| `projects` | Projects | Projects; export enables the project report and Markdown |
| `revisions` | Revisions | Project revisions |
| `milestones` | Milestones | Project milestones |
| `tasks` | Tasks | Tasks; export enables the task report |
| `allocation_slots` | Allocation slots | Planning slots; export enables the slots CSV/Excel |
| `time_logs` | Time logs | Records of hours worked |
| `templates` | Templates | Project templates |
| `interventions` | Interventions | Interventions carried out on the project |
| `issues` | Client issues | Issues and their link to tasks |
| `attachments` | Attachments | Project and task attachments: files uploaded to the server and links |
| `meetings` | Meetings | Meeting minutes |
| `offers` | Offers | Offers and offer lines |
| `project_updates` | Project updates | Project updates |
| `task_comments` | Task comments | Task comments and @mentions |
| `notifications` | Notifications | The bell; update permission allows marking as read |
| `settings` | Settings | «Application settings» page (daily hours of tasks, attachments) and default country for holidays (changing it is normally reserved for the administrator) |
| `import_export` | Import/Export | Import/Export page: «Export» = exports JSON, «Create» = imports |
| `bug_reports` | Bug reports | «Bug reports» page: list and detail (read), closing/reopening (update), deletion. Sending a report is allowed to every authenticated user and does not require this key |

## Resource types and `resource_type:<id>` keys {#resource-types}

Every resource belongs to a type (for example "Technician" or "Designer"). The «Administration» › «Resource types» page lets you create, edit and delete types (name, colour, description).

- When you create a type, a new row **automatically** appears in the matrix for each role, with the key `resource_type:<id>` and the label "Resource type:" followed by the type name. The row starts with all actions turned off, **even for the administrator**: it must be enabled by hand.
- To create, edit or delete a resource you need **two** permissions: the action on the `resources` section and the same action on the key of the resource's type. In the resource form, types you do not have permission for are marked «not permitted».
- This way you can, for example, allow a department manager to manage only the resources of certain types.
- A type used by existing resources cannot be deleted; deleting a type also deletes its permission rows.

## The «Own only» data scope {#data-scope}

The «Data scope» column accepts «All data», «Department» and «Own only». Today **only «Own only» restricts data**: the other values filter nothing.

With «Own only» the user sees and edits only the data of the resource linked to their user, in the sections where the limit is applied: resources, availability (absences, permits, travel blocks), leave requests, slots (read), time logs, meetings the resource attends and alerts. A resource must therefore be linked to the user («Linked resource» field in «Users»); without a link «My assignments» shows a notice and the time log asks you to choose a resource. Notifications always belong only to the current user.

## User management {#users}

The «Administration» › «Users» page lists users with role, linked resource, status and last sign-in.

1. Press «New user» and fill in email, password (at least 8 characters), «Role» and, if needed, «Linked resource».
2. To change role or resource use «Edit».
3. «Deactivate» prevents sign-in without deleting the user; «Reactivate» restores it.
4. «Reset password» assigns a new password, unlocks the account and closes all of the user's sessions. The «Locked» badge flags a temporarily locked account.
5. You cannot deactivate or delete your own account and the last active administrator cannot be removed.

The linked resource is used for «My assignments», for the «Own only» scope, for the default resource in leave requests and time logs, and to include the user among the recipients of report emails.
