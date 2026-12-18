# Projects

## The hierarchy: Client → Project → Revision → Task {#hierarchy}

Work is organised on four levels:

- **Client**: the party you work for ([Clients](#registries-clients)).
- **Project**: an engagement, with its own manager, dates and archives.
- **Revision**: a grouping of tasks within the project (for example "Rev. A", "Rev. B"). It is optional and can be open or closed ([Open and closed revisions](#projects-revisions)).
- **Task**: the unit of work with its hour budget ([Tasks and the hours model](#tasks-hours)). Inside a revision tasks can be organised in nested **folders** ([Task folders](#tasks-hours-folders)).

You navigate from the «Projects» list (on the left the client navigator, a status filter and the search field) or from the client page; the breadcrumb at the top lets you go up a level. By default the list shows «Open» projects; the status filter also lets you see «Closed» ones or «All».

## Creating a project {#create}

1. In «Projects» press «New project» (or do it from a client page).
2. In «Start from» choose «Empty project» or a template ([Templates](#projects-templates)).
3. Fill in name, «Code» (**our** project code, unique), «Client code» (the identification code assigned by the client, if any, optional), «Client» (optional), «Project manager» (the project manager who supervises the project), description, «General information» (supports Markdown) and notes. The status also appears when editing (read-only if the project has revisions: [Open and closed revisions](#projects-revisions)).
4. Press «Create».

The project's «Planned hours» are not entered: they are always the **sum of the planned hours of its tasks**. Start and end dates are not entered either: see [Project dates](#projects-dates).

## Unique project code {#code}

The «Code» identifies the project in your organisation and **cannot be used by two projects**: the comparison ignores upper/lower case and spaces at the ends (bc-1 and  ABC-1  are the same code). If you try to save a code that is already in use the field shows «This code is already used by another project: choose a different one.» and the project is not saved. The check also applies to creating from a template, to copying a project and to the import. An empty code is allowed and can repeat.

The «Client code» is a separate free field: it is not subject to the check and can repeat. It appears in the project list and page, in the list of projects on the client page (next to the project name), in the reports (PDF, email, Markdown) and in the project list search.

If the data already contained projects with the same code (entered before this check existed), the list shows the «Duplicate code» label next to the name: change the code of one of them. Until you change the code you can still edit the other data of the project.

## Project dates {#dates}

A project has no dates of its own: in the list («Start» and «End»), in the project page (the «Period») and in the reports the dates are **calculated** from tasks and milestones. The **start** is the earliest of the tasks' «Start date» and the milestone dates; the **end** is the latest of the tasks' «Due date» and the milestone dates. Tasks without a date are ignored; if there is no date at all you see "—". Changing the dates of a task or milestone changes the project period too.

## Copying a project {#copy}

To quickly create a "twin" project use «Copy project» (from the project page or from the copy icon in the list row; you need the create permission on projects).

1. In the copy window the «Name of the new project» is pre-filled with the name followed by "(copy)".
2. Enter the new «Code» (it is not copied: it must be free, or leave it empty) and, if needed, the «Client code».
3. Tick «Also copy the assignments (slots)» only if you also want to bring the slots along (resource, dates, hours and overtime); it is off by default. The tick only appears with the permission to create slots.
4. Press «Create copy»: the new project opens, **open**.

What is copied: client, manager, description, general information and notes; revisions (which restart **open** in the copy) and task folders; milestones (same dates and status); tasks with planned hours, description, notes, dates, time slot, place, owner, settings, position in the folders and **links between tasks** (remapped onto the copied tasks). Tasks restart in the «Open» status with **logged hours at zero**. Time logs, comments, attachments, interventions, issues, offers, meetings and updates are **not** copied. The operation is all-or-nothing.

## Sorting the project list {#sorting}

In the «Projects» list choose the order with «Sort by»: «Project code» (default, in natural order: P-2 before P-10, with projects without a code at the end), «Name», «Client», «Project manager» or «Manual order» (the saved creation order). The button next to it reverses the direction (ascending A→Z / descending Z→A). The choice is saved **only in the browser**, for your user. The project selectors in the views (planning, Gantt, Kanban, etc.) list the projects by code and then by name.

## Templates {#templates}

Templates let you reuse a work structure.

- **Creating a template:** open a project and press «Save as template», then give it a name. The project's tasks (with name, description, planned hours and settings such as place, time slot and exceptions, but without dates or resources) and milestones become a reusable template.
- **Using it:** when creating a project choose the template in «Start from». The project starts with the template's tasks; milestones take the «Milestones reference date» (the field appears if the template has milestones; if you leave it empty today's date is used) plus the number of days provided by the template.
- **Managing them:** «Registry» › «Templates» lists the templates with a summary of tasks and milestones and lets you edit or delete them. You need the permissions of the templates section.

## The project page {#overview}

The project page shows at the top client, project manager, «Planned hours», «Logged hours», «Remaining hours» and «Period» (calculated: [Project dates](#projects-dates)); if present, the «Client code» appears next to the name. Below, the tabs vary according to your permissions: «Overview», «Interventions», «Client issues», «Attachments», «Meeting minutes», «Offers», «Updates», «Comments» and «Report» ([Project archives and sub-modules](#project-modules)).

On the tab bar there are **badges with a counter**, to see at a glance what the project contains without opening every tab: on the «Overview» the **open tasks** (not completed or cancelled), on «Interventions», «Attachments», «Meeting minutes», «Offers», «Updates» and «Comments» the number of items, on «Client issues» only the **active** issues (not closed). A zero counter is shown in grey; hovering the badge tells what it counts. The badges are refreshed after every change and appear only for the sections you have read permission on (with the «Own only» scope the meetings counted are those your resource attends); the «Report» has no counter.

In the «Overview»:

- **Tasks:** listed by revision (and «No revision») with owner, due date, completion, remaining hours and the three bars. From here you can create («New task»), edit, copy and delete a task and change its order with the up/down arrows or by **dragging it** onto another task, a folder or a revision ([Reordering and moving tasks and folders](#tasks-hours-reorder)). «Copy task» puts the task in memory and «Paste task» duplicates it where you are ([Copying and pasting a task](#tasks-hours-copy-paste)). Tasks can sit inside **folders** («New folder»), which show the total hours of the tasks they contain ([Task folders](#tasks-hours-folders)).
- **Contributing resources:** the list of the resources that contributed to the project, i.e. with logged hours or with slots on its tasks. For each resource you see name, type and «Role», the «Logged hours» (sum of the time logs on the project's tasks), the «Allocated hours» (sum of the slots) and the tasks on which it has time logs or assignments, with a link to the task. A resource with only slots and no hours worked appears with 0 h logged. You need read permission on resources and on time logs or slots: without one of the two the related hours show "—"; with the «Own only» scope you only see your own resource.
- **Revisions:** «New revision» (code, title, notes and «Status»). Each revision is «Open» or «Closed» and is closed or reopened with its button ([Open and closed revisions](#projects-revisions)). When you delete a revision its tasks remain in the project as «No revision».
- **Milestones:** «New milestone» with name, date, notes and the «Completed» tick. A task can be linked to a milestone.
- «General information» is free Markdown text, useful for references and background notes.

## Open and closed revisions {#revisions}

The project status (open/closed) is set **on the revisions**, not in the project data:

- Each revision has a «Status»: «Open» (default) or «Closed». You change it from the revision form or with the «Close revision» and «Reopen revision» buttons in the «Revisions» list of the overview.
- **The project is open while at least one revision is open** and becomes **closed when all the revisions are closed**. When you close the last open revision the confirmation warns you that the project will become read-only.
- A project closed through its revisions is reopened by reopening **one** revision (the «Reopen revision» button stays available even when the project is closed); the closed-project banner reminds you. Closed projects accept neither new revisions nor other changes to them.
- If the project has revisions, «Close project» does not appear and the «Status» field in the project edit is read-only; trying to force it is rejected with the message «The project status follows its revisions: open or close them instead of the project.».
- A project **without revisions** keeps using «Close project» and «Reopen project» ([Closing and reopening a project](#projects-closing)).
- A closed revision does not lock its tasks by itself: read-only mode applies when the project (that is, all the revisions) is closed.
- In data created before this feature, a closed project with revisions had revisions without a status: at start-up they are all closed, so the project stays closed.

## Closing and reopening a project {#closing}

When the work is finished (or has to be frozen) press «Close project» and confirm. This button exists only for projects **without revisions**: if the project has revisions its status comes from them ([Open and closed revisions](#projects-revisions)).

- The project becomes **read-only**: the banner «Closed project: contents are read-only.» appears, the edit buttons disappear and every write attempt is rejected with the message «The project is closed: reopen it before making changes.».
- Its tasks no longer appear among the «Tasks to allocate» and its slots cannot be edited in planning.
- The page, reports and exports remain available for consultation.
- To edit it again use «Reopen project» (if it has revisions: «Reopen revision» on one of them).

Deleting a project (with confirmation) also removes revisions, tasks, slots and time logs: it is permanent.
