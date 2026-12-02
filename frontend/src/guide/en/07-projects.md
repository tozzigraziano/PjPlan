# Projects

## The hierarchy: Client → Project → Revision → Task {#hierarchy}

Work is organised on four levels:

- **Client**: the party you work for ([Clients](#registries-clients)).
- **Project**: an engagement, with its own manager, dates and archives.
- **Revision**: a grouping of tasks within the project (for example "Rev. A", "Rev. B"). It is optional.
- **Task**: the unit of work with its hour budget ([Tasks and the hours model](#tasks-hours)).

You navigate from the «Projects» list (on the left the client navigator, a status filter and the search field) or from the client page; the breadcrumb at the top lets you go up a level. By default the list shows «Open» projects; the status filter also lets you see «Closed» ones or «All».

## Creating a project {#create}

1. In «Projects» press «New project» (or do it from a client page).
2. In «Start from» choose «Empty project» or a template ([Templates](#projects-templates)).
3. Fill in name, «Code», «Client» (optional), «Project manager» (the project manager who supervises the project), status, start and end dates, description, «General information» (supports Markdown) and notes.
4. Press «Create».

The project's «Planned hours» are not entered: they are always the **sum of the planned hours of its tasks**.

## Templates {#templates}

Templates let you reuse a work structure.

- **Creating a template:** open a project and press «Save as template», then give it a name. The project's tasks (with name, description, planned hours and settings such as place, time slot and exceptions, but without dates or resources) and milestones become a reusable template.
- **Using it:** when creating a project choose the template in «Start from». The project starts with the template's tasks; milestones take the project's start date (or today's date, if none is set) plus the number of days provided by the template.
- **Managing them:** «Registry» › «Templates» lists the templates with a summary of tasks and milestones and lets you edit or delete them. You need the permissions of the templates section.

## The project page {#overview}

The project page shows at the top client, project manager, «Planned hours», «Logged hours», «Remaining hours» and period. Below, the tabs vary according to your permissions: «Overview», «Interventions», «Client issues», «Attachments», «Meeting minutes», «Offers», «Updates», «Comments» and «Report» ([Project archives and sub-modules](#project-modules)).

In the «Overview»:

- **Tasks:** listed by revision (and «No revision») with owner, due date, completion, remaining hours and the three bars. From here you can create («New task»), edit, copy and delete a task and change its order with the up/down arrows.
- **Revisions:** «New revision» (code, title, notes). When you delete a revision its tasks remain in the project as «No revision».
- **Milestones:** «New milestone» with name, date, notes and the «Completed» tick. A task can be linked to a milestone.
- «General information» is free Markdown text, useful for references and background notes.

## Closing and reopening a project {#closing}

When the work is finished (or has to be frozen) press «Close project» and confirm.

- The project becomes **read-only**: the banner «Closed project: contents are read-only.» appears, the edit buttons disappear and every write attempt is rejected with the message «The project is closed: reopen it before making changes.».
- Its tasks no longer appear among the «Tasks to allocate» and its slots cannot be edited in planning.
- The page, reports and exports remain available for consultation.
- To edit it again use «Reopen project».

Deleting a project (with confirmation) also removes revisions, tasks, slots and time logs: it is permanent.
