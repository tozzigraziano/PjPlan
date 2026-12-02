# Project archives and sub-modules

In each project's page the tabs below the summary give access to the project archives. Each tab appears only if your role has read permission on the corresponding section; the write buttons require create, update or delete permissions and disappear if the project is closed ([Closing and reopening a project](#projects-closing)).

## Interventions carried out {#interventions}

«Interventions» tab: the archive of interventions carried out on the project.

1. Press «New intervention».
2. Enter date, description, hours (optional), the «Resource» involved (optional) and notes.
3. The total at the bottom adds up the hours of the interventions ("Total intervention hours").

Interventions are a descriptive log: they do not change slots or the tasks' time log.

## Client issues {#issues}

«Client issues» tab: requests, problems or feedback, with resolution status and internal assignment.

1. «New issue»: title, «Source» (Client or Internal), «Severity» (Low, Medium, High, Critical), «Status» (Open, In progress, Closed), «Due date», «Assigned to» and description (Markdown).
2. The user you assign the issue to receives a notification.
3. The «Status» filter above the list narrows the issues shown.

**From issue to task.** To turn an issue into plannable work:

1. Open the issue and press «Create task from issue».
2. Confirm the name and «Planned hours»: the task is created in the project with the issue's description and deadline and stays **linked** to it («Linked task»).
3. Then plan it like any other task ([Slot planning](#slot-planning)).

If the task already exists use «Link existing task» (only tasks of the same project can be chosen); «Unlink task» removes the link without touching the task.

## Notes and attached documents {#attachments}

«Attachments» tab (and «Notes and attached documents» section in the task page for the task's attachments).

> **Attachments are links only.** The application **does not upload or store files**: it records a title, the file name and a **link or path** (an http(s) URL or a network or local path such as `\\server\cartella\file.pdf`). http(s) links are clickable; network or local paths are shown as text, to be copied and opened with your own system.

1. «New attachment»: «Title», «File name», «Link or path» and notes.
2. With «Level» you choose whether the attachment belongs to the project or to one of its tasks.
3. The list also shows who entered it.

## Meeting minutes {#meetings}

«Meeting minutes» tab.

1. «New meeting»: title, date, start and end time, «Participants» (chosen among the resources), «Agenda», «Minutes / decisions» (Markdown) and notes.
2. The «Recurring» tick with the «Day of the week» indicates a meeting that repeats every week: in the «Controls calendar» it appears every week starting from the start date.
3. With the «Own only» scope you only see the meetings your own resource attends.

## Offers {#offers}

«Offers» tab: project quotes, divided into phases.

1. «New offer» (title and notes).
2. In the offer add lines with «New line»: «Phase», «Estimated hours», «Unit cost» (cost per hour, no currency) and order. The line's cost is hours × unit cost.
3. The offer shows the total hours and cost.
4. «Copy offer» duplicates the offer with its lines, useful for variants.

Offers do not create tasks or planned hours: they are an estimate archive.

## Project updates {#updates}

«Updates» tab: a chronological board of project news. «New update» requires a title and content (Markdown); the author is the user who publishes it.

## Project comments {#comments}

«Comments» tab: collects, **read-only**, the comments of all the project's tasks. To write or edit a comment open the task ([Comments and mentions](#comments-notifications-comments)).

## Project report {#report}

«Report» tab: PDF, email and Markdown of the project, with content selection ([Reports and exports](#reports-exports)).
