# JSON Import/Export

## The Import/Export page {#page}

The «Administration» › «Import/Export» page (path `/admin/data`) lets you export and import a copy of the data in JSON format. It is visible to whoever has export or create permission on the `import_export` section: by default only the administrator.

## Exporting {#export}

1. Press «Export JSON».
2. A file is downloaded with projects, revisions, milestones, tasks, slots, time logs, comments, project archives (interventions, issues, attachments, offers and lines, updates, meetings), resources with absences, permits and travel blocks, resource types, clients with addresses, sites, local holidays, templates and settings.
3. **Not included** are users, password hashes, tokens or secrets. References to users (project manager, task owner, authors) travel as email addresses.

The file has a versioned format (`pjplan-export`, version 1).

## Importing {#import}

1. Press «Choose JSON file» and select the file. The application checks it and shows the contents («File contents:») with counts by type; if the file is not valid the reason appears (invalid JSON, unrecognised format or unsupported version).
2. Press «Import» and confirm the question «Confirm the import?».
3. At the end a summary appears («Import completed») with how many records were created by type.

> **Warning: the import always creates new records.** Importing the same file twice **duplicates the data**. The operation is **all-or-nothing**: in case of error nothing is imported («Import failed: no data was imported.»).

Useful details:

- Identifiers are remapped: references between imported records stay consistent.
- Resource types with the same name are reused; settings already present are ignored («Settings already present (skipped)» in the summary).
- References to users are resolved with the users already present in the destination, through the email.
- The tasks' logged hours are **recalculated from the imported entries**.
- The file may have a maximum size, set by the server configuration (50 MB by default).
- Role permission rows and new users are not part of the import: recreate the users from the «Users» page.

## When to use it {#usecases}

- **Backup** or archive of working data.
- **Transfer** of a starting configuration (resources, clients, templates) to a new installation.
- Initial loading of **sites and coordinates** that cannot be managed from the interface ([Sites and coordinates](#registries-plants)).

It is not a continuous synchronisation tool: for the same reason (new records on every import) it must not be used to update data that is already present.

## Other administration pages {#other-admin}

The «Administration» group also includes «Users», «Permissions» and «Resource types» ([Roles and permissions](#roles-permissions)). The default country for holidays is set on the «Holidays» page ([Default country](#holidays-default-country)).
