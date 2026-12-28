# Tasks and the hours model

## The task as a container of the hour budget {#container}

Every task starts with a planned hour budget («Planned hours») and accumulates the hours actually worked («Logged hours»). The task is an **hour container**: even if the work will be carried out over several periods, by several people or with interruptions, the task stays **one single task**.

**Do not create copies or child tasks just to split the work.** To distribute the work over time you use *allocation slots* ([Slot planning](#slot-planning)); to handle an interruption you shorten or move the slots ([Interruptions](#interruptions)).

The «Copy task» button does **not duplicate right away**: it puts the task **in memory**. Then, in a project overview, «Paste task» (next to the task creation buttons) creates the copy where you are, even in **another project** ([Copying and pasting a task](#tasks-hours-copy-paste)). The copy is a new **independent** task with the same definition data (name, description, planned hours, dates, place, exceptions, notes), open, with zero logged hours and without slots or comments. Use it for similar jobs, not to split a task.

## Task fields {#fields}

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

## Task folders {#folders}

For projects with many tasks you can organise them in **hierarchical folders** (parent folders and subfolders), for example "Assembly" › "Group" › "Carpentry" with the work tasks at the bottom. Folders are **organisational groupings**, not tasks: they have no hours of their own and are not meant to split work, so the formulas of the hours model do not change.

- **Where they live.** Folders belong to a revision (or to «No revision») and appear in the task list of the project overview, before the tasks of the root. The arrow to the left of the name collapses or expands them.
- **Creating.** «New folder» (above the tasks, or next to a revision title) creates a folder in the root; «Subfolder» on a folder row creates one inside it; the «Task» button on the folder row creates a task already placed there. In the task form the «Folder» field lets you move it (it lists the folders of the chosen revision; when you change the revision the task goes back to the root of the new revision).
- **Editing.** «Edit folder» changes name, «Revision» and «Parent folder» (the revision root is called «— Revision root —»); the up/down arrows reorder sibling folders. A subfolder always follows the revision of its parent; changing the revision of a folder also moves its subfolders and tasks. A folder cannot be moved into itself or into one of its subfolders and there are at most 10 levels.
- **Deleting.** «Delete folder» **does not delete the tasks**: the subfolders and tasks it contains move up to the parent level.
- **The folder hour budget.** A folder row shows the task count and the three bars with the **total of the contained tasks, subfolders included**: planned, allocated (sum of the slots) and logged hours, with any excess highlighted. It is a computed sum: each task sits in a single folder, so hours are never counted twice and the project «Planned hours» stay the sum of the tasks.
- **In the task detail** the full path ("Assembly / Group / Carpentry") appears under «Folder» and in the breadcrumb at the top.
- **Permissions and closed projects.** Folders use the task permissions (read, create, update, delete) and, like tasks, cannot be changed in closed projects. Folders are included in the project copy and in the JSON export/import.

## Reordering and moving tasks and folders {#reorder}

In the project overview you can **reorder tasks and assign them to a revision or a folder** directly from the list, by dragging them. You need the edit permission on tasks and the project must be open; otherwise the list is read-only and the handles do not appear.

- **Dragging a task.** Grab the row (the handle to the left of the name shows it can be dragged) and drop it: on **another task**, to put it **before** (upper half of the row) or **after** (lower half) that task, even in another folder or revision; on **a folder**, to put it at the end of the folder; on the **heading of a revision** (or of «No revision»), to put it at the end of that revision's root. A dashed frame or a coloured line shows where it will end up.
- **Dragging a folder.** Drop it on another folder to make it **its subfolder** (with all its contents) or on a revision heading to bring it to the root of that revision, with subfolders and tasks. A folder cannot be moved into itself or into one of its subfolders, nor beyond 10 levels: in those cases the drop is not accepted. To change the order of sibling folders use the up/down arrows.
- **Assignment rules.** Tasks, folders and subfolders always belong to the same revision: bringing a task into a folder gives it the folder's revision, bringing it to another revision takes it out of the folder and puts it in the root of the new revision. Planned hours, slots and time logs never change: only the position moves.
- **Keyboard (and touch) alternative.** The up/down arrows next to a task change the order among the tasks of the same level; «Move to…» (on the row of a task or a folder) opens a dialog where you pick the destination «Revision» and «Folder» (or «Parent folder»): the item goes to the end of the chosen destination. Browser drag and drop does not work on touch screens: use these buttons there.
- **Manual order.** The order in which tasks appear (in the list, in folders and in the other views) is the one **set by hand** with arrows and dragging; the application does not reorder tasks by due date on its own.
- After each move the folder totals and the project hours are updated. If the project has been closed in the meantime «The project is closed: reopen it before making changes.» appears and the list is reloaded.
## Copying and pasting a task {#copy-paste}

«Copy task» (on the task row and in the task detail) **puts the task in memory** without duplicating it; the name of the copied task appears next to the creation buttons of the task panel, with an X to clear the memory. The memory lasts as long as the browser tab (it survives a reload and is cleared when the user changes).

**«Paste task»** appears, while a task is in memory, next to «New task», on the row of every revision and on that of every folder: the copy is created **at that point** (the revision and folder you are in), even in a **different project** from the source. In the same project the name gets the "(copy)" suffix; in another project the name stays unchanged.

- The copy is a new independent task: «Open» status, **logged hours at zero**, no slots, comments or attachments; it keeps planned hours, dates, time slot, place, owner and exceptions.
- **In the same project** the milestone, the address and the links between tasks are kept too (as before). **In another project** the milestone and the links are not carried over (they belong to the source project); the client address and plant are kept only if the two projects have the same client, while company sites always stay.
- The destination project must be **open** (otherwise: «The project is closed: reopen it before making changes.») and you need the create permission on tasks; you can however copy **from** a closed project.
- If the copied task has been deleted in the meantime «The copied task no longer exists: copy the task again.» appears and the memory is cleared.

## Task links and date recalculation {#links}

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

## Task statuses {#statuses}

The statuses are «Open», «In progress», «Completed», «Paused» and «Cancelled».

- **«Completed» and «Cancelled» close the task:** remaining hours become 0, hours and assignments can no longer be changed (a banner with the reason appears), the task leaves the «Tasks to allocate» and is not evaluated against the deadline. To edit it again change the status (for example with the Kanban board or the task form).
- **«Paused» is only a status:** it does not touch slots or hours. To really free a resource's days you must shorten or move the slots ([Interruptions](#interruptions)).
- An «Open» task can keep accumulating hours even beyond the planned amount.

## Hours: planned, allocated, logged, remaining {#hours}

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

## The three visual bars {#bars}

Every task card or row (project overview, «Tasks to allocate» panel, task detail, «My assignments») shows three overlaid bars at a glance:

1. **Total duration** (grey): the planned hours, the 100% reference.
2. **Assigned duration** (blue): the share already covered by slots. The **amber** stretch is the remainder still **unallocated**. If slots exceed the plan, the "allocated beyond plan" share also appears.
3. **Completed duration** (green): the logged hours. If they exceed the planned ones, the extra part is **red** and a label shows the excess (for example "excess +6 h").

The length of the bars is scaled to the highest value among planned, allocated and logged: when a share exceeds the plan, a small marker shows where the planned hours end and the excess remains visible beyond that point. In expanded cards the values in hours and percentage are written next to each bar; in compact ones there is a summary line and a screen reader reads the bar labels.

How to read them: if the blue bar is short compared to the grey one, the task has hours to allocate; if the green one is short compared to the blue one, the assigned work has not yet been done or logged.

## Status against the deadline {#deadline}

Next to the task name a label appears that says whether the task is on track for the expected deadline. The rule is deliberately simple and is evaluated in this order:

1. Task «Completed» or «Cancelled»: «Closed» (no evaluation).
2. No deadline: «No deadline».
3. No remaining hours: «On track».
4. Today is past the deadline and hours remain: «Late».
5. The last allocated slot ends after the deadline: «At risk».
6. There are unallocated hours and 14 days or fewer remain until the deadline: «At risk».
7. In all other cases: «On track».

In the task detail, below the bars, you also find the time window: start date (or first slot), deadline and end planned by the slots.

## Operations on a task {#operations}

- **Create:** from the project overview, «New task» (or «Task» inside a revision). You need the create permission on tasks.
- **Edit:** «Edit» on the task card. When you change planned hours or status, remaining hours and completion are recalculated immediately.
- **Reorder:** the up/down arrows in the project overview.
- **Delete:** also deletes the task's slots and time logs (with confirmation).
- If the project is closed all changes are blocked ([Closing and reopening a project](#projects-closing)).
