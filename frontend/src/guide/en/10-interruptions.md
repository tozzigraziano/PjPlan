# Work interruptions

## The principle {#principle}

In Project Planner there is **no table of interruptions or pauses**, nor an "interrupt task" command. An interruption is handled in the most natural way: **by reducing, truncating or moving the dates of the allocation slots**.

- The hours the slot no longer covers return **automatically** to the task's «Unallocated hours», ready to be reassigned later, on other dates or to other resources.
- The **logged hours do not change**: the work already done stays recorded.
- The task stays **one single task**: no copies or child tasks are needed.

## How the recalculation works {#recalculation}

When you change a slot's dates (or the resource, the «Load %» or the exceptions) **without typing new hours**, the application keeps the ratio between hours and capacity constant: in practice, the hours for each usable day stay the same.

| Operation on the slot | Effect on hours |
| --- | --- |
| I shorten the end date (5 days, 40 h → 3 days) | The slot goes to 24 h: **16 h return to unallocated** |
| I lengthen the slot (3 → 5 days) | Hours rise in proportion (the `TASK_OVER_ALLOCATED` warning may appear if they exceed the planned hours) |
| I move the slot onto days with holidays or absences | Hours drop in proportion to the capacity lost |
| I delete the slot | **All** its hours return to unallocated |
| I type the «Allocated hours» myself | The hours specified apply (within the slot's capacity) |

If the new position has no usable days or exceeds the limits, the change is rejected with an error and the slot stays as it was ([Conflicts, warnings and errors](#slot-planning-conflicts)).

## Example: interrupting and resuming a task {#flow}

Anna works on task A (40 h) with a slot from Monday to Friday (5 days × 8 h). On Wednesday morning an urgent job B arrives that occupies Anna from Wednesday to Friday.

1. Open «Planning» and find task A's slot in Anna's lane.
2. **Truncate the slot**: drag the right-edge handle from Friday to Tuesday (or click the slot, in «Edit slot» bring the «End date» to Tuesday and leave the hours unchanged, then «Save»).
3. The slot now covers Monday–Tuesday with 16 h. The remaining 24 h have returned to **unallocated**: in task A's three bars the blue bar gets shorter and the amber stretch appears, and the task reappears in the «Tasks to allocate» panel with "24 h to allocate".
4. **Assign the urgent job**: drag task B onto Anna's lane from Wednesday to Friday and press «Assign».
5. **Resume A later**: drag task A from the panel onto Anna's lane in the following week. The «New slot» window proposes the 24 h still to be allocated and a suitable end date; press «Assign». Now task A has two non-contiguous slots and all its hours are assigned again.
6. **Check:** A's logged hours are still what was recorded, and the remaining hours and completion have not changed.

## Other ways to interrupt {#alternatives}

- **Move the whole slot:** drag it onto other days or another resource; the duration in days stays the same.
- **Split into two periods:** shorten the existing slot and create a second slot for the rest of the work, specifying the hours of each ([Non-contiguous periods](#slot-planning-non-contiguous)).
- **Hand the work over to another resource:** shorten the first one's slot and create a new slot on the second for the freed hours.
- **Postpone everything:** delete the slot (with «Delete»): all the hours return to unallocated.

## What does not change and what to keep in mind {#notes}

- **Logged hours, remaining hours and completion** never change when you edit slots: they depend only on the time log.
- Unallocated hours are `planned hours − allocated hours` and **do not subtract the hours already logged**. For this reason, when you interrupt, **cut from the end** of the slot: the days already worked stay covered and do not end up among the hours to allocate. If you cut from the start, the hours already worked still return among the unallocated ones.
- The task's «Paused» status is not a planning interruption: it does not free the resource's days ([Task statuses](#tasks-hours-statuses)).
- A task with unallocated hours close to the deadline appears «At risk» ([Status against the deadline](#tasks-hours-deadline)) and, if the deadline is imminent and hours remain to be worked, also in the «Alerts» view.
