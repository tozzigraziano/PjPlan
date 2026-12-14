# Reports and exports

## The Report panel {#reports}

Projects, tasks and resources have a **Report** panel to share their status:

- **Project:** «Report» tab in the project page.
- **Task:** «Report» section at the bottom of the task page.
- **Resource:** «Planning report» section at the bottom of the resource page.

The panel appears only to whoever has export permission on the corresponding section (`projects`, `tasks` or `resources`). First choose the **contents** with the ticks:

| Report | Selectable contents |
| --- | --- |
| Project | Hours (planned, logged, remaining), Tasks, Assignments, Comments, Attached documents |
| Task | Hours (planned, logged, remaining), Assignments, Comments, Attached documents |
| Resource | Hours (planned, logged, remaining), Assignments, Absences, Travel blocks |

Then choose the «Report language» (Italian or English: it starts from the interface language but is independent). For the resource you can limit the period with «From» and «To»: if you leave them empty the report covers 90 days starting from today. With no content selected, «Select at least one content.» appears and the buttons stay disabled.

There are three available actions: «Download PDF», «Prepare email» and, for projects only, «Download Markdown».

## PDF {#pdf}

«Download PDF» generates on the server an A4 document with the chosen contents and downloads it. Tables have fixed-width columns with long text wrapping, the header repeats on every page and the footer shows the title and the page numbering. To share it with the resource or with others, attach it by hand to a message.

## Email with the HTML in the clipboard {#email}

The application **does not send emails** by itself: it prepares everything for your mail program.

1. Choose the contents and the language and press «Prepare email».
2. The report in **HTML format is copied to the clipboard** (as formatted text, with a plain-text fallback version): «HTML report copied to the clipboard» appears.
3. Your mail program's compose window opens (through a `mailto:` link) with **recipients and subject already filled in**.
4. **Paste** (<kbd>Ctrl</kbd>+<kbd>V</kbd>) the content into the body of the message and send.

Things to know:

- A `mailto:` link can only carry recipients and subject, **not the body**: that is why the report has to be pasted from the clipboard. A box below the buttons reminds you of this.
- Copying to the clipboard only works on secure pages (HTTPS or localhost) and if the browser allows it. If it fails «Copying to the clipboard failed» appears and the box tells you to try again or to download the PDF.
- The PDF is **not attached automatically**: download it with «Download PDF» and attach it yourself.
- Pre-filled recipients: for the **project** the project managers, the task owners and the users linked to resources with slots in the project; for the **task** the project team plus the owner and the task's resources; for the **resource** the users linked to that resource **plus the «Email» set in the resource page** (without duplicates). The «Email» of the resources with slots is also added to project and task emails. Only active users with an email count. If there are none, «No recipients found: enter them by hand.» appears; for a resource the message is «No recipients: set the email on the resource page or link a user.».
- If the mail program does not open, the report is still in the clipboard (if the copy succeeded): open one by hand and paste.

## Project Markdown {#markdown}

«Download Markdown» (projects only) downloads an `.md` file with the same selected contents, useful for documentation or for text tools.

## Slot export to CSV and Excel {#slots}

In Planning, the «Export slots» menu downloads the allocation slots as **CSV** («Download CSV») or **Excel** («Download Excel (.xlsx)»). You need export permission on slots (normally project manager and department manager).

- The file respects the current filters: the chosen project, the resource (only if you have selected **one**: with several resources selected the export includes them all) and the visible period, if the «Visible period only» tick is on (it is at the start).
- The columns are: `slot_id`, `project_id`, `project`, `task_id`, `task`, `resource_id`, `resource`, `start_date`, `end_date`, `allocated_hours`, `load_pct`, `overtime_hours_per_day`, `allow_saturday`, `allow_sunday`, `allow_holidays`, `notes`.
- The CSV is UTF-8 with BOM, so it opens correctly in Excel; cells that would start like formulas are neutralised.
- After the download «Slot export downloaded» appears.

## JSON Import/Export {#json}

The complete copy of the data in JSON format is managed from the «Import/Export» page ([JSON Import/Export](#admin-data)).
