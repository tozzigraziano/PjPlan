# Resources and availability

## The resource list {#list}

Resources are the people (or equipment) to whom work is assigned. The «Registry» › «Resources» page lists them with type, department, hours per day and working days.

- The search field filters by name; «Show hidden» includes hidden resources.
- With the update permission you can reorder resources with the up/down arrows (the order also applies in planning) and hide or show a resource with the eye icon. A hidden resource does not appear in planning, unless you turn on «Hidden resources».
- Deleting a resource also deletes its slots, absences and permits; it is not possible if it has logged hours.
- Clicking a resource opens its page with availability, requests and reports.

## Creating a resource {#create}

1. Press «New resource».
2. Fill in «First name» and «Last name» and choose the «Resource type». If the list is empty, or a type is marked «not permitted», ask the administrator ([Resource types](#roles-permissions-resource-types)).
3. Optional: «Role / skill» and «Department» (descriptive labels, also used for filtering), colour and icon. The resource's «Email» is optional: if you enter it, it becomes the recipient of «Prepare email» from the resource page (it is added to the users linked to the resource, without duplicates; see [Email with the HTML on the clipboard](#reports-exports-email)) and it is shown in the page.
4. Set the «Hours per day» (from 0.5 to 24) and the «Working days» with the day selector: by default Monday to Friday.
5. With «Hide from planning» the resource does not appear in the planning views.

Working days describe the resource's normal week. Exceptions (Saturday, Sunday, holidays) are **not** recorded here: they are turned on on individual slots ([Exceptions](#slot-planning-exceptions)).

## Absences {#absences}

In the resource page, «Absences» section, use «Add absence»: period, «Type» (Vacation, Sick leave, Permit, Other), notes and the «Approved» tick.

- Only **approved** absences are taken into account: they exclude those days from planning. Unapproved ones remain visible with the «Not approved» badge and have no effect.
- An approved absence always excludes the day, even if the slot has the exception for weekends or holidays.
- If a slot covers absence days, it is saved but with the warning "Days excluded because of approved absences"; if all the working days of the slot are absences, the slot is rejected ([Conflicts, warnings and errors](#slot-planning-conflicts)).

## Hourly permits {#permits}

The «Hourly permits» section records absences of a few hours on a single day: date, «From», «To» and «Approved». An approved permit reduces that day's capacity by the permit's hours. The capacity of a day for a slot is `(hours per day − permit hours) × load %`.

## Travel blocks {#travel-blocks}

Travel blocks indicate the dates on which the resource is **not available for travel or business trips**. They are added with «Add travel block» (start date, end date, notes).

- They only apply to tasks with the place «At client»: a slot of a task at the client that includes blocked days is rejected (error `TRAVEL_BLOCKED`, explained in [Conflicts, warnings and errors](#slot-planning-conflicts)). Tasks «On site (company)» and «Remote» are not affected.
- Blocks appear in orange in planning and, if an already existing slot crosses them, in the «Alerts» view.

## Leave requests: the request flow {#leave-requests}

The workflow lets a resource ask for an absence and lets whoever has the authority approve it.

1. **Request.** Open «Registry» › «Leave requests» (or the resource page) and press «New request». Choose the «Type» and the «Duration»: «Days» (start and end date) or «Time range» (a single day, from time to time), add notes and press «Submit request». The request starts as «Pending». If your scope is «Own only» the request is always for your own resource.
2. **Decision.** Whoever has the approve permission (normally the administrator and department manager) filters by «Pending», then chooses «Approve» or «Reject» and can write the «Approver notes».
3. **Effect.** On approval, the application creates the corresponding absence or hourly permit, already approved, which from that moment affects planning. On rejection nothing is created.
4. **Notification.** The requester receives a notification with the outcome, unless they made the decision themselves. Approvers do not receive a notification for new requests: check the «Pending» list periodically.
5. An already approved request can no longer be deleted or reviewed again («The request has already been handled.»).

## My assignments {#my-assignments}

Users with a linked resource have the «My assignments» page: it lists, by task, their own slots with the task's three bars. The «Period» filter switches between «Current and upcoming» and «All»; the «Log hours» button lets you record the time log right away ([Time logging](#time-logging)). If the user has no linked resource a notice appears: ask an administrator to link one.

## Resource report {#report}

In the resource page, the «Report» panel exports the assignment planning as a PDF or prepares an email, to share it with the resource or with others ([Reports and exports](#reports-exports)).
