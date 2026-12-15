# Tasks and the hours model

## The task as a container of the hour budget {#container}

Every task starts with a planned hour budget («Planned hours») and accumulates the hours actually worked («Logged hours»). The task is an **hour container**: even if the work will be carried out over several periods, by several people or with interruptions, the task stays **one single task**.

**Do not create copies or child tasks just to split the work.** To distribute the work over time you use *allocation slots* ([Slot planning](#slot-planning)); to handle an interruption you shorten or move the slots ([Interruptions](#interruptions)).

The «Copy task» button exists for a different purpose: it creates a new **independent** task with the same definition data (name with a "copy" suffix, description, planned hours, dates, place, exceptions, notes), open, with zero logged hours and without slots or comments. Use it for similar jobs, not to split a task.

## Task fields {#fields}

The task form («New task» or «Edit task») collects:

- **Name** (required), «Revision», «Status» and «Task owner» (who supervises progress and changes; recipient of some notifications).
- **«Planned hours»**: the hour budget (fractions of an hour too, in steps of 0.25).
- **Optional dates:** «Start date» and «Due date». A task may have neither, for flexible planning.
- **«Time slot»:** start and end of the expected daily time range (informational, for detailed planning).
- **«Place of work»:** «On site (company)», «At client» or «Remote». With «At client» you choose the «Client address» from those of the project's client. The form no longer asks for a site: a task that already has one keeps it and the map shows it on that site.
- **«Working-day exceptions»:** «Working Saturday», «Working Sunday» and «Working holidays» are the default values with which the task's **new slots** are proposed: they do not change the resource's working days. «Flexible date» is an informational indication.
- **«Linked milestone»:** a link recorded for reference; it does not affect dates.
- **«Start linked to tasks»** and **«End linked to tasks»:** you can choose **more than one task** in each list (a checkbox per task, with search by name; the chosen tasks appear as labels above the list). Only tasks of the same project are allowed, never the task itself, and without cycles (A after B and B after A). See [Task links and date recalculation](#tasks-hours-links).
- **«Annotation»:** a short plain-text note, collected in the «Annotations» view ([Annotations](#advanced-views-annotations)). Description and notes support Markdown.

## Task links and date recalculation {#links}

Links keep the dates of the tasks of the same project aligned. The specification does not define their exact meaning, so the application adopts this interpretation:

- **«Start linked to tasks» = predecessors.** The task starts on the **first working day after the latest due date** among the chosen tasks. Chosen tasks without a due date are ignored.
- **«End linked to tasks» = successors.** The task's due date is the **last working day before the earliest start date** among the chosen tasks. Chosen tasks without a start date are ignored.
- **The other date is calculated from the hours.** If the task has its start linked and the due date is missing (or falls before the start), the due date is calculated from the start; if it has its end linked and the start is missing (or falls after the due date), the start is calculated backwards from the due date. The duration is **planned hours ÷ daily hours** of the execution place («On site (company)», «Remote», «At client»; 8, 8 and 10 hours by default, changeable in «Application settings», see [Application settings](#admin-data-settings)), rounded up, with a minimum of 1 day. This way the dates propagate along the whole chain of linked tasks. A date that is already entered and consistent is not touched.
- **Working days.** Monday to Friday are counted; Saturday and Sunday only if the task has «Working Saturday» / «Working Sunday»; holidays (national and local) are excluded unless «Working holidays» is set.
- **Planned hours never change**: only dates move. If the constraints are incompatible (the start imposed by the predecessors falls after the end imposed by the successors) the task is left unchanged and the recalculation reports it.
- A task that has no predecessors (or successors) with the needed date keeps the dates entered by hand.

**When it is recalculated.** When a task with links, changed dates or changed planned hours is saved, and cascading to the tasks that depend on it (also through chains of links), in the same operation. «Completed» and «Cancelled» tasks are never moved (they still act as a reference for the others) and a closed project is not touched.

**«Recalculate dates».** In the tasks panel of the project overview, the «Recalculate dates» button (shown when at least one task has links, with the update permission on tasks and the project open) recalculates the whole project and shows how many tasks were updated; if two constraints are incompatible it lists the tasks left unchanged.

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
