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

An attachment can be of two kinds:

- **File kept by the server.** Press «Choose file…» and select a file from your computer: it is **uploaded** and kept in a dedicated folder on the server (maximum size 25 MB by default, changeable by whoever runs the server). The list shows «File kept on the server» with a «Download» button: downloading requires being signed in and having read permission on attachments.
- **Link or path.** Type, in the «Link or path» field, an http(s) URL or a network or local path such as `\\server\cartella\file.pdf`. http(s) links are clickable; network or local paths are shown as text, to be copied and opened with your own system.

> **Why «Choose file…» uploads the file.** For security a browser never reveals the real path of a file picked from the computer: the only way to use it is to upload it to the server. A file chosen with the picker is therefore **always** kept in the dedicated folder, whatever the attachment setting is.

What happens to a **path typed by hand** depends on the setting chosen by the administrator in «Application settings» ([Application settings](#admin-data-settings)):

- «Keep the file at the specified path (only the link is saved)» (default): the path stays a plain reference and the file is not touched.
- «Copy the file into the dedicated folder and update the path»: if the path is local and inside one of the folders allowed by the administrator, the server **copies the file** into the dedicated folder and **updates the path** to that of the copy. http(s) URLs are never copied and a path outside the allowed folders stays a plain link. If the file named inside an allowed folder does not exist or exceeds the size limit, an error appears and nothing is saved.

The attachment dialog always tells you what will happen, for instance «The file will be uploaded and kept by the server in the dedicated folder.» or «Only the link or path will be saved: the file is not copied.».

1. «New attachment»: «Title», «File name», «Link or path» or «Choose file…», and notes. When a file is chosen the typed path is not used.
2. With «Level» you choose whether the attachment belongs to the project, to one of its tasks or to one of its offers.
3. The list also shows who entered it.
4. When editing, choosing another file or changing the path **replaces** the previously stored file (or **deletes** it, if the new value is a plain link); if you do not touch the path the file stays. Deleting the attachment, the task or the project also deletes the stored file.
5. Stored files are **not part** of the JSON Import/Export ([JSON Import/Export](#admin-data)): an imported attachment keeps its title, file name and notes, but without the file.

## Meeting minutes {#meetings}

«Meeting minutes» tab.

1. «New meeting»: title, date, start and end time, «Participants» (chosen among the resources), «Agenda», «Minutes / decisions» (Markdown) and notes.
2. The «Recurring» tick with the «Day of the week» indicates a meeting that repeats every week: in the «Controls calendar» it appears every week starting from the start date.
3. With the «Own only» scope you only see the meetings your own resource attends.

## Offers {#offers}

«Offers» tab: project quotes, divided into phases.

1. «New offer»: title, «Offer code», «Status» (In progress, Sent, Accepted, Rejected), «Execution start» and «Execution end» (the installation and support period at the customer site; the end cannot be before the start) and notes. Notes support Markdown (headings, lists, tables, bold…) and, when pasting from email, Excel or web pages, the formatting is converted ([Markdown fields and pasting from other applications](#getting-started-markdown-paste)).
2. In the offer add lines with «New line»: «Phase», «Estimated hours», «Unit cost» (cost per hour, no currency) and order. The line's cost is hours × unit cost.
3. The offer shows the total hours and cost, the code, the status and the execution period.
4. «Copy offer» duplicates the offer with its lines and execution period, useful for variants: the code and attachments are not copied and the status restarts as «In progress».
5. Each offer has its own «Notes and attached documents» section, which works like the project's ([Notes and attached documents](#project-modules-attachments)): files uploaded to the server or links/paths. An offer's attachments also appear in the project's «Attachments» tab, with the «Offer» level and the offer name, and are deleted together with it.

Offers do not create tasks or planned hours: they are an estimate archive.

## Project updates {#updates}

«Updates» tab: a chronological board of project news. «New update» requires a title and content (Markdown); the author is the user who publishes it.

## Project comments {#comments}

«Comments» tab: collects, **read-only**, the comments of all the project's tasks. To write or edit a comment open the task ([Comments and mentions](#comments-notifications-comments)).

## Project report {#report}

«Report» tab: PDF, email and Markdown of the project, with content selection ([Reports and exports](#reports-exports)).
