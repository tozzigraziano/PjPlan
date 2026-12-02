# Time logging

## What it is {#what}

The time log records the hours **actually worked** on a task. Each entry has a resource, a date, the hours, an optional slot and notes. The task's «Logged hours» are the sum of its entries and from them derive the remaining hours, completion and any excess ([Hours](#tasks-hours-hours)).

## Logging hours {#log}

**From the task:**

1. Open the task (from «Projects», from Planning or from the Kanban board).
2. In the «Time logs» section fill in the form: «Resource» (by default the resource linked to your user), «Date» (by default today), «Hours» (from 0.25 to 24, in steps of 0.25), «Slot (optional)» and «Notes».
3. Press «Log hours». The three bars, the logged and remaining hours and the completion update immediately.

**From «My assignments»:** for each assigned task press «Log hours» and fill in the same form.

Notes:

- The «Slot (optional)» links the entry to a slot of the same resource and the same task: it is only used as a reference.
- If your user has no linked resource you must choose one in the form («Select a resource…»); with the «Own only» scope you can only log for your own resource.
- The form is not available if the project is closed or the task is «Completed» or «Cancelled».

## Beyond the planned hours {#over-planned}

Hours are **never blocked** by the hour budget: a task you have not marked as completed stays open and can keep accumulating hours even after reaching or exceeding the planned ones.

- When an entry takes the time log beyond the plan, a warning with the excess appears.
- The task shows the excess in red in the third bar and in the data («Excess»).
- The task owner and the project manager receive a "planned hours exceeded" notification (not whoever logged the hours).
- Tasks beyond plan are listed in the Dashboard, in «Alerts» and in «Task review» ([Advanced views](#advanced-views)).
- Completion never exceeds 100%; the excess is read in the hours.

## Correcting a mistake {#correct}

The task's table of entries shows date, resource, hours, slot and notes. To correct a wrong entry **delete it** (trash icon, with confirmation) and enter it again: the totals are recalculated immediately. Deletion is only allowed to whoever has the delete permission on the time log.

## Early closing {#early-close}

If a task finishes before using all its hours, set it to «Completed»: the remaining hours become 0 even if the logged ones are fewer than the planned ones. The completion percentage, instead, keeps reflecting the logged hours against the hour budget. Setting it back to «Open» or «In progress», the remaining hours are again calculated on the time log.

## What the time log does not do {#notes}

- It does not change slots: hours worked and hours allocated are independent quantities ([Interruptions](#interruptions)).
- The project's «Interventions» are a separate descriptive archive: they do not feed the tasks' time log ([Project archives and sub-modules](#project-modules-interventions)).
