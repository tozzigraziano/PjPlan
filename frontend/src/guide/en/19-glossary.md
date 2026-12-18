# Glossary

## Terms {#terms}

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
