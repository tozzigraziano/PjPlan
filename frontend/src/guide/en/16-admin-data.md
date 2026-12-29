# JSON Import/Export

## The Import/Export page {#page}

The «Administration» › «Import/Export» page (path `/admin/data`) lets you export and import a copy of the data in JSON format. It is visible to whoever has export or create permission on the `import_export` section: by default only the administrator.

## Exporting {#export}

1. Press «Export JSON».
2. A file is downloaded with projects, revisions (with their status), task folders, milestones, tasks, slots, time logs, comments, project archives (interventions, issues, attachments, offers and lines, updates, meetings), resources with absences, permits and travel blocks, resource types, clients with addresses, sites, local holidays, templates and settings.
3. **Not included** are users, password hashes, tokens or secrets. References to users (project manager, task owner, authors) travel as email addresses.

The file has a versioned format (`pjplan-export`, version 1).

## Importing {#import}

1. Press «Choose JSON file» and select the file. The application checks it and shows the contents («File contents:») with counts by type; if the file is not valid the reason appears (invalid JSON, unrecognised format or unsupported version).
2. Press «Import» and confirm the question «Confirm the import?».
3. At the end a summary appears («Import completed») with how many records were created by type.

> **Warning: the import always creates new records.** Importing the same file twice **duplicates the data** (except projects with a code: see below). The operation is **all-or-nothing**: in case of error nothing is imported («Import failed: no data was imported.»).

> **Project codes.** A project's «Code» is unique. If a project in the file has a code already used by an existing project, or two projects in the file have the same code (ignoring case and spaces), the whole import is rejected with a message listing the conflicting codes: change the codes in the file (or delete the projects already present) and try again. This is why importing the same file again fails while the projects with a code exist. Projects without a code are not subject to this limit.

Useful details:

- Identifiers are remapped: references between imported records stay consistent.
- Resource types with the same name are reused; settings already present are ignored («Settings already present (skipped)» in the summary).
- References to users are resolved with the users already present in the destination, through the email.
- The tasks' logged hours are **recalculated from the imported entries**.
- The file may have a maximum size, set by the server configuration (50 MB by default).
- Role permission rows and new users are not part of the import: recreate the users from the «Users» page.
- **Attachment files are not included.** The file only keeps the attachment metadata (title, file name, notes): files kept by the server, and their path on the server, stay out of the JSON, so after the import that attachment no longer has its file.

## When to use it {#usecases}

