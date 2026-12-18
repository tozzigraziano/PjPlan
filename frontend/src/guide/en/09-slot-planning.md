# Slot planning

## Concepts: slot, capacity, load {#concepts}

An **allocation slot** commits a resource to a task for a range of dates. It has a resource, a start and end date, the «Allocated hours», a «Load %», the exceptions for Saturday/Sunday/holidays and notes. A task can have **several slots**, even on different resources and in distant periods.

- The **usable days** of a slot are the resource's working days in the range, excluding holidays (unless an exception applies) and approved absences.
- The **capacity** of a day is `(resource's hours per day − approved permit hours) × load %`, plus any **overtime** declared on the slot ([Overtime](#slot-planning-overtime)). The slot's capacity is the sum of its usable days.
- The slot's hours are **distributed over the usable days** in proportion to each day's capacity. If you do not specify the hours, the slot uses all of its capacity.
- The «Load %» (from 1 to 100) says how much of the resource's day you dedicate to the task: with 50% and 8 h per day each usable day is worth 4 h.
- The task's allocated hours are always the sum of the slots; creating, shortening, moving or deleting a slot immediately updates allocated and unallocated hours ([Tasks and the hours model](#tasks-hours-hours)).

## Overtime {#overtime}

If meeting the schedule requires working **beyond the resource's normal capacity** (usually 8 hours per day), declare the overtime on the slot with the «Overtime per day (h)» field of the slot window (from 0 to 24, in steps of 0.25; 0 = no overtime).

- Overtime is **for every usable day** of the slot and is **added to the day's normal capacity**: with 8 h per day and «Overtime per day (h)» = 2 every usable day is worth 10 h, so a 5-day slot accepts up to 50 «Allocated hours» instead of 40.
- It only applies to usable days: it does not make an absence, a holiday or a day without normal capacity usable. It is not scaled by the «Load %».
- Normal capacity plus overtime cannot exceed **24 hours per day** (otherwise the `INVALID_OVERTIME` error).
- The preview shows "normal capacity … h + overtime … h = … h". In the planner the slot carries a label with the overtime hours per day (for example "+2h") and the lane summary shows the declared overtime hours; the task detail and the slot export (column `overtime_hours_per_day`) report it too.
- If you remove or reduce the overtime without specifying the hours, the slot's hours are rescaled to the new capacity and the hours no longer covered return to unallocated on the task.
- When overloads are computed, the overtime declared by the slots active on a day **is added to the resource's capacity for that day** ([Conflicts, warnings and blocking errors](#slot-planning-conflicts)): the 10 hours of the example are not an overload. In the «Resource load» view and on the dashboard the available hours include the declared overtime.

## The Planning page {#planner-page}

Open «Work» › «Planning» (shortcut <kbd>g</kbd> <kbd>l</kbd>). The page has:

- **Toolbar:** «Day» view (14 days from the current week), «Week» (12 weeks) or «Month» (6 months); arrows to move the window (by 1 week, 4 weeks or 3 months), «Today», «Go to date»; the «Projects» filter (see below); the «Resources» list to choose which to show; «Conflicts only»; «Hidden resources»; «Export slots» ([Slot export](#reports-exports-slots)).
- **«Tasks to allocate» panel:** the tasks of open projects that still have unallocated hours (excluding completed and cancelled), with search field, bars and deadline. You need the create permission on slots to see it. The **search** accepts **several keywords**: a task appears only if it contains all of them, in any order and even as part of a word, ignoring case and accents ("citta" finds "Città"). It searches the task data (name, description, annotation, notes, status, place of execution and, if you can read users, the owner), the project **name**, **code** and «Client code», and the **client name** (if you can read clients). Hovering the field shows a reminder; each card shows the project code and name and the client.
- **Resource lanes:** one per resource, with a column per day. On the left the summary "allocated hours / available hours" of the visible period. The days of «Holiday», «Non-working», «Absence», hourly permit and «Travel block» are coloured; days with load above availability are highlighted as «Overload».
- **Legend** of the colours above the grid.

Slots are bars coloured by project, with the task name and hours. Filters and time window are stored in the page address. Without edit permissions the page is read-only.

**The «Projects» filter helps you pick the right project.** Each entry shows the project **internal code** and name, the **client** (if you can read clients), the «Client code» (if any) and the **number of tasks not yet assigned**, for example "P-2027-01 · Linea 3 — Rossi · Client code: CLI-9 · 3 to assign". "Not assigned" follows the same rule as the «Tasks to allocate» panel: a task that is not completed or cancelled, in an open project, with planned hours not yet covered by slots (even if only partly assigned); closed projects show «Closed» instead of the count. The count uses the data already loaded by the page and updates as slots are created or deleted.

**The «Projects» filter does not hide the other projects.** When you choose a project, the **assignments of the same resources on tasks of other projects stay visible** with a **neutral** colouring (grey, dashed border) and a dedicated legend entry, so you can see where the resources are already busy and where to place the new slots. Slots of other projects are **view-only** under this filter: they cannot be dragged, resized or selected for deletion, and a click opens the task they belong to. The panel of tasks to allocate and the overload warnings keep considering all the slots of the resource. Choosing «All» brings back the normal colours.

## Assigning with drag-and-drop {#drag-drop}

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

## Non-contiguous and alternating periods {#non-contiguous}

A slot always covers a continuous range of dates. To work in discontinuous or alternating periods (single days, weeks, months, repeated windows) you create **several slots of the same task**, even on the same resource.

**Example:** a 40 h task is carried out Monday–Wednesday of weeks 1 and 3.

1. Drag the task onto the resource's lane, Monday of week 1; set the end to Wednesday and the «Allocated hours» to 20 → «Assign».
2. The task is still in the panel (20 h remain unallocated): drag it again onto Monday of week 3, end Wednesday, «Allocated hours» 20 → «Assign».
3. The two bars are separate and the task's three bars show 40 h allocated.

Always specify the hours of the individual slots when you create more than one, otherwise the first slot would use all of its capacity and might exceed the planned hours (warning `TASK_OVER_ALLOCATED`). You can also split the same task among different resources by creating one slot for each.

## Exceptions: Saturday, Sunday, holidays {#exceptions}

The resource's working days (normally Monday–Friday) are never modified for a single job. To work on a day that is normally non-working you use the **slot exceptions**:

- «Saturday», «Sunday»: make those days usable for this slot.
- «Holidays»: makes usable the holidays that fall on a working day.

They are turned on in the slot window, «Exceptions» section. On the task («Working-day exceptions») you can set the default values with which new slots are proposed.

Useful rules:

- A holiday that falls on a Saturday or Sunday requires **both** exceptions (for example «Sunday» and «Holidays» for Easter Sunday).
- An approved absence always excludes the day, even with the exceptions.
- The preview immediately shows how many usable days and how many hours of capacity you get.

**Example:** for an intervention that includes a Saturday and a Sunday with a resource who works Monday to Friday, open the slot and tick «Saturday» and «Sunday»: the two days enter the calculation and the resource's page stays unchanged.

## Conflicts, warnings and blocking errors {#conflicts}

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

## Multiple selection and deletion {#multi-select}

With <kbd>Ctrl</kbd>, <kbd>Cmd</kbd> or <kbd>Shift</kbd> held down, clicking a slot adds it to or removes it from the selection (from the keyboard: <kbd>Space</kbd> on the active slot). A bar shows the number of selected slots with «Delete selected» (after confirmation) and «Clear selection». The hours of deleted slots return to unallocated on their respective tasks. Deletion requires the delete permission on slots.

## Keyboard {#keyboard}

Planning can be used without a mouse:

- On a task card, the «Assign…» button opens the «New slot» window where you choose resource and dates with the form fields, without dragging.
- With the <kbd>Tab</kbd> key you reach every slot: <kbd>Enter</kbd> opens «Edit slot», <kbd>Space</kbd> selects it.
- Moving or resizing a slot from the keyboard is equivalent to changing the dates in the edit form.
- <kbd>Esc</kbd> closes the window. The Kanban board has a status selector as an alternative to dragging.

## From the task detail {#from-task}

You can also create and edit slots from the task page: «Allocation slots» section, «New slot» button (same window with preview) and, for each row, edit and delete. A table lists resource, period, hours, load, overtime and exceptions of each slot.
