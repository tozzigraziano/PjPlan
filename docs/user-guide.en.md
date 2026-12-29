# Project Planner – User Guide and Application Manual

> Document generated from `frontend/src/guide/en/*.md` with `npm run guide:build` (in the `frontend/` folder): do not edit it by hand, edit the sources. The same guide is available inside the application at the `/guide` page.

## Contents

- [Quick start](#quick-start)
- [Introduction and first steps](#getting-started)
- [Roles and permissions](#roles-permissions)
- [Clients, addresses and sites](#registries)
- [Resources and availability](#resources)
- [Holidays and default country](#holidays)
- [Projects](#projects)
- [Tasks and the hours model](#tasks-hours)
- [Slot planning](#slot-planning)
- [Work interruptions](#interruptions)
- [Time logging](#time-logging)
- [Project archives and sub-modules](#project-modules)
- [Comments, mentions and notifications](#comments-notifications)
- [Advanced views](#advanced-views)
- [Reports and exports](#reports-exports)
- [JSON Import/Export](#admin-data)
- [Screens index](#screens-index)
- [Frequently asked questions and troubleshooting](#troubleshooting)
- [Glossary](#glossary)

<a id="quick-start"></a>

## Quick start

This page takes you from your first sign-in to your first assignment in a few minutes. Each step points to the chapter that covers it in depth.

> The steps use the default permissions of an administrator. If a menu item does not appear, your role does not have the required permission: see [Roles and permissions](#roles-permissions).

<a id="quick-start-steps"></a>

### From sign-in to the first assignment

1. **Sign in.** Enter your email and password on the sign-in page and press «Sign in». After 5 failed attempts the account is locked for a while: see [Signing in and sessions](#getting-started-login).
2. **Choose language and theme.** At the top right you will find the IT/EN selector and the light/dark button ([Theme and language](#getting-started-theme-language)).
3. **Create a client.** «Registry» › «Clients» › «New client». If the work is carried out at the client's site, add an address with «New address» ([Clients, addresses and sites](#registries)).
4. **Create a resource.** «Resources» › «New resource»: name, «Resource type», «Hours per day» and «Working days». If the list of types is empty, the administrator creates one in «Resource types» and enables it in the permissions matrix ([Resource types](#roles-permissions-resource-types)).
5. **Create a project.** «Projects» › «New project»: name, client, project manager; you can start from an empty project or from a template ([Projects](#projects)).
6. **Create a task.** In the project page press «New task» and enter the «Planned hours»: this is the hour budget of the work, which stays a single task even if it will be carried out over several periods ([Tasks and the hours model](#tasks-hours)).
7. **Assign the work.** Open «Planning», drag the task from the «Tasks to allocate» panel onto a resource and a day, check the preview and press «Assign». From the keyboard, use the «Assign…» button on the task card ([Slot planning](#slot-planning)).
8. **Log the hours worked.** In the task, «Time logs» section, fill in the form and press «Log hours». The resource can also do it from «My assignments» ([Time logging](#time-logging)).
9. **Read the progress.** The task's three bars show total duration, assigned duration and completed duration ([The three visual bars](#tasks-hours-bars)).

<a id="quick-start-changes"></a>

### If something changes

- **Does an urgent job interrupt a task?** Shorten or move the dates of the slot: the hours no longer covered automatically return to the task's «Unallocated hours», without touching the logged hours ([Interruptions](#interruptions)).
- **Do you need to work on a Saturday?** Turn on the «Saturday» exception on the slot: the resource's working days do not change ([Exceptions](#slot-planning-exceptions)).
- **Is the slot rejected or flagged?** Read [Conflicts, warnings and errors](#slot-planning-conflicts).
- **Do you want to share the status?** Use the PDF reports, email or exports ([Reports and exports](#reports-exports)).

<a id="getting-started"></a>

## Introduction and first steps

<a id="getting-started-overview"></a>

### What it is for

Project Planner is a shared web application for planning projects, tasks and resources. All authorised users work on the same data and see each other's updates. It works on computers, tablets and smartphones, with a light or dark theme and an interface in Italian or English.

The central idea is the **hour budget**: every task starts with its planned hours, resources are assigned to calendar periods (the *slots*) and the hours actually worked are recorded in the time log. Progress is read by comparing these three quantities ([Tasks and the hours model](#tasks-hours)).

<a id="getting-started-login"></a>

### Signing in and sessions

1. Open the application's address: if you do not have a valid session you are taken to the sign-in page.
2. Enter your email and password and press «Sign in». After signing in you land on the Dashboard; users with the «Resource» role who have a linked resource land on «My assignments».
3. If the data is wrong, the message «Invalid email or password.» appears: the application does not reveal whether the email exists.

**Lock after failed attempts.** After 5 consecutive failed attempts the account is temporarily locked (15 minutes by default; the value is configured on the server). During the lock even the correct password is rejected and the message shows the minutes to wait. To unlock a user immediately, an administrator uses «Reset password» on the «Users» page: the account is unlocked and all its sessions are closed ([User management](#roles-permissions-users)).

**Session.** The session renews itself; if it is no longer valid you are taken back to the sign-in page with the message «Your session has expired: please sign in again.». Reloading the page does not sign you out. The «Sign out» button (icon at the top right) ends the session.

**Changing your password.** Click your email address at the top right and choose «Change password». The new password must be at least 8 characters long. After the change, your other open sessions are closed. On first start of the installation there is an initial administrator with a starting password: change it right away.

<a id="getting-started-theme-language"></a>

### Theme and language

- **Language:** the IT / EN buttons in the header (also present on the sign-in page) change the language of the interface, of this guide and of the notification texts. The language of PDF/email reports is chosen separately in the «Report» panel.
- **Theme:** the sun/moon button switches between the light and dark theme.
- Both preferences are saved in the browser. On your first visit the theme follows the operating system setting and the language is English if the browser is in English, Italian otherwise.

<a id="getting-started-layout"></a>

### Interface layout

- **Fixed header:** application name (takes you back to the home page) with the installed version next to it (for example `v1.2.0`, which opens the «What's new» page), language selector, theme, notification bell ([Notifications](#comments-notifications-bell)), user menu, «Sign out», the «Report a bug» button (bug icon, [Reporting a bug](#getting-started-report-bug)) and the link to the guide (book icon).
- **Side menu**, organised in groups: «Work» (Dashboard, My assignments, Planning, Projects), «Views» (Gantt, Kanban board, Resource load, Controls calendar, Alerts, Task review, Annotations, Activity map), «Registry» (Clients, Resources, Leave requests, Holidays, Templates) and «Administration» (Users, Permissions, Resource types, Import/Export, Bug reports). A group with no usable items does not appear.
- **Breadcrumb** above the title: shows where you are (for example Clients › client › project › task) and lets you go back up.
- **Tablets and smartphones:** the menu opens with the three-line button in the header and closes after each choice; tables and planning scroll horizontally.
- **Accessibility:** the first link reachable with the Tab key is «Skip to content»; statuses are indicated by text labels as well as by colour; task bars have a text alternative.

**The menu depends on permissions.** You only see the items for which your role has at least read permission on the sections involved. Permissions are re-read when the window comes back to the foreground. If you manually open an address you are not allowed to see, «Access denied» appears; if the role has no section at all, a notice appears asking you to contact an administrator. The server remains the authority anyway: hiding an item is not the only protection.

<a id="getting-started-whats-new"></a>

### What's new and the installed version

The installed version appears in the header, next to the application name (on narrow screens, at the bottom of the side menu). Clicking it, or opening the address `/whats-new`, opens the «What's new» page: it is available to **every authenticated user**, with no particular permission, and shows the version in use («In use») and the notes of the latest versions, split into sections («Added», «Changed», «Fixed», «Removed»).

- When the application is updated to a newer version, **all active users** receive a notification that leads to this page ([When a notification arrives](#comments-notifications-types)). It arrives only once per version: restarting the application does not repeat it.
- The notes are written in Italian, even if you use the interface in English.
- Whoever administers the installation also finds the available updates: see [Updates](#admin-data-updates).

<a id="getting-started-report-bug"></a>

### Reporting a bug

From **any page** you can report a problem to the administrators, without email or other external channels: the bug icon in the header («Report a bug», also reachable with the Tab key) is available to **every authenticated user**, with no particular permission.

1. Click the icon and fill in «Title» and «Description»: what you were doing, what happened and what you expected.
2. Expand «Technical data included» to see what travels with the report: the page address (path and parameters, without the fragment; parameters that look like secrets, such as tokens or passwords, are hidden), page title, language, theme, window size, browser, application version and, in Planning, the active filters (view, date, project, resources, conflicts only, hidden resources). They are **read-only** and never include passwords, tokens, cookies or the content of fields.
3. Optionally attach a screenshot: choose a file with «Choose image…» or paste it (<kbd>Ctrl</kbd> + <kbd>V</kbd>) into the form. Only PNG, JPEG and WebP are accepted. **There is no automatic capture**: the image is attached only if you choose it, you see its preview and can remove it with «Remove screenshot» before sending. Make sure it does not show confidential data. The size limit is set by the administrator (environment variable `BUG_REPORT_SCREENSHOT_MAX_MB`, 5 MB by default).
4. Press «Send report»: the confirmation «Report sent to the administrators. Thank you!» appears.

The administrators receive a notification ([When a notification arrives](#comments-notifications-types)) and manage the reports in the «Bug reports» page ([Bug reports](#admin-data-bug-reports)).

<a id="getting-started-shortcuts"></a>

### Keyboard shortcuts

Press <kbd>g</kbd> and, within about a second, a second letter to go to a section. Press <kbd>?</kbd> to open the list of shortcuts.

| Shortcut | Destination |
| --- | --- |
| <kbd>g</kbd> <kbd>d</kbd> | Dashboard |
| <kbd>g</kbd> <kbd>m</kbd> | My assignments |
| <kbd>g</kbd> <kbd>l</kbd> | Planning |
| <kbd>g</kbd> <kbd>p</kbd> | Projects |
| <kbd>g</kbd> <kbd>t</kbd> | Gantt |
| <kbd>g</kbd> <kbd>k</kbd> | Kanban board |
| <kbd>g</kbd> <kbd>a</kbd> | Alerts |
| <kbd>g</kbd> <kbd>c</kbd> | Clients |
| <kbd>g</kbd> <kbd>r</kbd> | Resources |
| <kbd>g</kbd> <kbd>f</kbd> | Leave requests |
| <kbd>g</kbd> <kbd>h</kbd> | Holidays |

Shortcuts only work for the items your role can use and are not active while you are typing in a field or when a dialog is open. Other keyboard actions are described in the planning chapters ([Keyboard](#slot-planning-keyboard)) and the Kanban chapter ([Kanban board](#advanced-views-kanban)). The <kbd>Esc</kbd> key closes dialogs and the notifications panel.

<a id="getting-started-search"></a>

### Search and filters

**There is no global search.** Each list has its own search field or filters: Projects, Clients, Resources, Task review, Annotations and the panel of tasks to allocate in Planning. The advanced views offer filters by project, resource, owner or status. On many pages (Planning, Gantt, Kanban, Task review, Annotations) the filters end up in the page address: you can bookmark it or share it. This guide has its own search, in the left-hand column, which filters the sections and highlights the words found; the guide opens from the book icon in the header, follows the language you chose, and the «Print» button lets you print it or save it as a PDF from the browser.

<a id="getting-started-markdown-paste"></a>

### Markdown fields and pasting from other applications

In the fields that support Markdown (project general information, task description and notes, issue description, meeting minutes, project updates and offer notes) text pasted from other applications is **converted to Markdown automatically**, so the formatting is kept:

- from **email, web pages and Word**: headings, bold, italic, strikethrough, links, bulleted and numbered lists (also nested), quotes, code blocks and tables;
- from **Excel and spreadsheets**: a range of cells becomes a Markdown table (the first row is the header), even when the clipboard only holds text with tab-separated columns;
- **plain text** (for instance copied from a code editor) is pasted as it is.

In fields without Markdown, such as comments, pasting is unchanged. You can fix the result by hand before saving; the structure and basic formatting are kept, not colours, fonts or images.

<a id="roles-permissions"></a>

## Roles and permissions

<a id="roles-permissions-roles"></a>

### The four roles

Every user has a role. There are four roles and their **default** permissions (assigned to new installations) are those in the table. The administrator can change them at any time without code changes ([The permissions matrix](#roles-permissions-matrix)): if your installation has been customised, the settings in the matrix apply.

| Role | What they usually do | Main default permissions |
| --- | --- | --- |
| Administrator (`admin`) | Configures the application and manages everything | All actions on all sections, including users, permissions, settings and import/export |
| Project manager (`project_manager`) | Manages clients, projects, tasks, slots and time logs | Read, create, update, delete and export on clients, projects, tasks and slots; project archives (interventions, issues, attachments, meetings, offers, updates), comments and templates; read-only on resources (with export) and on leave requests |
| Department manager (`department_manager`) | Manages resources, their availability and slots | Full management of resources, absences, hourly permits, travel blocks and slots; approves leave and permit requests; comments; read-only on the rest |
| Resource (`resource`) | Works on assigned tasks | Read-only on their own data, leave and permit requests, hour logging, comments; «Own only» scope |

Each user only sees the menus and buttons allowed by their role; the server checks every request anyway.

<a id="roles-permissions-matrix"></a>

### The permissions matrix

The «Administration» › «Permissions» page (path `/admin/permissions`) shows, for each role, one row per application section and one column per action: «Read», «Create», «Update», «Delete», «Approve» and «Export», plus «Data scope».

To change permissions:

1. Choose the role with the tabs at the top.
2. Tick or untick the actions of the section you want and, if needed, change the «Data scope».
3. Modified rows are highlighted and the counter shows how many changes are waiting to be saved; «Discard changes» discards them.
4. Press «Save». If you changed your own role, your permissions are re-read immediately; for other users the update arrives when they reopen the window or at their next sign-in.

A section with no row or with all actions turned off is equivalent to no permission. The administrator cannot remove read and update permissions on permissions from their own role, so as not to lock themselves out of the application.

<a id="roles-permissions-keys"></a>

### Section keys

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

<a id="roles-permissions-resource-types"></a>

### Resource types and `resource_type:<id>` keys

Every resource belongs to a type (for example "Technician" or "Designer"). The «Administration» › «Resource types» page lets you create, edit and delete types (name, colour, description).

- When you create a type, a new row **automatically** appears in the matrix for each role, with the key `resource_type:<id>` and the label "Resource type:" followed by the type name. The row starts with all actions turned off, **even for the administrator**: it must be enabled by hand.
- To create, edit or delete a resource you need **two** permissions: the action on the `resources` section and the same action on the key of the resource's type. In the resource form, types you do not have permission for are marked «not permitted».
- This way you can, for example, allow a department manager to manage only the resources of certain types.
- A type used by existing resources cannot be deleted; deleting a type also deletes its permission rows.

<a id="roles-permissions-data-scope"></a>

### The «Own only» data scope

The «Data scope» column accepts «All data», «Department» and «Own only». Today **only «Own only» restricts data**: the other values filter nothing.

With «Own only» the user sees and edits only the data of the resource linked to their user, in the sections where the limit is applied: resources, availability (absences, permits, travel blocks), leave requests, slots (read), time logs, meetings the resource attends and alerts. A resource must therefore be linked to the user («Linked resource» field in «Users»); without a link «My assignments» shows a notice and the time log asks you to choose a resource. Notifications always belong only to the current user.

<a id="roles-permissions-users"></a>

### User management

The «Administration» › «Users» page lists users with role, linked resource, status and last sign-in.

1. Press «New user» and fill in email, password (at least 8 characters), «Role» and, if needed, «Linked resource».
2. To change role or resource use «Edit».
3. «Deactivate» prevents sign-in without deleting the user; «Reactivate» restores it.
4. «Reset password» assigns a new password, unlocks the account and closes all of the user's sessions. The «Locked» badge flags a temporarily locked account.
5. You cannot deactivate or delete your own account and the last active administrator cannot be removed.

The linked resource is used for «My assignments», for the «Own only» scope, for the default resource in leave requests and time logs, and to include the user among the recipients of report emails.

<a id="registries"></a>

## Clients, addresses and sites

<a id="registries-clients"></a>

### Clients

Clients are the parties for whom projects are planned. They are managed in «Registry» › «Clients».

1. Press «New client» and fill in the name, «Contacts» (free text: phone numbers, emails, contact people) and notes.
2. The list has a search field; clicking a client opens its page with the information, addresses and linked projects.
3. From the client page you can create a project already associated with the client using «New project».
4. Deleting a client deletes its addresses, while the projects remain and become «No client». If some tasks use the client's addresses or sites, the application asks you to update them before changing a project's client.

<a id="registries-addresses"></a>

### Addresses

In the client page, «Addresses» section, press «New address» and enter «Label» (for example "Bologna plant"), address, city, postal code, «Province», country, «Latitude», «Longitude» and notes.

«Latitude» and «Longitude» are optional but **are needed to show the address on the «Activity map»**: write them in decimal degrees (for example `45.4642` and `9.19`; a comma or a dot are both fine). Latitude must be between -90 and 90 and longitude between -180 and 180: if the value is not valid the field says so and saving stays disabled. In the address list the row shows the coordinates, or «No coordinates: it is not shown on the map.». The application does not look the coordinates up from the address.

Addresses are needed when you plan a task **at the client's site**: in the task form, when you choose the place «At client», the «Client address» field offers only the addresses of the project's client. If the project has no client, the field is disabled.

<a id="registries-plants"></a>

### Sites and coordinates

Sites are work locations of two types: «Company site» and «Client site». They are used in two places:

- in local holidays, to limit a holiday to the tasks of one site ([Company and local holidays](#holidays-local));
- in the «Activity map», together with client addresses ([Activity map](#advanced-views-map)).

The task form no longer asks for a site: the place of work is given with «On site (company)», «At client» (with the «Client address») or «Remote». A task that already has a site from earlier data keeps it, and the map keeps showing the task on that site.

> **Limitation of the current version.** The interface has no screen for creating or editing **sites** and no fields for their coordinates. Sites can be loaded through the JSON import ([Import/Export](#admin-data)) or from the API; once present they appear in the local holidays selector and on the map. The coordinates of **client addresses**, instead, are entered in the client page ([Addresses](#registries-addresses)). Places without coordinates cannot be positioned on the map and are listed separately.

<a id="resources"></a>

## Resources and availability

<a id="resources-list"></a>

### The resource list

Resources are the people (or equipment) to whom work is assigned. The «Registry» › «Resources» page lists them with type, department, hours per day and working days.

- The search field filters by name; «Show hidden» includes hidden resources.
- With the update permission you can reorder resources with the up/down arrows (the order also applies in planning) and hide or show a resource with the eye icon. A hidden resource does not appear in planning, unless you turn on «Hidden resources».
- Deleting a resource also deletes its slots, absences and permits; it is not possible if it has logged hours.
- Clicking a resource opens its page with availability, requests and reports.

<a id="resources-create"></a>

### Creating a resource

1. Press «New resource».
2. Fill in «First name» and «Last name» and choose the «Resource type». If the list is empty, or a type is marked «not permitted», ask the administrator ([Resource types](#roles-permissions-resource-types)).
3. Optional: «Role / skill» and «Department» (descriptive labels, also used for filtering), colour and icon. The resource's «Email» is optional: if you enter it, it becomes the recipient of «Prepare email» from the resource page (it is added to the users linked to the resource, without duplicates; see [Email with the HTML on the clipboard](#reports-exports-email)) and it is shown in the page.
4. Set the «Hours per day» (from 0.5 to 24) and the «Working days» with the day selector: by default Monday to Friday.
5. With «Hide from planning» the resource does not appear in the planning views.

Working days describe the resource's normal week. Exceptions (Saturday, Sunday, holidays) are **not** recorded here: they are turned on on individual slots ([Exceptions](#slot-planning-exceptions)).

<a id="resources-absences"></a>

### Absences

In the resource page, «Absences» section, use «Add absence»: period, «Type» (Vacation, Sick leave, Permit, Other), notes and the «Approved» tick.

- Only **approved** absences are taken into account: they exclude those days from planning. Unapproved ones remain visible with the «Not approved» badge and have no effect.
- An approved absence always excludes the day, even if the slot has the exception for weekends or holidays.
- If a slot covers absence days, it is saved but with the warning "Days excluded because of approved absences"; if all the working days of the slot are absences, the slot is rejected ([Conflicts, warnings and errors](#slot-planning-conflicts)).

<a id="resources-permits"></a>

### Hourly permits

The «Hourly permits» section records absences of a few hours on a single day: date, «From», «To» and «Approved». An approved permit reduces that day's capacity by the permit's hours. The capacity of a day for a slot is `(hours per day − permit hours) × load %`.

<a id="resources-travel-blocks"></a>

### Travel blocks

Travel blocks indicate the dates on which the resource is **not available for travel or business trips**. They are added with «Add travel block» (start date, end date, notes).

- They only apply to tasks with the place «At client»: a slot of a task at the client that includes blocked days is rejected (error `TRAVEL_BLOCKED`, explained in [Conflicts, warnings and errors](#slot-planning-conflicts)). Tasks «On site (company)» and «Remote» are not affected.
- Blocks appear in orange in planning and, if an already existing slot crosses them, in the «Alerts» view.

<a id="resources-leave-requests"></a>

### Leave requests: the request flow

The workflow lets a resource ask for an absence and lets whoever has the authority approve it.

1. **Request.** Open «Registry» › «Leave requests» (or the resource page) and press «New request». Choose the «Type» and the «Duration»: «Days» (start and end date) or «Time range» (a single day, from time to time), add notes and press «Submit request». The request starts as «Pending». If your scope is «Own only» the request is always for your own resource.
2. **Decision.** Whoever has the approve permission (normally the administrator and department manager) filters by «Pending», then chooses «Approve» or «Reject» and can write the «Approver notes».
3. **Effect.** On approval, the application creates the corresponding absence or hourly permit, already approved, which from that moment affects planning. On rejection nothing is created.
4. **Notification.** The requester receives a notification with the outcome, unless they made the decision themselves. Approvers do not receive a notification for new requests: check the «Pending» list periodically.
5. An already approved request can no longer be deleted or reviewed again («The request has already been handled.»).

<a id="resources-my-assignments"></a>

### My assignments

Users with a linked resource have the «My assignments» page: it lists, by task, their own slots with the task's three bars. The «Period» filter switches between «Current and upcoming» and «All»; the «Log hours» button lets you record the time log right away ([Time logging](#time-logging)). If the user has no linked resource a notice appears: ask an administrator to link one.

<a id="resources-report"></a>

### Resource report

In the resource page, the «Report» panel exports the assignment planning as a PDF or prepares an email, to share it with the resource or with others ([Reports and exports](#reports-exports)).

<a id="holidays"></a>

## Holidays and default country

<a id="holidays-national"></a>

### National holidays

The «Registry» › «Holidays» page shows, for the chosen year («Previous year» and «Next year» arrows), the **national holidays** of the default country, calculated automatically and read-only, and below them the company and local holidays.

> **Limitation of the current version.** Automatic calculation is only available for **Italy (`IT`)**. If you set another country the application responds «National holidays are not available for this country.». For another country you can still enter holidays by hand as local holidays.

<a id="holidays-default-country"></a>

### Default country

The «Default country» field (2-letter ISO code) determines which national holidays are used by the assignment calculation. It can only be changed by whoever has the update permission on settings (normally the administrator): type the code and press «Save». Until it is saved, the server's default value applies, as the message under the field reminds you.

<a id="holidays-local"></a>

### Company and local holidays

The administrator (or whoever has permissions on the Holidays section) adds the closing days specific to the company context with «New holiday», and can edit or delete them.

- «Date» and «Name» are required.
- «Country»: empty means the holiday applies to any default country; with a code it only applies when it matches the default country.
- «Site»: if specified, the holiday only applies to the tasks of that site (those that already have a site from earlier data: the task form no longer lets you choose it); empty = «All sites».

<a id="holidays-effects"></a>

### How they affect planning

- A holiday (national or local, applicable to the task) **excludes the day** from a slot's capacity calculation, and in planning the column is highlighted.
- To work on a holiday, turn on the «Holidays» exception on the slot (or «Working holidays» on the task, as the default value for new slots): the resource's working days do not change.
- The «Holidays» exception only makes usable a day that would be a working day for the resource anyway: a holiday falling on a Saturday or Sunday also requires the «Saturday» or «Sunday» exception ([Exceptions](#slot-planning-exceptions)).
- An approved absence always wins: the day stays excluded even with the exception ([Absences](#resources-absences)).

<a id="projects"></a>

## Projects

<a id="projects-hierarchy"></a>

### The hierarchy: Client → Project → Revision → Task

Work is organised on four levels:

- **Client**: the party you work for ([Clients](#registries-clients)).
- **Project**: an engagement, with its own manager, dates and archives.
- **Revision**: a grouping of tasks within the project (for example "Rev. A", "Rev. B"). It is optional and can be open or closed ([Open and closed revisions](#projects-revisions)).
- **Task**: the unit of work with its hour budget ([Tasks and the hours model](#tasks-hours)). Inside a revision tasks can be organised in nested **folders** ([Task folders](#tasks-hours-folders)).

You navigate from the «Projects» list (on the left the client navigator, a status filter and the search field) or from the client page; the breadcrumb at the top lets you go up a level. By default the list shows «Open» projects; the status filter also lets you see «Closed» ones or «All».

<a id="projects-create"></a>

### Creating a project

1. In «Projects» press «New project» (or do it from a client page).
2. In «Start from» choose «Empty project» or a template ([Templates](#projects-templates)).
3. Fill in name, «Code» (**our** project code, unique), «Client code» (the identification code assigned by the client, if any, optional), «Client» (optional), «Project manager» (the project manager who supervises the project), description, «General information» (supports Markdown) and notes. The status also appears when editing (read-only if the project has revisions: [Open and closed revisions](#projects-revisions)).
4. Press «Create».

The project's «Planned hours» are not entered: they are always the **sum of the planned hours of its tasks**. Start and end dates are not entered either: see [Project dates](#projects-dates).

<a id="projects-code"></a>

### Unique project code

The «Code» identifies the project in your organisation and **cannot be used by two projects**: the comparison ignores upper/lower case and spaces at the ends (bc-1 and  ABC-1  are the same code). If you try to save a code that is already in use the field shows «This code is already used by another project: choose a different one.» and the project is not saved. The check also applies to creating from a template, to copying a project and to the import. An empty code is allowed and can repeat.

The «Client code» is a separate free field: it is not subject to the check and can repeat. It appears in the project list and page, in the list of projects on the client page (next to the project name), in the reports (PDF, email, Markdown) and in the project list search.

If the data already contained projects with the same code (entered before this check existed), the list shows the «Duplicate code» label next to the name: change the code of one of them. Until you change the code you can still edit the other data of the project.

<a id="projects-dates"></a>

### Project dates

A project has no dates of its own: in the list («Start» and «End»), in the project page (the «Period») and in the reports the dates are **calculated** from tasks and milestones. The **start** is the earliest of the tasks' «Start date» and the milestone dates; the **end** is the latest of the tasks' «Due date» and the milestone dates. Tasks without a date are ignored; if there is no date at all you see "—". Changing the dates of a task or milestone changes the project period too.

<a id="projects-copy"></a>

### Copying a project

To quickly create a "twin" project use «Copy project» (from the project page or from the copy icon in the list row; you need the create permission on projects).

1. In the copy window the «Name of the new project» is pre-filled with the name followed by "(copy)".
2. Enter the new «Code» (it is not copied: it must be free, or leave it empty) and, if needed, the «Client code».
3. Tick «Also copy the assignments (slots)» only if you also want to bring the slots along (resource, dates, hours and overtime); it is off by default. The tick only appears with the permission to create slots.
4. Press «Create copy»: the new project opens, **open**.

What is copied: client, manager, description, general information and notes; revisions (which restart **open** in the copy) and task folders; milestones (same dates and status); tasks with planned hours, description, notes, dates, time slot, place, owner, settings, position in the folders and **links between tasks** (remapped onto the copied tasks). Tasks restart in the «Open» status with **logged hours at zero**. Time logs, comments, attachments, interventions, issues, offers, meetings and updates are **not** copied. The operation is all-or-nothing.

<a id="projects-sorting"></a>

### Sorting the project list

In the «Projects» list choose the order with «Sort by»: «Project code» (default, in natural order: P-2 before P-10, with projects without a code at the end), «Name», «Client», «Project manager» or «Manual order» (the saved creation order). The button next to it reverses the direction (ascending A→Z / descending Z→A). The choice is saved **only in the browser**, for your user. The project selectors in the views (planning, Gantt, Kanban, etc.) list the projects by code and then by name.

<a id="projects-templates"></a>

### Templates

Templates let you reuse a work structure.

- **Creating a template:** open a project and press «Save as template», then give it a name. The project's tasks (with name, description, planned hours and settings such as place, time slot and exceptions, but without dates or resources) and milestones become a reusable template.
- **Using it:** when creating a project choose the template in «Start from». The project starts with the template's tasks; milestones take the «Milestones reference date» (the field appears if the template has milestones; if you leave it empty today's date is used) plus the number of days provided by the template.
- **Managing them:** «Registry» › «Templates» lists the templates with a summary of tasks and milestones and lets you edit or delete them. You need the permissions of the templates section.

<a id="projects-overview"></a>

### The project page

The project page shows at the top client, project manager, «Planned hours», «Logged hours», «Remaining hours» and «Period» (calculated: [Project dates](#projects-dates)); if present, the «Client code» appears next to the name. Below, the tabs vary according to your permissions: «Overview», «Interventions», «Client issues», «Attachments», «Meeting minutes», «Offers», «Updates», «Comments» and «Report» ([Project archives and sub-modules](#project-modules)).

On the tab bar there are **badges with a counter**, to see at a glance what the project contains without opening every tab: on the «Overview» the **open tasks** (not completed or cancelled), on «Interventions», «Attachments», «Meeting minutes», «Offers», «Updates» and «Comments» the number of items, on «Client issues» only the **active** issues (not closed). A zero counter is shown in grey; hovering the badge tells what it counts. The badges are refreshed after every change and appear only for the sections you have read permission on (with the «Own only» scope the meetings counted are those your resource attends); the «Report» has no counter.

In the «Overview»:

- **Tasks:** listed by revision (and «No revision») with owner, due date, completion, remaining hours and the three bars. From here you can create («New task»), edit, copy and delete a task and change its order with the up/down arrows or by **dragging it** onto another task, a folder or a revision ([Reordering and moving tasks and folders](#tasks-hours-reorder)). «Copy task» puts the task in memory and «Paste task» duplicates it where you are ([Copying and pasting a task](#tasks-hours-copy-paste)). Tasks can sit inside **folders** («New folder»), which show the total hours of the tasks they contain ([Task folders](#tasks-hours-folders)).
- **Contributing resources:** the list of the resources that contributed to the project, i.e. with logged hours or with slots on its tasks. For each resource you see name, type and «Role», the «Logged hours» (sum of the time logs on the project's tasks), the «Allocated hours» (sum of the slots) and the tasks on which it has time logs or assignments, with a link to the task. A resource with only slots and no hours worked appears with 0 h logged. You need read permission on resources and on time logs or slots: without one of the two the related hours show "—"; with the «Own only» scope you only see your own resource.
- **Revisions:** «New revision» (code, title, notes and «Status»). Each revision is «Open» or «Closed» and is closed or reopened with its button ([Open and closed revisions](#projects-revisions)). When you delete a revision its tasks remain in the project as «No revision».
- **Milestones:** «New milestone» with name, date, notes and the «Completed» tick. A task can be linked to a milestone.
- «General information» is free Markdown text, useful for references and background notes.

<a id="projects-revisions"></a>

### Open and closed revisions

The project status (open/closed) is set **on the revisions**, not in the project data:

- Each revision has a «Status»: «Open» (default) or «Closed». You change it from the revision form or with the «Close revision» and «Reopen revision» buttons in the «Revisions» list of the overview.
- **The project is open while at least one revision is open** and becomes **closed when all the revisions are closed**. When you close the last open revision the confirmation warns you that the project will become read-only.
- A project closed through its revisions is reopened by reopening **one** revision (the «Reopen revision» button stays available even when the project is closed); the closed-project banner reminds you. Closed projects accept neither new revisions nor other changes to them.
- If the project has revisions, «Close project» does not appear and the «Status» field in the project edit is read-only; trying to force it is rejected with the message «The project status follows its revisions: open or close them instead of the project.».
- A project **without revisions** keeps using «Close project» and «Reopen project» ([Closing and reopening a project](#projects-closing)).
- A closed revision does not lock its tasks by itself: read-only mode applies when the project (that is, all the revisions) is closed.
- In data created before this feature, a closed project with revisions had revisions without a status: at start-up they are all closed, so the project stays closed.

<a id="projects-closing"></a>

### Closing and reopening a project

When the work is finished (or has to be frozen) press «Close project» and confirm. This button exists only for projects **without revisions**: if the project has revisions its status comes from them ([Open and closed revisions](#projects-revisions)).

- The project becomes **read-only**: the banner «Closed project: contents are read-only.» appears, the edit buttons disappear and every write attempt is rejected with the message «The project is closed: reopen it before making changes.».
- Its tasks no longer appear among the «Tasks to allocate» and its slots cannot be edited in planning.
- The page, reports and exports remain available for consultation.
- To edit it again use «Reopen project» (if it has revisions: «Reopen revision» on one of them).

Deleting a project (with confirmation) also removes revisions, tasks, slots and time logs: it is permanent.

<a id="tasks-hours"></a>

## Tasks and the hours model

<a id="tasks-hours-container"></a>

### The task as a container of the hour budget

Every task starts with a planned hour budget («Planned hours») and accumulates the hours actually worked («Logged hours»). The task is an **hour container**: even if the work will be carried out over several periods, by several people or with interruptions, the task stays **one single task**.

**Do not create copies or child tasks just to split the work.** To distribute the work over time you use *allocation slots* ([Slot planning](#slot-planning)); to handle an interruption you shorten or move the slots ([Interruptions](#interruptions)).

The «Copy task» button does **not duplicate right away**: it puts the task **in memory**. Then, in a project overview, «Paste task» (next to the task creation buttons) creates the copy where you are, even in **another project** ([Copying and pasting a task](#tasks-hours-copy-paste)). The copy is a new **independent** task with the same definition data (name, description, planned hours, dates, place, exceptions, notes), open, with zero logged hours and without slots or comments. Use it for similar jobs, not to split a task.

<a id="tasks-hours-fields"></a>

### Task fields

The task form («New task» or «Edit task») collects:

- **Name** (required), «Revision», «Folder» (shown if the project has folders; it lists those of the chosen revision), «Status» and «Task owner» (who supervises progress and changes; recipient of some notifications).
- **«Planned hours»**: the hour budget (fractions of an hour too, in steps of 0.25).
- **Optional dates:** «Start date» and «Due date». A task may have neither, for flexible planning.
- **«Time slot»:** start and end of the expected daily time range (informational, for detailed planning).
- **«Place of work»:** «On site (company)», «At client» or «Remote». With «At client» you choose the «Client address» from those of the project's client. The form no longer asks for a site: a task that already has one keeps it and the map shows it on that site.
- **«Working-day exceptions»:** «Working Saturday», «Working Sunday» and «Working holidays» are the default values with which the task's **new slots** are proposed: they do not change the resource's working days. «Flexible date» is an informational indication.
- **«Linked milestone»:** a link recorded for reference; it does not affect dates.
- **«Start linked to tasks»** and **«End linked to tasks»:** you can choose **more than one task** in each list (a checkbox per task, with search by name; the chosen tasks appear as labels above the list). Only tasks of the same project are allowed, never the task itself, and without cycles (A after B and B after A). See [Task links and date recalculation](#tasks-hours-links).
- **«Annotation»:** a short plain-text note, collected in the «Annotations» view ([Annotations](#advanced-views-annotations)). Description and notes support Markdown.

<a id="tasks-hours-folders"></a>

### Task folders

For projects with many tasks you can organise them in **hierarchical folders** (parent folders and subfolders), for example "Assembly" › "Group" › "Carpentry" with the work tasks at the bottom. Folders are **organisational groupings**, not tasks: they have no hours of their own and are not meant to split work, so the formulas of the hours model do not change.

- **Where they live.** Folders belong to a revision (or to «No revision») and appear in the task list of the project overview, before the tasks of the root. The arrow to the left of the name collapses or expands them.
- **Creating.** «New folder» (above the tasks, or next to a revision title) creates a folder in the root; «Subfolder» on a folder row creates one inside it; the «Task» button on the folder row creates a task already placed there. In the task form the «Folder» field lets you move it (it lists the folders of the chosen revision; when you change the revision the task goes back to the root of the new revision).
- **Editing.** «Edit folder» changes name, «Revision» and «Parent folder» (the revision root is called «— Revision root —»); the up/down arrows reorder sibling folders. A subfolder always follows the revision of its parent; changing the revision of a folder also moves its subfolders and tasks. A folder cannot be moved into itself or into one of its subfolders and there are at most 10 levels.
- **Deleting.** «Delete folder» **does not delete the tasks**: the subfolders and tasks it contains move up to the parent level.
- **The folder hour budget.** A folder row shows the task count and the three bars with the **total of the contained tasks, subfolders included**: planned, allocated (sum of the slots) and logged hours, with any excess highlighted. It is a computed sum: each task sits in a single folder, so hours are never counted twice and the project «Planned hours» stay the sum of the tasks.
- **In the task detail** the full path ("Assembly / Group / Carpentry") appears under «Folder» and in the breadcrumb at the top.
- **Permissions and closed projects.** Folders use the task permissions (read, create, update, delete) and, like tasks, cannot be changed in closed projects. Folders are included in the project copy and in the JSON export/import.

<a id="tasks-hours-reorder"></a>

### Reordering and moving tasks and folders

In the project overview you can **reorder tasks and assign them to a revision or a folder** directly from the list, by dragging them. You need the edit permission on tasks and the project must be open; otherwise the list is read-only and the handles do not appear.

- **Dragging a task.** Grab the row (the handle to the left of the name shows it can be dragged) and drop it: on **another task**, to put it **before** (upper half of the row) or **after** (lower half) that task, even in another folder or revision; on **a folder**, to put it at the end of the folder; on the **heading of a revision** (or of «No revision»), to put it at the end of that revision's root. A dashed frame or a coloured line shows where it will end up.
- **Dragging a folder.** Drop it on another folder to make it **its subfolder** (with all its contents) or on a revision heading to bring it to the root of that revision, with subfolders and tasks. A folder cannot be moved into itself or into one of its subfolders, nor beyond 10 levels: in those cases the drop is not accepted. To change the order of sibling folders use the up/down arrows.
- **Assignment rules.** Tasks, folders and subfolders always belong to the same revision: bringing a task into a folder gives it the folder's revision, bringing it to another revision takes it out of the folder and puts it in the root of the new revision. Planned hours, slots and time logs never change: only the position moves.
- **Keyboard (and touch) alternative.** The up/down arrows next to a task change the order among the tasks of the same level; «Move to…» (on the row of a task or a folder) opens a dialog where you pick the destination «Revision» and «Folder» (or «Parent folder»): the item goes to the end of the chosen destination. Browser drag and drop does not work on touch screens: use these buttons there.
- **Manual order.** The order in which tasks appear (in the list, in folders and in the other views) is the one **set by hand** with arrows and dragging; the application does not reorder tasks by due date on its own.
- After each move the folder totals and the project hours are updated. If the project has been closed in the meantime «The project is closed: reopen it before making changes.» appears and the list is reloaded.
<a id="tasks-hours-copy-paste"></a>

### Copying and pasting a task

«Copy task» (on the task row and in the task detail) **puts the task in memory** without duplicating it; the name of the copied task appears next to the creation buttons of the task panel, with an X to clear the memory. The memory lasts as long as the browser tab (it survives a reload and is cleared when the user changes).

**«Paste task»** appears, while a task is in memory, next to «New task», on the row of every revision and on that of every folder: the copy is created **at that point** (the revision and folder you are in), even in a **different project** from the source. In the same project the name gets the "(copy)" suffix; in another project the name stays unchanged.

- The copy is a new independent task: «Open» status, **logged hours at zero**, no slots, comments or attachments; it keeps planned hours, dates, time slot, place, owner and exceptions.
- **In the same project** the milestone, the address and the links between tasks are kept too (as before). **In another project** the milestone and the links are not carried over (they belong to the source project); the client address and plant are kept only if the two projects have the same client, while company sites always stay.
- The destination project must be **open** (otherwise: «The project is closed: reopen it before making changes.») and you need the create permission on tasks; you can however copy **from** a closed project.
- If the copied task has been deleted in the meantime «The copied task no longer exists: copy the task again.» appears and the memory is cleared.

<a id="tasks-hours-links"></a>

### Task links and date recalculation

Links keep the dates of the tasks of the same project aligned. The specification does not define their exact meaning, so the application adopts this interpretation:

- **«Start linked to tasks» = predecessors.** The task starts on the **first working day after the latest due date** among the chosen tasks. Chosen tasks without any date are ignored.
- **«End linked to tasks» = successors.** The task's due date is the **last working day before the earliest start date** among the chosen tasks. Chosen tasks without any date are ignored.
- **Linked task with a single date.** If a chosen task has only the due date (or only the start date), the missing date is **deduced for the calculation only**, without writing it on that task: going backwards from the due date (or forwards from the start) the **remaining hours** (planned − logged) not yet covered by assignment slots are consumed on the working days of the task's plant (Saturday/Sunday, national and plant holidays) and with the daily capacity of the assigned resources (sum of daily hours × load; with no assignments, the hours of the execution place). The deduced date never goes beyond the first (or last) slot of the task. Absences and permits of the resources are not considered.
- **The other date is calculated from the hours.** If the task has its start linked and the due date is missing (or falls before the start), the due date is calculated from the start; if it has its end linked and the start is missing (or falls after the due date), the start is calculated backwards from the due date. The duration is **planned hours ÷ daily hours** of the execution place («On site (company)», «Remote», «At client»; 8, 8 and 10 hours by default, changeable in «Application settings», see [Application settings](#admin-data-settings)), rounded up, with a minimum of 1 day. This way the dates propagate along the whole chain of linked tasks. A date that is already entered and consistent is not touched.
- **Working days.** Monday to Friday are counted; Saturday and Sunday only if the task has «Working Saturday» / «Working Sunday»; holidays (national and local) are excluded unless «Working holidays» is set.
- **Planned hours never change**: only dates move. If the constraints are incompatible (the start imposed by the predecessors falls after the end imposed by the successors) the task is left unchanged and the recalculation reports it.
- A task that has no predecessors (or successors) with the needed date keeps the dates entered by hand.

**When it is recalculated.** When a task with links, changed dates or changed planned hours is saved, and cascading to the tasks that depend on it (also through chains of links), in the same operation. «Completed» and «Cancelled» tasks are never moved (they still act as a reference for the others) and a closed project is not touched.

**Calculated dates and dates entered by hand.** Dates written by the calculation (for example the due date deduced from the hours) are recalculated whenever hours, dates or links change: if you reduce the planned hours, the calculated due date gets shorter. A date you change in the task is respected when you save, even if the links would suggest another one, and the dates of the tasks that depend on it are updated accordingly; a date you clear is recalculated. Dates entered by hand are overwritten only by a later change to the linked tasks or by «Recalculate dates».

**«Recalculate dates».** In the tasks panel of the project overview, the «Recalculate dates» button (shown when at least one task has links, with the update permission on tasks and the project open), after a confirmation, rebuilds the dates of all tasks with links from the links and the remaining hours, including those entered by hand: use it to start over when old dates are left behind. It shows how many tasks were updated; if two constraints are incompatible it lists the tasks left unchanged.

**Where you see them.** The task row shows "Starts after: …" and "Ends before: …"; in the task detail the links are listed under «Start linked to tasks» and «End linked to tasks».

**Example.** "Design" is due on Thursday 4 March and "Wiring" on Thursday 11 March; "Testing" (16 planned hours, on site at 8 hours per day) has both as «Start linked to tasks»: it will start on Friday 12 March and be due on Monday 15 March. If you then move the due date of "Wiring" to Thursday 18 March, "Testing" moves to Friday 19 March (due Monday 22) and, if it is in turn linked to another task, moves that one accordingly.

**Limits.** Only tasks of the same project are allowed, never the task itself, and cycles (A after B and B after A) are rejected. Links do not change slots or logged hours; a task's start/due date does not automatically move its slots.

<a id="tasks-hours-statuses"></a>

### Task statuses

The statuses are «Open», «In progress», «Completed», «Paused» and «Cancelled».

- **«Completed» and «Cancelled» close the task:** remaining hours become 0, hours and assignments can no longer be changed (a banner with the reason appears), the task leaves the «Tasks to allocate» and is not evaluated against the deadline. To edit it again change the status (for example with the Kanban board or the task form).
- **«Paused» is only a status:** it does not touch slots or hours. To really free a resource's days you must shorten or move the slots ([Interruptions](#interruptions)).
- An «Open» task can keep accumulating hours even beyond the planned amount.

<a id="tasks-hours-hours"></a>

### Hours: planned, allocated, logged, remaining

| Quantity | Meaning | How it is calculated |
| --- | --- | --- |
| Planned hours (`planned_hours`) | The task's hour budget | You enter it |
| Allocated hours (`allocated_hours`) | Hours covered by slots | Sum of the hours of all the task's slots, always up to date |
| Unallocated hours | Hours still to be placed | `max(0, planned − allocated)` |
| Logged hours (`logged_hours`) | Hours actually worked | Sum of the time log entries |
| Remaining hours (`remaining_hours`) | Work still to be done | `max(0, planned − logged)`; 0 if the task is completed or cancelled |
| Completion (`completion_pct`) | Progress | `min(100, round(logged ÷ planned × 100))`; 0 if planned hours are 0 |
| Excess | Hours beyond plan | `max(0, logged − planned)` |

**Unallocated** hours are calculated on planned hours and do not take into account those already logged.

**Example.** A 40 h task has slots for 24 h and 10 h logged: 16 h are unallocated, 30 h remaining, completion 25%. If the logged hours rise to 46, the remaining hours are 0, completion stays at 100% and the excess is 6 h: the task, if you do not mark it as completed, stays open and can keep accumulating hours.

<a id="tasks-hours-bars"></a>

### The three visual bars

Every task card or row (project overview, «Tasks to allocate» panel, task detail, «My assignments») shows three overlaid bars at a glance:

1. **Total duration** (grey): the planned hours, the 100% reference.
2. **Assigned duration** (blue): the share already covered by slots. The **amber** stretch is the remainder still **unallocated**. If slots exceed the plan, the "allocated beyond plan" share also appears.
3. **Completed duration** (green): the logged hours. If they exceed the planned ones, the extra part is **red** and a label shows the excess (for example "excess +6 h").

The length of the bars is scaled to the highest value among planned, allocated and logged: when a share exceeds the plan, a small marker shows where the planned hours end and the excess remains visible beyond that point. In expanded cards the values in hours and percentage are written next to each bar; in compact ones there is a summary line and a screen reader reads the bar labels.

How to read them: if the blue bar is short compared to the grey one, the task has hours to allocate; if the green one is short compared to the blue one, the assigned work has not yet been done or logged.

<a id="tasks-hours-deadline"></a>

### Status against the deadline

Next to the task name a label appears that says whether the task is on track for the expected deadline. The rule is deliberately simple and is evaluated in this order:

1. Task «Completed» or «Cancelled»: «Closed» (no evaluation).
2. No deadline: «No deadline».
3. No remaining hours: «On track».
4. Today is past the deadline and hours remain: «Late».
5. The last allocated slot ends after the deadline: «At risk».
6. There are unallocated hours and 14 days or fewer remain until the deadline: «At risk».
7. In all other cases: «On track».

In the task detail, below the bars, you also find the time window: start date (or first slot), deadline and end planned by the slots.

<a id="tasks-hours-operations"></a>

### Operations on a task

- **Create:** from the project overview, «New task» (or «Task» inside a revision). You need the create permission on tasks.
- **Edit:** «Edit» on the task card. When you change planned hours or status, remaining hours and completion are recalculated immediately.
- **Reorder:** the up/down arrows in the project overview.
- **Delete:** also deletes the task's slots and time logs (with confirmation).
- If the project is closed all changes are blocked ([Closing and reopening a project](#projects-closing)).

<a id="slot-planning"></a>

## Slot planning

<a id="slot-planning-concepts"></a>

### Concepts: slot, capacity, load

An **allocation slot** commits a resource to a task for a range of dates. It has a resource, a start and end date, the «Allocated hours», a «Load %», the exceptions for Saturday/Sunday/holidays and notes. A task can have **several slots**, even on different resources and in distant periods.

- The **usable days** of a slot are the resource's working days in the range, excluding holidays (unless an exception applies) and approved absences.
- The **capacity** of a day is `(resource's hours per day − approved permit hours) × load %`, plus any **overtime** declared on the slot ([Overtime](#slot-planning-overtime)). The slot's capacity is the sum of its usable days.
- The slot's hours are **distributed over the usable days** in proportion to each day's capacity. If you do not specify the hours, the slot uses all of its capacity.
- The «Load %» (from 1 to 100) says how much of the resource's day you dedicate to the task: with 50% and 8 h per day each usable day is worth 4 h.
- The task's allocated hours are always the sum of the slots; creating, shortening, moving or deleting a slot immediately updates allocated and unallocated hours ([Tasks and the hours model](#tasks-hours-hours)).

<a id="slot-planning-overtime"></a>

### Overtime

If meeting the schedule requires working **beyond the resource's normal capacity** (usually 8 hours per day), declare the overtime on the slot with the «Overtime per day (h)» field of the slot window (from 0 to 24, in steps of 0.25; 0 = no overtime).

- Overtime is **for every usable day** of the slot and is **added to the day's normal capacity**: with 8 h per day and «Overtime per day (h)» = 2 every usable day is worth 10 h, so a 5-day slot accepts up to 50 «Allocated hours» instead of 40.
- It only applies to usable days: it does not make an absence, a holiday or a day without normal capacity usable. It is not scaled by the «Load %».
- Normal capacity plus overtime cannot exceed **24 hours per day** (otherwise the `INVALID_OVERTIME` error).
- The preview shows "normal capacity … h + overtime … h = … h". In the planner the slot carries a label with the overtime hours per day (for example "+2h") and the lane summary shows the declared overtime hours; the task detail and the slot export (column `overtime_hours_per_day`) report it too.
- If you remove or reduce the overtime without specifying the hours, the slot's hours are rescaled to the new capacity and the hours no longer covered return to unallocated on the task.
- When overloads are computed, the overtime declared by the slots active on a day **is added to the resource's capacity for that day** ([Conflicts, warnings and blocking errors](#slot-planning-conflicts)): the 10 hours of the example are not an overload. In the «Resource load» view and on the dashboard the available hours include the declared overtime.

<a id="slot-planning-planner-page"></a>

### The Planning page

Open «Work» › «Planning» (shortcut <kbd>g</kbd> <kbd>l</kbd>). The page has:

- **Toolbar:** «Day» view (14 days from the current week), «Week» (12 weeks) or «Month» (6 months); arrows to move the window (by 1 week, 4 weeks or 3 months), «Today», «Go to date»; the «Projects» filter (see below); the «Resources» list to choose which to show; «Conflicts only»; «Hidden resources»; «Export slots» ([Slot export](#reports-exports-slots)).
- **«Tasks to allocate» panel:** the tasks of open projects that still have unallocated hours (excluding completed and cancelled), with search field, bars and deadline. You need the create permission on slots to see it. The **search** accepts **several keywords**: a task appears only if it contains all of them, in any order and even as part of a word, ignoring case and accents ("citta" finds "Città"). It searches the task data (name, description, annotation, notes, status, place of execution and, if you can read users, the owner), the project **name**, **code** and «Client code», and the **client name** (if you can read clients). Hovering the field shows a reminder; each card shows the project code and name and the client.
- **Resource lanes:** one per resource, with a column per day. On the left the summary "allocated hours / available hours" of the visible period. The days of «Holiday», «Non-working», «Absence», hourly permit and «Travel block» are coloured; days with load above availability are highlighted as «Overload».
- **Legend** of the colours above the grid.

Slots are bars coloured by project, with the task name and hours. Filters and time window are stored in the page address. Without edit permissions the page is read-only.

**The «Projects» filter helps you pick the right project.** Each entry shows the project **internal code** and name, the **client** (if you can read clients), the «Client code» (if any) and the **number of tasks not yet assigned**, for example "P-2027-01 · Linea 3 — Rossi · Client code: CLI-9 · 3 to assign". "Not assigned" follows the same rule as the «Tasks to allocate» panel: a task that is not completed or cancelled, in an open project, with planned hours not yet covered by slots (even if only partly assigned); closed projects show «Closed» instead of the count. The count uses the data already loaded by the page and updates as slots are created or deleted.

**The «Projects» filter does not hide the other projects.** When you choose a project, the **assignments of the same resources on tasks of other projects stay visible** with a **neutral** colouring (grey, dashed border) and a dedicated legend entry, so you can see where the resources are already busy and where to place the new slots. Slots of other projects are **view-only** under this filter: they cannot be dragged, resized or selected for deletion, and a click opens the task they belong to. The panel of tasks to allocate and the overload warnings keep considering all the slots of the resource. Choosing «All» brings back the normal colours.

<a id="slot-planning-drag-drop"></a>

### Assigning with drag-and-drop

1. Open Planning and choose the view (to assign to precise days use «Day»; for long periods «Week» or «Month»).
2. In the «Tasks to allocate» panel find the task (search field or scrolling).
3. **Drag the task card** onto the resource's lane, on the day you want. The slot's start snaps to the day you drop on in the «Day» view, to the Monday of the week in the «Week» view and to the first of the month in the «Month» view.
4. The «New slot» window opens, already filled in: resource, «Start date», «End date» (calculated to cover the hours still to be allocated, with 100% load) and suggested hours. Change what you need.
5. Read the **preview** at the bottom: usable days, capacity, hours and the list of errors (red) and warnings (orange) ([Conflicts, warnings and errors](#slot-planning-conflicts)).
6. Press «Assign». The task stays in the panel as long as it has unallocated hours.

**Editing an existing slot:**

- **Move:** drag it onto another day or another lane (another resource). It is saved immediately and keeps its duration in calendar days.
- **Resize:** drag the handle on the left or right edge. The opposite edge stays fixed.
- **Edit in detail:** click the slot to open «Edit slot» (resource, dates, hours, load, overtime, exceptions, notes); from there you can also delete it with «Delete».
- If the change is rejected (blocking error) a message appears and the slot stays as it was, highlighted.
- Slots of completed or cancelled tasks or of closed projects cannot be edited: clicking opens the task.

If you change the dates without specifying the hours, the slot's hours are **rescaled** in proportion to the new capacity: this is the mechanism that gives the task back the hours no longer covered ([Interruptions](#interruptions)).

<a id="slot-planning-non-contiguous"></a>

### Non-contiguous and alternating periods

A slot always covers a continuous range of dates. To work in discontinuous or alternating periods (single days, weeks, months, repeated windows) you create **several slots of the same task**, even on the same resource.

**Example:** a 40 h task is carried out Monday–Wednesday of weeks 1 and 3.

1. Drag the task onto the resource's lane, Monday of week 1; set the end to Wednesday and the «Allocated hours» to 20 → «Assign».
2. The task is still in the panel (20 h remain unallocated): drag it again onto Monday of week 3, end Wednesday, «Allocated hours» 20 → «Assign».
3. The two bars are separate and the task's three bars show 40 h allocated.

Always specify the hours of the individual slots when you create more than one, otherwise the first slot would use all of its capacity and might exceed the planned hours (warning `TASK_OVER_ALLOCATED`). You can also split the same task among different resources by creating one slot for each.

<a id="slot-planning-exceptions"></a>

### Exceptions: Saturday, Sunday, holidays

The resource's working days (normally Monday–Friday) are never modified for a single job. To work on a day that is normally non-working you use the **slot exceptions**:

- «Saturday», «Sunday»: make those days usable for this slot.
- «Holidays»: makes usable the holidays that fall on a working day.

They are turned on in the slot window, «Exceptions» section. On the task («Working-day exceptions») you can set the default values with which new slots are proposed.

Useful rules:

- A holiday that falls on a Saturday or Sunday requires **both** exceptions (for example «Sunday» and «Holidays» for Easter Sunday).
- An approved absence always excludes the day, even with the exceptions.
- The preview immediately shows how many usable days and how many hours of capacity you get.

**Example:** for an intervention that includes a Saturday and a Sunday with a resource who works Monday to Friday, open the slot and tick «Saturday» and «Sunday»: the two days enter the calculation and the resource's page stays unchanged.

<a id="slot-planning-conflicts"></a>

### Conflicts, warnings and blocking errors

When you save a slot the application evaluates it and distinguishes two cases:

- **Blocking errors:** the slot is not saved; the message says what to fix.
- **Warnings:** the slot is saved but the problems are highlighted and flagged.

**Blocking errors** (code → meaning in plain words):

| Code | What it means | How to resolve |
| --- | --- | --- |
| `NO_USABLE_DAYS` | There is no working day for the resource in the range («No usable working days in the range for this resource.») | Widen the dates or turn on the Saturday/Sunday/holidays exceptions |
| `RESOURCE_UNAVAILABLE` | All working days in the range are covered by approved absences or permits | Move the slot or choose another resource |
| `TRAVEL_BLOCKED` | The task is «At client» and the resource has travel blocks on some usable days | Exclude those days, choose another resource or change the task's place |
| `CAPACITY_EXCEEDED` | The hours specified exceed the slot's capacity (overtime included) | Reduce the hours, lengthen the slot, raise the load % or declare overtime |
| `INVALID_OVERTIME` | Normal capacity plus overtime exceeds 24 hours per day | Reduce the overtime |
| `SLOT_RANGE_TOO_LONG` | The slot lasts more than 3 years | Split it into several slots |
| `INVALID_DATE_RANGE` | The start date is after the end date | Correct the dates |

**Warnings** (non-blocking):

| Code | What it means |
| --- | --- |
| `ABSENCE_OVERLAP` | Some days of the slot are excluded because the resource has approved absences |
| `RESOURCE_OVERLOAD` | On some days the **sum of the hours** of the resource's slots exceeds its capacity (hours per day minus permits, plus the overtime declared by the slots of that day) |
| `TASK_OVER_ALLOCATED` | The allocated hours exceed the task's planned hours |

**Overlapping is not a conflict.** Two or more slots of the same resource can cover the same days with no warning at all, as long as the sum of the hours of each day stays within capacity (for example 4 h + 4 h on an 8 h day). Warnings, notifications, highlighting in the lane and the «Conflicts only» filter appear **only when the sum of the hours exceeds the capacity**.

**Where you see them:**

- In the **preview** of the slot window, updated as you change the fields.
- After saving, a «Slot saved with warnings» notice and the slots involved in the overload marked with an exclamation mark and a dashed outline in the lane; the «Conflicts only» filter shows only those.
- In the «Alerts» view ([Alerts](#advanced-views-alerts)) and, for overloads, in a **notification** to the task owner, the project manager and the users linked to the resource.

**How to resolve them:** shorten or move one of the slots, reduce the «Load %», declare the overtime needed, assign the work to another resource or redistribute the hours.

<a id="slot-planning-multi-select"></a>

### Multiple selection and deletion

With <kbd>Ctrl</kbd>, <kbd>Cmd</kbd> or <kbd>Shift</kbd> held down, clicking a slot adds it to or removes it from the selection (from the keyboard: <kbd>Space</kbd> on the active slot). A bar shows the number of selected slots with «Delete selected» (after confirmation) and «Clear selection». The hours of deleted slots return to unallocated on their respective tasks. Deletion requires the delete permission on slots.

<a id="slot-planning-keyboard"></a>

### Keyboard

Planning can be used without a mouse:

- On a task card, the «Assign…» button opens the «New slot» window where you choose resource and dates with the form fields, without dragging.
- With the <kbd>Tab</kbd> key you reach every slot: <kbd>Enter</kbd> opens «Edit slot», <kbd>Space</kbd> selects it.
- Moving or resizing a slot from the keyboard is equivalent to changing the dates in the edit form.
- <kbd>Esc</kbd> closes the window. The Kanban board has a status selector as an alternative to dragging.

<a id="slot-planning-from-task"></a>

### From the task detail

You can also create and edit slots from the task page: «Allocation slots» section, «New slot» button (same window with preview) and, for each row, edit and delete. A table lists resource, period, hours, load, overtime and exceptions of each slot.

<a id="interruptions"></a>

## Work interruptions

<a id="interruptions-principle"></a>

### The principle

In Project Planner there is **no table of interruptions or pauses**, nor an "interrupt task" command. An interruption is handled in the most natural way: **by reducing, truncating or moving the dates of the allocation slots**.

- The hours the slot no longer covers return **automatically** to the task's «Unallocated hours», ready to be reassigned later, on other dates or to other resources.
- The **logged hours do not change**: the work already done stays recorded.
- The task stays **one single task**: no copies or child tasks are needed.

<a id="interruptions-recalculation"></a>

### How the recalculation works

When you change a slot's dates (or the resource, the «Load %» or the exceptions) **without typing new hours**, the application keeps the ratio between hours and capacity constant: in practice, the hours for each usable day stay the same.

| Operation on the slot | Effect on hours |
| --- | --- |
| I shorten the end date (5 days, 40 h → 3 days) | The slot goes to 24 h: **16 h return to unallocated** |
| I lengthen the slot (3 → 5 days) | Hours rise in proportion (the `TASK_OVER_ALLOCATED` warning may appear if they exceed the planned hours) |
| I move the slot onto days with holidays or absences | Hours drop in proportion to the capacity lost |
| I delete the slot | **All** its hours return to unallocated |
| I type the «Allocated hours» myself | The hours specified apply (within the slot's capacity) |

If the new position has no usable days or exceeds the limits, the change is rejected with an error and the slot stays as it was ([Conflicts, warnings and errors](#slot-planning-conflicts)).

<a id="interruptions-flow"></a>

### Example: interrupting and resuming a task

Anna works on task A (40 h) with a slot from Monday to Friday (5 days × 8 h). On Wednesday morning an urgent job B arrives that occupies Anna from Wednesday to Friday.

1. Open «Planning» and find task A's slot in Anna's lane.
2. **Truncate the slot**: drag the right-edge handle from Friday to Tuesday (or click the slot, in «Edit slot» bring the «End date» to Tuesday and leave the hours unchanged, then «Save»).
3. The slot now covers Monday–Tuesday with 16 h. The remaining 24 h have returned to **unallocated**: in task A's three bars the blue bar gets shorter and the amber stretch appears, and the task reappears in the «Tasks to allocate» panel with "24 h to allocate".
4. **Assign the urgent job**: drag task B onto Anna's lane from Wednesday to Friday and press «Assign».
5. **Resume A later**: drag task A from the panel onto Anna's lane in the following week. The «New slot» window proposes the 24 h still to be allocated and a suitable end date; press «Assign». Now task A has two non-contiguous slots and all its hours are assigned again.
6. **Check:** A's logged hours are still what was recorded, and the remaining hours and completion have not changed.

<a id="interruptions-alternatives"></a>

### Other ways to interrupt

- **Move the whole slot:** drag it onto other days or another resource; the duration in days stays the same.
- **Split into two periods:** shorten the existing slot and create a second slot for the rest of the work, specifying the hours of each ([Non-contiguous periods](#slot-planning-non-contiguous)).
- **Hand the work over to another resource:** shorten the first one's slot and create a new slot on the second for the freed hours.
- **Postpone everything:** delete the slot (with «Delete»): all the hours return to unallocated.

<a id="interruptions-notes"></a>

### What does not change and what to keep in mind

- **Logged hours, remaining hours and completion** never change when you edit slots: they depend only on the time log.
- Unallocated hours are `planned hours − allocated hours` and **do not subtract the hours already logged**. For this reason, when you interrupt, **cut from the end** of the slot: the days already worked stay covered and do not end up among the hours to allocate. If you cut from the start, the hours already worked still return among the unallocated ones.
- The task's «Paused» status is not a planning interruption: it does not free the resource's days ([Task statuses](#tasks-hours-statuses)).
- A task with unallocated hours close to the deadline appears «At risk» ([Status against the deadline](#tasks-hours-deadline)) and, if the deadline is imminent and hours remain to be worked, also in the «Alerts» view.

<a id="time-logging"></a>

## Time logging

<a id="time-logging-what"></a>

### What it is

The time log records the hours **actually worked** on a task. Each entry has a resource, a date, the hours, an optional slot and notes. The task's «Logged hours» are the sum of its entries and from them derive the remaining hours, completion and any excess ([Hours](#tasks-hours-hours)).

<a id="time-logging-log"></a>

### Logging hours

**From the task:**

1. Open the task (from «Projects», from Planning or from the Kanban board).
2. In the «Time logs» section fill in the form: «Resource» (by default the resource linked to your user), «Date» (by default today), «Hours» (from 0.25 to 24, in steps of 0.25), «Slot (optional)» and «Notes».
3. Press «Log hours». The three bars, the logged and remaining hours and the completion update immediately.

**From «My assignments»:** for each assigned task press «Log hours» and fill in the same form.

Notes:

- The «Slot (optional)» links the entry to a slot of the same resource and the same task: it is only used as a reference.
- If your user has no linked resource you must choose one in the form («Select a resource…»); with the «Own only» scope you can only log for your own resource.
- The form is not available if the project is closed or the task is «Completed» or «Cancelled».

<a id="time-logging-over-planned"></a>

### Beyond the planned hours

Hours are **never blocked** by the hour budget: a task you have not marked as completed stays open and can keep accumulating hours even after reaching or exceeding the planned ones.

- When an entry takes the time log beyond the plan, a warning with the excess appears.
- The task shows the excess in red in the third bar and in the data («Excess»).
- The task owner and the project manager receive a "planned hours exceeded" notification (not whoever logged the hours).
- Tasks beyond plan are listed in the Dashboard, in «Alerts» and in «Task review» ([Advanced views](#advanced-views)).
- Completion never exceeds 100%; the excess is read in the hours.

<a id="time-logging-correct"></a>

### Correcting a mistake

The task's table of entries shows date, resource, hours, slot and notes. To correct a wrong entry **delete it** (trash icon, with confirmation) and enter it again: the totals are recalculated immediately. Deletion is only allowed to whoever has the delete permission on the time log.

<a id="time-logging-early-close"></a>

### Early closing

If a task finishes before using all its hours, set it to «Completed»: the remaining hours become 0 even if the logged ones are fewer than the planned ones. The completion percentage, instead, keeps reflecting the logged hours against the hour budget. Setting it back to «Open» or «In progress», the remaining hours are again calculated on the time log.

<a id="time-logging-notes"></a>

### What the time log does not do

- It does not change slots: hours worked and hours allocated are independent quantities ([Interruptions](#interruptions)).
- The project's «Interventions» are a separate descriptive archive: they do not feed the tasks' time log ([Project archives and sub-modules](#project-modules-interventions)).

<a id="project-modules"></a>

## Project archives and sub-modules

In each project's page the tabs below the summary give access to the project archives. Each tab appears only if your role has read permission on the corresponding section; the write buttons require create, update or delete permissions and disappear if the project is closed ([Closing and reopening a project](#projects-closing)).

<a id="project-modules-interventions"></a>

### Interventions carried out

«Interventions» tab: the archive of interventions carried out on the project.

1. Press «New intervention».
2. Enter date, description, hours (optional), the «Resource» involved (optional) and notes.
3. The total at the bottom adds up the hours of the interventions ("Total intervention hours").

Interventions are a descriptive log: they do not change slots or the tasks' time log.

<a id="project-modules-issues"></a>

### Client issues

«Client issues» tab: requests, problems or feedback, with resolution status and internal assignment.

1. «New issue»: title, «Source» (Client or Internal), «Severity» (Low, Medium, High, Critical), «Status» (Open, In progress, Closed), «Due date», «Assigned to» and description (Markdown).
2. The user you assign the issue to receives a notification.
3. The «Status» filter above the list narrows the issues shown.

**From issue to task.** To turn an issue into plannable work:

1. Open the issue and press «Create task from issue».
2. Confirm the name and «Planned hours»: the task is created in the project with the issue's description and deadline and stays **linked** to it («Linked task»).
3. Then plan it like any other task ([Slot planning](#slot-planning)).

If the task already exists use «Link existing task» (only tasks of the same project can be chosen); «Unlink task» removes the link without touching the task.

<a id="project-modules-attachments"></a>

### Notes and attached documents

«Attachments» tab (and «Notes and attached documents» section in the task page for the task's attachments).

An attachment can be of two kinds:

- **File kept by the server.** Press «Choose file…» and select a file from your computer: it is **uploaded** and kept in a dedicated folder on the server (maximum size 25 MB by default, changeable by whoever runs the server). The list shows «File kept on the server» with a «Download» button: downloading requires being signed in and having read permission on attachments.
- **Link or path.** Type, in the «Link or path» field, an http(s) URL or a network or local path such as `\\server\cartella\file.pdf`. http(s) links are clickable; network or local paths are shown as text, to be copied and opened with your own system.

> **Why «Choose file…» uploads the file.** For security a browser never reveals the real path of a file picked from the computer: the only way to use it is to upload it to the server. A file chosen with the picker is therefore **always** kept in the dedicated folder, whatever the attachment setting is.

What happens to a **path typed by hand** depends on the setting chosen by the administrator in «Application settings» ([Application settings](#admin-data-settings)):

- «Keep the file at the specified path (only the link is saved)» (default): the path stays a plain reference and the file is not touched.
- «Copy the file into the dedicated folder and update the path»: if the path is local and inside one of the folders allowed by the administrator, the server **copies the file** into the dedicated folder and **updates the path** to that of the copy. http(s) URLs are never copied and a path outside the allowed folders stays a plain link. If the file named inside an allowed folder does not exist or exceeds the size limit, an error appears and nothing is saved.

The attachment dialog always tells you what will happen, for instance «The file will be uploaded and kept by the server in the dedicated folder.» or «Only the link or path will be saved: the file is not copied.».

1. «New attachment»: «Title», «File name», «Link or path» or «Choose file…», and notes. When a file is chosen the typed path is not used.
2. With «Level» you choose whether the attachment belongs to the project, to one of its tasks or to one of its offers.
3. The list also shows who entered it.
4. When editing, choosing another file or changing the path **replaces** the previously stored file (or **deletes** it, if the new value is a plain link); if you do not touch the path the file stays. Deleting the attachment, the task or the project also deletes the stored file.
5. Stored files are **not part** of the JSON Import/Export ([JSON Import/Export](#admin-data)): an imported attachment keeps its title, file name and notes, but without the file.

<a id="project-modules-meetings"></a>

### Meeting minutes

«Meeting minutes» tab.

1. «New meeting»: title, date, start and end time, «Participants» (chosen among the resources), «Agenda», «Minutes / decisions» (Markdown) and notes.
2. The «Recurring» tick with the «Day of the week» indicates a meeting that repeats every week: in the «Controls calendar» it appears every week starting from the start date.
3. With the «Own only» scope you only see the meetings your own resource attends.

<a id="project-modules-offers"></a>

### Offers

«Offers» tab: project quotes, divided into phases.

1. «New offer»: title, «Offer code», «Status» (In progress, Sent, Accepted, Rejected), «Execution start» and «Execution end» (the installation and support period at the customer site; the end cannot be before the start) and notes. Notes support Markdown (headings, lists, tables, bold…) and, when pasting from email, Excel or web pages, the formatting is converted ([Markdown fields and pasting from other applications](#getting-started-markdown-paste)).
2. In the offer add lines with «New line»: «Phase», «Estimated hours», «Unit cost» (cost per hour, no currency) and order. The line's cost is hours × unit cost.
3. The offer shows the total hours and cost, the code, the status and the execution period.
4. «Copy offer» duplicates the offer with its lines and execution period, useful for variants: the code and attachments are not copied and the status restarts as «In progress».
5. Each offer has its own «Notes and attached documents» section, which works like the project's ([Notes and attached documents](#project-modules-attachments)): files uploaded to the server or links/paths. An offer's attachments also appear in the project's «Attachments» tab, with the «Offer» level and the offer name, and are deleted together with it.

Offers do not create tasks or planned hours: they are an estimate archive.

<a id="project-modules-updates"></a>

### Project updates

«Updates» tab: a chronological board of project news. «New update» requires a title and content (Markdown); the author is the user who publishes it.

<a id="project-modules-comments"></a>

### Project comments

«Comments» tab: collects, **read-only**, the comments of all the project's tasks. To write or edit a comment open the task ([Comments and mentions](#comments-notifications-comments)).

<a id="project-modules-report"></a>

### Project report

«Report» tab: PDF, email and Markdown of the project, with content selection ([Reports and exports](#reports-exports)).

<a id="comments-notifications"></a>

## Comments, mentions and notifications

<a id="comments-notifications-comments"></a>

### Task comments

Every task has a discussion in its own page, «Comments» section.

1. Write in the «New comment» field and press «Post comment».
2. The author (or whoever has update/delete permission on comments) can edit a comment with «Edit comment» (the «edited» label appears) or delete it with «Delete comment».
3. Comments are **plain text**, not Markdown; @mentions are highlighted.
4. If the project is closed, comments can be read but not written.

The project's «Comments» tab collects them all, read-only ([Project comments](#project-modules-comments)).

<a id="comments-notifications-mentions"></a>

### Mentions (@)

To get a colleague's attention write `@` followed by the part of their email before the at sign: for `mario.rossi@company.com` write `@mario.rossi`; the full email also works.

- While you type, the application suggests active users: autocompletion requires read permission on users. Without that permission the rule still applies, but you must type the name in full.
- If the local part is **ambiguous** (two users share it) the mention is ignored and nobody receives the notification: use the full email.
- Every mentioned user, **except the author**, receives a notification.
- Mentions recognised by the system are highlighted more strongly in the comment.

<a id="comments-notifications-bell"></a>

### The notification bell

The bell icon in the header shows the number of unread notifications (out of the last 100 loaded; above 99 "99+" appears).

1. Click the bell to open the panel with the list, most recent first; unread ones are highlighted.
2. Click a notification to open the linked page: the notification is marked as read (this requires update permission on notifications).
3. «Mark all as read» resets the counter.
4. The panel closes with <kbd>Esc</kbd> or by clicking outside.

**Real time.** Notifications arrive **without reloading the page**, through a WebSocket connection kept open while you use the application. If the connection drops it is restored automatically with increasingly spaced attempts and, after reconnection, the list is reloaded. If you do not see the bell, your role does not have read permission on notifications.

**Language.** The server generates the texts in English: the interface shows them in the language you chose (IT or EN). For an unknown notification type or one with an unexpected format, the original text is shown.

<a id="comments-notifications-types"></a>

### When a notification arrives

| Type | Who receives it | When | Where it leads |
| --- | --- | --- | --- |
| Mention | The mentioned user (not the author) | A task comment cites them with @ | Task |
| Leave/permits approved or rejected | Whoever made the request (not whoever decided) | An approver decides the request | «Leave requests» |
| Issue assigned | The assignee user | A client issue is assigned to them | Project's «Client issues» tab |
| Planned hours exceeded | Task owner and project's project manager (not the author) | A time log takes the logged hours beyond the planned ones | Task |
| Assignment conflict | Task owner, project manager and users linked to the resource (not the author) | A slot is saved with a `RESOURCE_OVERLOAD` warning (sum of hours beyond capacity; a mere overlap does not notify) | Task |
| Application updated | All active users | The application starts with a version newer than the last announced one, that is after an update (no notification on first installation) | «What's new» |
| Bug report | All active administrators (also the author, if an administrator) | A user sends a report with «Send report» ([Reporting a bug](#getting-started-report-bug)) | «Bug reports» |

Notifications are personal: everyone sees only their own.

<a id="comments-notifications-vs-alerts"></a>

### Notifications and the Alerts view

Notifications are **events** that reach you at the moment they happen. The «Alerts» view is instead an **always up-to-date snapshot** of the situation (imminent deadlines, hours beyond plan, slot and travel conflicts): see [Alerts](#advanced-views-alerts).

<a id="advanced-views"></a>

## Advanced views

The «Views» group of the menu collects the analysis and monitoring screens. Each one requires read access to the sections whose data it uses ([Screens index](#screens-index)); the optional parts (slots, resources, meetings, milestones, sites, absences) appear only if you also have the relevant permission. Where the specification lists only the name of a view, this guide describes the **interpretation adopted by the application**.

The views share the same project, task and slot data and **realign after every change**: if you delete a project or a task, it disappears at once from the Gantt, Kanban, dashboard and the other views (without reloading the page); creating, copying and changing projects, tasks, slots and time logs make the data reload on the next visit.

<a id="advanced-views-dashboard"></a>

### Dashboard

The Dashboard (shortcut <kbd>g</kbd> <kbd>d</kbd>) is the home page for all roles except «Resource». It shows indicators (KPIs) with doughnut and bar charts; every chart has a legend with the values and a text alternative for screen readers.

The available widgets:

- «Open and closed projects»;
- «Planned, logged, remaining hours» with the logged percentage;
- «Tasks by status»;
- «Tasks over planned hours»;
- «Resource load» (next 4 weeks, most heavily loaded resources; requires read access to resources and slots);
- «Upcoming deadlines» (open tasks with remaining hours and a deadline within 14 days, overdue ones included);
- «Alerts» (14-day window; requires read access to tasks and slots).

**Filtering and sorting.** With the dashboard filters choose a client and/or a project; «Sort lists» sorts the lists by «Due date», «Name», «Remaining hours» or «Excess».

**Customizing.** Press «Customize»: you can show or hide each widget and change its order with the arrows; «Reset to default» returns to the initial layout.

> **Where the choices are saved.** Visible widgets, order, filters and sorting are saved **only in the browser you are using**, for your user: they are not stored on the server and are not found on another computer or browser. Clearing the site data restores the defaults.

<a id="advanced-views-gantt"></a>

### Gantt

The «Gantt» view has two modes, chosen in «Gantt type», and a zoom by day, week or month.

- **«By project»:** choose the project; tasks are grouped by revision («No revision» for the others) and milestones appear as markers. Each task's bar goes from the start date to the deadline; if the task has no dates the bar covers the period of its slots (flagged in the legend as «Period derived from slots (task without dates)»); with a single date a marker appears; with no dates and no slots the task stays in the list marked «No dates» and with no bar. The bar shows the assigned share and the logged share (the same logic as the three bars) and the excess beyond plan; an indicator marks today.
- **«By resource»:** shows the resources' timeline with their slots, holidays, absences, permits and travel blocks, **read-only** («Read-only: use Planning to edit slots.»).

<a id="advanced-views-kanban"></a>

### Kanban board

The «Kanban board» (<kbd>g</kbd> <kbd>k</kbd>) shows tasks in columns by status: «Open», «In progress», «Completed», «Paused», «Cancelled».

1. Filter by «Projects», «Owner» or «Resource».
2. **Change the status** by dragging the card to another column, or, from the keyboard or by touch, with the status selector on the card.
3. The change is immediate; if the server rejects it (for example because the project is closed) the card goes back to where it was and a message appears.

The board is read-only for closed projects and for those without update permission on tasks. The «Completed» or «Cancelled» status closes the task ([Task statuses](#tasks-hours-statuses)).

<a id="advanced-views-resource-load"></a>

### Resource load

The «Resource load» view is a heat map of allocated hours against each resource's available hours, by day, week or month. Availability is the capacity of the resource's calendar, already net of holidays, absences and permits. The colour indicates the level: «Free», «Low (< 50%)», «Medium (< 85%)», «High (up to 100%)» and «Overloaded (> 100%)».

You can filter by «Resource type», «Department» and project, show «Overloaded only» and include the «Hidden resources». Clicking a cell opens Planning on the same period, where you can edit the slots.

<a id="advanced-views-alerts"></a>

### Alerts

The «Alerts» view (<kbd>g</kbd> <kbd>a</kbd>) groups by type what needs attention, in the coming days chosen in «Days ahead» (7, 14, 30 or 60; default 14):

- «Imminent deadlines»: open tasks with remaining hours and a near or already passed deadline;
- «Hours over plan»: tasks with a time log above the planned hours;
- «Slot conflicts and overloads»: the days when the sum of the hours allocated to a resource exceeds its capacity (declared overtime included); a mere overlap of slots within capacity does not appear;
- «Travel-block conflicts»: slots of tasks at the client on travel-block days.

Each alert has its text in the chosen language and links to the task, project or resource. Next to «Alerts», the menu shows the number of active alerts, updated when you enter the application, when the window comes back to the foreground and every 5 minutes. With the «Own only» scope you only see the alerts of your own tasks.

<a id="advanced-views-review"></a>

### Task review

«Task review» is a **control table of all tasks** (adopted interpretation): for each one it shows status, owner, deadline, planned, logged and remaining hours, completion, excess and the status against the deadline ([Status against the deadline](#tasks-hours-deadline)).

1. Filter with the search, «Projects», «Status», the owner, «Against the deadline» and «Only over planned».
2. Sort by clicking a column header (again to reverse).
3. Change a task's status directly from the row, if you have permission.

<a id="advanced-views-annotations"></a>

### Annotations

The «Annotations» view collects in a single place the «Annotation» field of the tasks of all projects (adopted interpretation).

1. With «Show» choose «With annotation», «To annotate» (open tasks with no annotation) or «All».
2. Filter by project or search by text.
3. Write or correct the annotation on the task («Add» for tasks that have none); it is plain text, and leaving it empty removes the annotation. You need update permission on tasks.

<a id="advanced-views-map"></a>

### Activity map

The «Activity map» shows on a map (Leaflet with OpenStreetMap tiles) the **client addresses and the sites that have coordinates**, with the tasks that use them: in each place's popup you find the tasks with their status and the link to the project.

- Filters: «Client», «Projects», «Only places with tasks», «Open tasks only».
- The summary says how many places are on the map and how many **have no coordinates**; the latter are listed separately, because they cannot be positioned. The application does not do geocoding.
- The tiles require an Internet connection: if they do not load the page flags it and markers and list remain usable.
- The coordinates of client addresses are entered in the client page ([Addresses](#registries-addresses)); those of sites cannot be entered from the interface ([Sites and coordinates](#registries-plants)).

<a id="advanced-views-calendar"></a>

### Controls calendar

The «Controls calendar» is a **monthly calendar** (adopted interpretation) that brings together the dates already present in the data: «Task due date», «Milestone», «Meeting» (recurring ones too, every week from the start day), «Absence» (approved only), «Travel block» and «Holiday».

1. Navigate with «Previous month» and «Next month».
2. Filter by project, resource and item type with the ticks.
3. Click a day to read its details; cells that are too full show "+N more".

It is not a calendar in which to enter events: entries are created in their respective screens (tasks, milestones, meetings, absences...).

<a id="reports-exports"></a>

## Reports and exports

<a id="reports-exports-reports"></a>

### The Report panel

Projects, tasks and resources have a **Report** panel to share their status:

- **Project:** «Report» tab in the project page.
- **Task:** «Report» section at the bottom of the task page.
- **Resource:** «Planning report» section at the bottom of the resource page.

The panel appears only to whoever has export permission on the corresponding section (`projects`, `tasks` or `resources`). First choose the **contents** with the ticks:

| Report | Selectable contents |
| --- | --- |
| Project | Hours (planned, logged, remaining), Tasks, Assignments, Comments, Attached documents |
| Task | Hours (planned, logged, remaining), Assignments, Comments, Attached documents |
| Resource | Hours (planned, logged, remaining), Assignments, Absences, Travel blocks |

Then choose the «Report language» (Italian or English: it starts from the interface language but is independent). For the resource you can limit the period with «From» and «To»: if you leave them empty the report covers 90 days starting from today. With no content selected, «Select at least one content.» appears and the buttons stay disabled.

There are three available actions: «Download PDF», «Prepare email» and, for projects only, «Download Markdown».

<a id="reports-exports-pdf"></a>

### PDF

«Download PDF» generates on the server an A4 document with the chosen contents and downloads it. Tables have fixed-width columns with long text wrapping, the header repeats on every page and the footer shows the title and the page numbering. To share it with the resource or with others, attach it by hand to a message.

<a id="reports-exports-email"></a>

### Email with the HTML in the clipboard

The application **does not send emails** by itself: it prepares everything for your mail program.

1. Choose the contents and the language and press «Prepare email».
2. The report in **HTML format is copied to the clipboard** (as formatted text, with a plain-text fallback version): «HTML report copied to the clipboard» appears.
3. Your mail program's compose window opens (through a `mailto:` link) with **recipients and subject already filled in**.
4. **Paste** (<kbd>Ctrl</kbd>+<kbd>V</kbd>) the content into the body of the message and send.

Things to know:

- A `mailto:` link can only carry recipients and subject, **not the body**: that is why the report has to be pasted from the clipboard. A box below the buttons reminds you of this.
- Copying to the clipboard only works on secure pages (HTTPS or localhost) and if the browser allows it. If it fails «Copying to the clipboard failed» appears and the box tells you to try again or to download the PDF.
- The PDF is **not attached automatically**: download it with «Download PDF» and attach it yourself.
- Pre-filled recipients: for the **project** the project managers, the task owners and the users linked to resources with slots in the project; for the **task** the project team plus the owner and the task's resources; for the **resource** the users linked to that resource **plus the «Email» set in the resource page** (without duplicates). The «Email» of the resources with slots is also added to project and task emails. Only active users with an email count. If there are none, «No recipients found: enter them by hand.» appears; for a resource the message is «No recipients: set the email on the resource page or link a user.».
- If the mail program does not open, the report is still in the clipboard (if the copy succeeded): open one by hand and paste.

<a id="reports-exports-markdown"></a>

### Project Markdown

«Download Markdown» (projects only) downloads an `.md` file with the same selected contents, useful for documentation or for text tools.

<a id="reports-exports-slots"></a>

### Slot export to CSV and Excel

In Planning, the «Export slots» menu downloads the allocation slots as **CSV** («Download CSV») or **Excel** («Download Excel (.xlsx)»). You need export permission on slots (normally project manager and department manager).

- The file respects the current filters: the chosen project, the resource (only if you have selected **one**: with several resources selected the export includes them all) and the visible period, if the «Visible period only» tick is on (it is at the start).
- The columns are: `slot_id`, `project_id`, `project`, `task_id`, `task`, `resource_id`, `resource`, `start_date`, `end_date`, `allocated_hours`, `load_pct`, `overtime_hours_per_day`, `allow_saturday`, `allow_sunday`, `allow_holidays`, `notes`.
- The CSV is UTF-8 with BOM, so it opens correctly in Excel; cells that would start like formulas are neutralised.
- After the download «Slot export downloaded» appears.

<a id="reports-exports-json"></a>

### JSON Import/Export

The complete copy of the data in JSON format is managed from the «Import/Export» page ([JSON Import/Export](#admin-data)).

<a id="admin-data"></a>

## JSON Import/Export

<a id="admin-data-page"></a>

### The Import/Export page

The «Administration» › «Import/Export» page (path `/admin/data`) lets you export and import a copy of the data in JSON format. It is visible to whoever has export or create permission on the `import_export` section: by default only the administrator.

<a id="admin-data-export"></a>

### Exporting

1. Press «Export JSON».
2. A file is downloaded with projects, revisions (with their status), task folders, milestones, tasks, slots, time logs, comments, project archives (interventions, issues, attachments, offers and lines, updates, meetings), resources with absences, permits and travel blocks, resource types, clients with addresses, sites, local holidays, templates and settings.
3. **Not included** are users, password hashes, tokens or secrets. References to users (project manager, task owner, authors) travel as email addresses.

The file has a versioned format (`pjplan-export`, version 1).

<a id="admin-data-import"></a>

### Importing

1. Press «Choose JSON file» and select the file. The application checks it and shows the contents («File contents:») with counts by type; if the file is not valid the reason appears (invalid JSON, unrecognised format or unsupported version).
2. Press «Import» and confirm the question «Confirm the import?».
3. At the end a summary appears («Import completed») with how many records were created by type.

> **Warning: the import always creates new records.** Importing the same file twice **duplicates the data** (except projects with a code: see below). The operation is **all-or-nothing**: in case of error nothing is imported («Import failed: no data was imported.»).

> **Project codes.** A project's «Code» is unique. If a project in the file has a code already used by an existing project, or two projects in the file have the same code (ignoring case and spaces), the whole import is rejected with a message listing the conflicting codes: change the codes in the file (or delete the projects already present) and try again. This is why importing the same file again fails while the projects with a code exist. Projects without a code are not subject to this limit.

Useful details:

- Identifiers are remapped: references between imported records stay consistent.
- Resource types with the same name are reused; settings already present are ignored («Settings already present (skipped)» in the summary).
- References to users are resolved with the users already present in the destination, through the email.
- The tasks' logged hours are **recalculated from the imported entries**.
- The file may have a maximum size, set by the server configuration (50 MB by default).
- Role permission rows and new users are not part of the import: recreate the users from the «Users» page.
- **Attachment files are not included.** The file only keeps the attachment metadata (title, file name, notes): files kept by the server, and their path on the server, stay out of the JSON, so after the import that attachment no longer has its file.

<a id="admin-data-usecases"></a>

### When to use it

- **Backup** or archive of working data.
- **Transfer** of a starting configuration (resources, clients, templates) to a new installation.
- Initial loading of **sites** (and their coordinates), which cannot be managed from the interface ([Sites and coordinates](#registries-plants)).

It is not a continuous synchronisation tool: for the same reason (new records on every import) it must not be used to update data that is already present.

<a id="admin-data-settings"></a>

### Application settings

The «Administration» › «Application settings» page (path `/admin/settings`) is visible to whoever has read permission on the `settings` section; changing values also requires update permission (by default only the administrator). It contains the **daily hours of tasks** and the **attachment** settings ([Notes and attached documents](#project-modules-attachments)); each group is stored with «Save». At the bottom there is the «Updates» section ([Updates](#admin-data-updates)).

| Setting | Meaning |
| --- | --- |
| «On site (company)», «Remote», «At client» («Daily hours of tasks» group) | Working hours per day for each execution place, between 0.5 and 24 (default 8, 8 and 10). They are used to calculate the duration in days of a task (planned hours ÷ hours per day) when recalculating the dates of linked tasks ([Task links and date recalculation](#tasks-hours-links)). They apply to later recalculations: dates already saved do not change by themselves. |
| «Paths typed by hand» | «Keep the file at the specified path (only the link is saved)» (default) or «Copy the file into the dedicated folder and update the path». It only concerns paths typed by hand: a file chosen with «Choose file…» is always uploaded to the dedicated folder. |
| «Dedicated folder for files» | Absolute path on the server where files are kept. Empty = default folder (`backend/storage/attachments`, or the one given by the server's `ATTACHMENTS_DIR` variable). It is created if missing and must be writable. When you change it, files already stored are **not moved**: they stay downloadable from their original location. |
| «Folders files may be copied from» | One absolute folder per line. In copy mode a typed path is copied **only** if the file (after resolving any symbolic links) is inside one of these folders. |

Why allowed folders: copying a path means the **server** reads that file; without a closed list, a user could have any server file copied and downloaded. With an empty list nothing is copied and the page warns with «Copying is enabled but the list is empty: no typed path will be copied.». These rules also apply: only regular files within the size limit are copied (`ATTACHMENTS_MAX_MB` variable, 25 MB by default); a disk root is not allowed, nor folders that contain the dedicated folder or are inside it.

The default country for holidays stays on the «Holidays» page ([Default country](#holidays-default-country)).

<a id="admin-data-updates"></a>

### Updates

At the bottom of the «Application settings» page there is the «Updates» section, visible to those who have read permission on the `settings` section. **Starting** an update also requires update permission (by default only the administrator); those who can only read see the information but not the «Update» button.

The section shows:

- «Installed version» (with the commit identifier, when known);
- «Update mode»: **«From the application: update agent running»**, **«From the application: update agent not reachable»** or **«Manual: updating from this page is not configured»** (chosen at installation time with the `UPDATER_MODE` variable, `agent` or `none`, the default);
- «Latest published version» with its date, the «Release notes» and the «Open the release on GitHub» link.

**Checking for news.** The application reads the latest **stable** release (drafts and pre-releases are ignored) from the configured GitHub repository (`GITHUB_REPO`; if the repository is private a read-only token is needed in `UPDATE_CHECK_TOKEN`). The result is kept in memory for one hour (five minutes if the check failed); «Check for updates» repeats the check immediately, but at most once per minute. If the server has no Internet access, or GitHub limits the requests, the reason is shown and the rest of the page keeps working.

**Updating from the application** (agent mode only):

1. Press «Update»: the «Update the application?» window appears, reminding you that the application will be **unavailable for a few tens of seconds**, that an **automatic backup** is taken first and that, **if anything fails, the previous version is restored**.
2. By confirming with «Update», the application does not run anything by itself: it writes a request that is picked up by an **update agent installed on the server**. You can update **only to the latest published version and only if it is newer** than the installed one (no going back to earlier versions, no arbitrary versions) and **one request at a time**.
3. The page shows the progress, refreshed every few seconds, with the current phase («Backup», «Download», «Image», «Restart», «Check») and the agent's message. During the restart the page may not get an answer for a moment: this is normal and is reported.
4. When the update ends the page **reloads by itself** on the new version and all users receive the application-updated notification ([What's new](#getting-started-whats-new)).
5. If the update fails, «The update failed.» appears, with the indication that the previous version has been restored (if the rollback took place) and the agent's «Last log lines». After an error you can try again with «Update».

If the agent is not reachable the «Update» button is disabled and the page explains why: check that the update service is running on the server. If an update is already in progress (even one started by another administrator) another one cannot be started.

**Manual mode.** Without an agent (for example on TrueNAS) there is no button: the page states that the update is available and invites you to update from the TrueNAS apps interface (or your platform's) by changing the image tag to the new version.

**Notice.** Those with read permission on `settings` see at the top of every page a notice with the text "Update available: vX.Y.Z" and the «Go to updates» button. The check happens at sign-in and then every 6 hours. «Dismiss» hides it **for that version** (the choice is remembered in this browser): it comes back when an even newer version is released.

The technical settings (`UPDATER_MODE`, `UPDATER_DIR`, `GITHUB_REPO`, `UPDATE_CHECK_TOKEN`) are server environment variables, not fields of this page.

<a id="admin-data-bug-reports"></a>

### Bug reports

The «Bug reports» page (`/admin/bug-reports`, in the «Administration» group) collects the reports sent by users ([Reporting a bug](#getting-started-report-bug)). It requires read permission on `bug_reports` (normally only the administrator); sending a report instead requires no permission.

- The **list** shows date, title, author, page and status («Open» or «Closed») and can be filtered by status; «Open» shows the detail with the description, the «Technical data included» and the screenshot, if any, which can be saved with «Download screenshot».
- «Close report» and «Reopen report» require update permission on `bug_reports`; «Delete report» requires delete permission and also removes the screenshot from the server.
- Every new report generates a notification for **all active administrators** (also for the author, if an administrator), which leads to this page.
- Screenshots are kept by the server in the `bug-reports` subfolder of the attachment files folder ([Application settings](#admin-data-settings)). Reports are **not** part of the JSON export and import.

<a id="admin-data-other-admin"></a>

### Other administration pages

The «Administration» group also includes «Users», «Permissions» and «Resource types» ([Roles and permissions](#roles-permissions)).

<a id="screens-index"></a>

## Screens index

This table lists all the application's screens, the path (address) used to reach them and the minimum **read** permissions required (section keys described in [Section keys](#roles-permissions-keys)). A menu item appears only if all the permissions listed are present.

<a id="screens-index-menu"></a>

### Menu screens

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

<a id="screens-index-detail"></a>

### Detail and service screens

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

<a id="troubleshooting"></a>

## Frequently asked questions and troubleshooting

<a id="troubleshooting-access"></a>

### Access and permissions

**I do not see a menu item or I get «Access denied».** Your role does not have read permission on one or more sections required by the screen ([Screens index](#screens-index)). Ask an administrator to enable the section in the permissions matrix. If you have just had it enabled, bring the browser window back to the foreground or reload the page.

**The account is locked.** After 5 consecutive failed attempts sign-in is suspended for a limited time (15 minutes by default), even with the right password. Wait the minutes shown in the message or ask an administrator to use «Reset password» ([Signing in and sessions](#getting-started-login)).

**I received «Your session has expired: please sign in again.».** The session is no longer valid (for example after a password change or a long inactivity): sign in again; data not saved in an open window has to be entered again.

**«My assignments» says the user is not linked to a resource.** An administrator must link a resource to your user in «Users» («Linked resource»).

**I created a resource type but cannot use it.** New types start with all actions turned off, even for the administrator: enable the type's row in the permissions matrix ([Resource types](#roles-permissions-resource-types)).

<a id="troubleshooting-planning"></a>

### Planning

**A task does not appear among the «Tasks to allocate».** The panel only shows tasks of **open** projects, neither completed nor cancelled and with hours still **unallocated**. Check the task's status and project, the «Projects» filter and that the allocated hours do not already cover all the planned ones. Without create permission on slots the panel does not appear.

**I cannot drag or edit a slot.** You need permissions on slots; moreover the slot cannot be edited if the project is closed or the task is «Completed» or «Cancelled». In that case clicking opens the task.

**The slot is rejected.** Read the message: it is one of the blocking codes in [Conflicts, warnings and errors](#slot-planning-conflicts) (no usable days, resource absent, travel block, hours beyond capacity).

**The slot is saved but marked with an exclamation mark.** It is a warning, not an error: on some days the sum of the resource's hours exceeds its capacity, or there are days excluded because of absences or hours beyond plan. Move or shorten one of the slots, reduce the «Load %» or declare overtime on the slot. Overlapping slots whose sum stays within capacity raise no warning at all.

**After shortening a slot the hours "disappeared".** They went back to **unallocated** on the task: you find them in the three bars and in the «Tasks to allocate» panel ([Interruptions](#interruptions)). Logged hours do not change.

**I want to work on Saturday/Sunday/holidays.** Turn on the corresponding exception on the slot; no changes to the resource are needed ([Exceptions](#slot-planning-exceptions)).

<a id="troubleshooting-hours"></a>

### Hours and time log

**I cannot log hours.** Check that the project is open, that the task is not «Completed» or «Cancelled» and that you have create permission on the time log. If your user has no linked resource you must choose the resource in the form («Select a resource…»).

**The time log exceeds the planned hours.** It is not an error: an open task can accumulate hours beyond plan. The excess is highlighted in red and the owner and the project manager receive a notification ([Beyond the planned hours](#time-logging-over-planned)).

**Remaining hours are 0 but completion is not 100%.** Remaining hours are 0 for a «Completed» or «Cancelled» task, even if it was closed early; completion depends only on the time log and the plan ([Hours](#tasks-hours-hours)).

<a id="troubleshooting-projects"></a>

### Projects and archives

**I cannot edit a project.** If the banner «Closed project: contents are read-only.» appears, reopen it with «Reopen project». If the project has revisions the button is not there: the status comes from the revisions and it is enough to reopen one with «Reopen revision» ([Open and closed revisions](#projects-revisions)).

**An attachment does not open.** If it is a «File kept on the server» use «Download»; if «The stored file is no longer available on the server.» appears, the file was removed from the server (or the attachment comes from a JSON import, which does not include files): upload it again with «Choose file…». If instead it is a plain link and the value is not an http(s) URL, it is shown as text (for example a network path) and has to be opened outside the application.

**I cannot upload a file.** If «The file exceeds the maximum allowed size.» appears, the file is over the server limit (25 MB by default, changeable by the administrator). If «The dedicated folder cannot be created or is not writable.» appears, ask the administrator to check the «Dedicated folder for files» in «Application settings».

**The path I typed was not copied.** Copying only happens with «Copy the file into the dedicated folder and update the path» on, for local paths inside the «Folders files may be copied from»; http(s) URLs and paths outside those folders stay links. If the file inside an allowed folder does not exist, «The file does not exist, is not a regular file or is not reachable from the allowed folders.» appears.

**I cannot find a project tab.** Each tab appears only with read permission on its section; «Report» also requires export permission on projects.

<a id="troubleshooting-views"></a>

### Map, holidays and views

**The map does not show tiles or markers.** OpenStreetMap tiles require the Internet. Markers appear only for addresses and sites with coordinates: those of client addresses are entered in the client page ([Addresses](#registries-addresses)), those of sites cannot be entered from the interface ([Sites and coordinates](#registries-plants)); places without coordinates are listed separately.

**Holidays of another country are not loaded.** Automatic calculation is only available for Italy (`IT`): enter the holidays by hand as local ones ([Holidays](#holidays)).

**The dashboard is different on another computer.** The customization is saved in the browser ([Dashboard](#advanced-views-dashboard)).

<a id="troubleshooting-reports"></a>

### Reports, email and exports

**The mail window opens but the body is empty.** This is normal: a `mailto:` link cannot contain the body. Paste with <kbd>Ctrl</kbd>+<kbd>V</kbd> the report copied to the clipboard ([Email with the HTML in the clipboard](#reports-exports-email)).

**«Copying to the clipboard failed» appears.** The browser denied access to the clipboard or the page is not secure (HTTPS or localhost is required). Try again, allow clipboard access or download the PDF.

**The report has no recipients.** No active user with an email is linked to the project, task or resource and the resources involved have no «Email»: enter the recipients by hand or fill in the «Email» in the resource page.

**After an import I have duplicate data.** The import always creates new records: repeating the same file duplicates the data ([Importing](#admin-data-import)). Delete the duplicates by hand. Projects with a code that is already in use are not imported instead: the whole import fails and lists the conflicting codes.

<a id="troubleshooting-notifications"></a>

### Notifications

**I do not receive notifications in real time.** You need read permission on notifications and an active WebSocket connection; if it drops, the application retries by itself and on return reloads the list. If a proxy or corporate network blocks WebSockets, reload the page to refresh the list ([The notification bell](#comments-notifications-bell)).

**A mention notified nobody.** Check that the part before the at sign identifies a single active user: if it is ambiguous, use the full email ([Mentions](#comments-notifications-mentions)).

<a id="troubleshooting-language"></a>

### Language

**The PDF is in a different language from the interface.** The report language is chosen in the «Report» panel, independently of the interface language.

<a id="glossary"></a>

## Glossary

<a id="glossary-terms"></a>

### Terms

- **Allocation / allocation slot**: a resource's commitment to a task for a range of dates, with hours, percentage load and exceptions. A task can have several slots.
- **Annotation**: short plain-text note associated with a task, collected in the «Annotations» view.
- **Absence**: period (vacation, sick leave, permit, other) in which the resource does not work. It counts only if approved and always wins over exceptions.
- **Travel block**: period in which the resource is not available for travel; it prevents slots on tasks at the client.
- **Capacity**: hours a resource can dedicate to a task in a day or in a slot: `(hours per day − permits) × load %`, plus any declared overtime.
- **Load %**: share of the resource's day dedicated to the slot.
- **Completion**: progress as a percentage, `min(100, logged ÷ planned × 100)`.
- **Time log**: record of the hours actually worked on a task.
- **Hour-budget container**: the principle whereby the task is the only container of the work's hours; no copies or child tasks are created to split it.
- **Excess**: logged hours beyond the planned ones, highlighted in red.
- **Exception (slot)**: Saturday, Sunday or holidays made usable for a single slot, without changing the resource's working days.
- **Holiday**: national or local day that excludes the day from capacity, unless an exception applies.
- **Working days**: the days of the week on which the resource normally works (by default Monday–Friday).
- **Interruption**: suspension of work on a task, handled by shortening, truncating or moving slots. The hours not covered return to unallocated.
- **Mention (@)**: citing a user in a comment with `@` and the local part of their email.
- **Milestone**: significant project date, with status «Completed».
- **Allocated hours**: sum of the hours of the task's slots.
- **Logged hours** (`logged_hours`): sum of the hours recorded in the time log.
- **Unallocated hours**: planned hours not yet covered by slots, `max(0, planned − allocated)`.
- **Planned hours** (`planned_hours`): the task's hour budget.
- **Remaining hours** (`remaining_hours`): `max(0, planned − logged)`; 0 for completed or cancelled tasks.
- **Hourly permit**: absence of a few hours in a day; it reduces that day's capacity.
- **Closed project**: read-only project.
- **Project manager**: role that manages projects, tasks and slots; also the manager of a project.
- **Task owner**: user who supervises a task's progress and changes and receives some notifications.
- **Revision**: grouping of a project's tasks, open or closed; the project status derives from the revisions.
- **Folder**: hierarchical grouping of tasks inside a revision; it has no hours of its own and shows the total of the tasks it contains.
- **Resource**: person (or equipment) to whom work is assigned; different from the user, to whom it can be linked.
- **Site**: work location (company or client), used for local holidays and on the map; it is not chosen in the task form.
- **Overload**: day on which the sum of the allocated hours exceeds the resource's capacity (declared overtime included); a mere overlap of slots is not one.
- **Overtime**: extra hours per usable day declared on a slot, beyond the resource's normal capacity.
- **Template**: reusable structure of tasks and milestones for creating new projects.
- **Resource type**: category of a resource; it has a dedicated permission key `resource_type:<id>`.
- **User**: person who accesses the application, with a role; can be linked to a resource.