- **Backup** or archive of working data.
- **Transfer** of a starting configuration (resources, clients, templates) to a new installation.
- Initial loading of **sites** (and their coordinates), which cannot be managed from the interface ([Sites and coordinates](#registries-plants)).

It is not a continuous synchronisation tool: for the same reason (new records on every import) it must not be used to update data that is already present.

## Application settings {#settings}

The «Administration» › «Application settings» page (path `/admin/settings`) is visible to whoever has read permission on the `settings` section; changing values also requires update permission (by default only the administrator). It contains the **daily hours of tasks** and the **attachment** settings ([Notes and attached documents](#project-modules-attachments)); each group is stored with «Save». At the bottom there is the «Updates» section ([Updates](#admin-data-updates)).

| Setting | Meaning |
| --- | --- |
| «On site (company)», «Remote», «At client» («Daily hours of tasks» group) | Working hours per day for each execution place, between 0.5 and 24 (default 8, 8 and 10). They are used to calculate the duration in days of a task (planned hours ÷ hours per day) when recalculating the dates of linked tasks ([Task links and date recalculation](#tasks-hours-links)). They apply to later recalculations: dates already saved do not change by themselves. |
| «Paths typed by hand» | «Keep the file at the specified path (only the link is saved)» (default) or «Copy the file into the dedicated folder and update the path». It only concerns paths typed by hand: a file chosen with «Choose file…» is always uploaded to the dedicated folder. |
| «Dedicated folder for files» | Absolute path on the server where files are kept. Empty = default folder (`backend/storage/attachments`, or the one given by the server's `ATTACHMENTS_DIR` variable). It is created if missing and must be writable. When you change it, files already stored are **not moved**: they stay downloadable from their original location. |
| «Folders files may be copied from» | One absolute folder per line. In copy mode a typed path is copied **only** if the file (after resolving any symbolic links) is inside one of these folders. |

Why allowed folders: copying a path means the **server** reads that file; without a closed list, a user could have any server file copied and downloaded. With an empty list nothing is copied and the page warns with «Copying is enabled but the list is empty: no typed path will be copied.». These rules also apply: only regular files within the size limit are copied (`ATTACHMENTS_MAX_MB` variable, 25 MB by default); a disk root is not allowed, nor folders that contain the dedicated folder or are inside it.

The default country for holidays stays on the «Holidays» page ([Default country](#holidays-default-country)).

## Updates {#updates}

At the bottom of the «Application settings» page there is the «Updates» section, visible to those who have read permission on the `settings` section. **Starting** an update also requires update permission (by default only the administrator); those who can only read see the information but not the «Update» button.

The section shows:

- «Installed version» (with the commit identifier, when known);
- «Update mode»: **«From the application: update agent running»**, **«From the application: update agent not reachable»** or **«Manual: updating from this page is not configured»** (chosen at installation time with the `UPDATER_MODE` variable, `agent` or `none`, the default);
- «Latest published version» with its date, the «Release notes» and the «Open the release on GitHub» link.

**Checking for news.** The application reads the latest **stable** release (drafts and pre-releases are ignored) from the configured GitHub repository (`GITHUB_REPO`; if the repository is private a read-only token is needed in `UPDATE_CHECK_TOKEN`). The result is kept in memory for one hour (five minutes if the check failed); «Check for updates» repeats the check immediately, but at most once per minute. If the server has no Internet access, or GitHub limits the requests, the reason is shown and the rest of the page keeps working.

**Updating from the application** (agent mode only):

1. Press «Update»: the «Update the application?» window appears, reminding you that the application will be **unavailable for a few tens of seconds**, that an **automatic backup** is taken first and that, **if anything fails, the previous version is restored**.
2. By confirming with «Update», the application does not run anything by itself: it writes a request that is picked up by an **update agent installed on the server**. You can update **only to the latest published version and only if it is newer** than the installed one (no going back to earlier versions, no arbitrary versions) and **one request at a time**.
3. The page shows the progress, refreshed every few seconds, with the current phase («Backup», «Download», «Image», «Restart», «Check») and the agent's message. During the restart the page may not get an answer for a moment: this is normal and is reported.
4. When the update ends the page **reloads by itself** on the new version and all users receive the application-updated notification ([What's new](#getting-started-whats-new)).
5. If the update fails, «The update failed.» appears, with the indication that the previous version has been restored (if the rollback took place) and the agent's «Last log lines». After an error you can try again with «Update».

If the agent is not reachable the «Update» button is disabled and the page explains why: check that the update service is running on the server. If an update is already in progress (even one started by another administrator) another one cannot be started.

**Manual mode.** Without an agent (for example on TrueNAS) there is no button: the page states that the update is available and invites you to update from the TrueNAS apps interface (or your platform's) by changing the image tag to the new version.

**Notice.** Those with read permission on `settings` see at the top of every page a notice with the text "Update available: vX.Y.Z" and the «Go to updates» button. The check happens at sign-in and then every 6 hours. «Dismiss» hides it **for that version** (the choice is remembered in this browser): it comes back when an even newer version is released.

The technical settings (`UPDATER_MODE`, `UPDATER_DIR`, `GITHUB_REPO`, `UPDATE_CHECK_TOKEN`) are server environment variables, not fields of this page.

## Bug reports {#bug-reports}

The «Bug reports» page (`/admin/bug-reports`, in the «Administration» group) collects the reports sent by users ([Reporting a bug](#getting-started-report-bug)). It requires read permission on `bug_reports` (normally only the administrator); sending a report instead requires no permission.

- The **list** shows date, title, author, page and status («Open» or «Closed») and can be filtered by status; «Open» shows the detail with the description, the «Technical data included» and the screenshot, if any, which can be saved with «Download screenshot».
- «Close report» and «Reopen report» require update permission on `bug_reports`; «Delete report» requires delete permission and also removes the screenshot from the server.
- Every new report generates a notification for **all active administrators** (also for the author, if an administrator), which leads to this page.
- Screenshots are kept by the server in the `bug-reports` subfolder of the attachment files folder ([Application settings](#admin-data-settings)). Reports are **not** part of the JSON export and import.

## Other administration pages {#other-admin}

The «Administration» group also includes «Users», «Permissions» and «Resource types» ([Roles and permissions](#roles-permissions)).
