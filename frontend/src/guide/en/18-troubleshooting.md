# Frequently asked questions and troubleshooting

## Access and permissions {#access}

**I do not see a menu item or I get «Access denied».** Your role does not have read permission on one or more sections required by the screen ([Screens index](#screens-index)). Ask an administrator to enable the section in the permissions matrix. If you have just had it enabled, bring the browser window back to the foreground or reload the page.

**The account is locked.** After 5 consecutive failed attempts sign-in is suspended for a limited time (15 minutes by default), even with the right password. Wait the minutes shown in the message or ask an administrator to use «Reset password» ([Signing in and sessions](#getting-started-login)).

**I received «Your session has expired: please sign in again.».** The session is no longer valid (for example after a password change or a long inactivity): sign in again; data not saved in an open window has to be entered again.

**«My assignments» says the user is not linked to a resource.** An administrator must link a resource to your user in «Users» («Linked resource»).

**I created a resource type but cannot use it.** New types start with all actions turned off, even for the administrator: enable the type's row in the permissions matrix ([Resource types](#roles-permissions-resource-types)).

## Planning {#planning}

**A task does not appear among the «Tasks to allocate».** The panel only shows tasks of **open** projects, neither completed nor cancelled and with hours still **unallocated**. Check the task's status and project, the «Projects» filter and that the allocated hours do not already cover all the planned ones. Without create permission on slots the panel does not appear.

**I cannot drag or edit a slot.** You need permissions on slots; moreover the slot cannot be edited if the project is closed or the task is «Completed» or «Cancelled». In that case clicking opens the task.

**The slot is rejected.** Read the message: it is one of the blocking codes in [Conflicts, warnings and errors](#slot-planning-conflicts) (no usable days, resource absent, travel block, hours beyond capacity).

**The slot is saved but marked with an exclamation mark.** It is a warning, not an error: on some days the sum of the resource's hours exceeds its capacity, or there are days excluded because of absences or hours beyond plan. Move or shorten one of the slots, reduce the «Load %» or declare overtime on the slot. Overlapping slots whose sum stays within capacity raise no warning at all.

**After shortening a slot the hours "disappeared".** They went back to **unallocated** on the task: you find them in the three bars and in the «Tasks to allocate» panel ([Interruptions](#interruptions)). Logged hours do not change.

**I want to work on Saturday/Sunday/holidays.** Turn on the corresponding exception on the slot; no changes to the resource are needed ([Exceptions](#slot-planning-exceptions)).

## Hours and time log {#hours}

**I cannot log hours.** Check that the project is open, that the task is not «Completed» or «Cancelled» and that you have create permission on the time log. If your user has no linked resource you must choose the resource in the form («Select a resource…»).

**The time log exceeds the planned hours.** It is not an error: an open task can accumulate hours beyond plan. The excess is highlighted in red and the owner and the project manager receive a notification ([Beyond the planned hours](#time-logging-over-planned)).

**Remaining hours are 0 but completion is not 100%.** Remaining hours are 0 for a «Completed» or «Cancelled» task, even if it was closed early; completion depends only on the time log and the plan ([Hours](#tasks-hours-hours)).

## Projects and archives {#projects}

**I cannot edit a project.** If the banner «Closed project: contents are read-only.» appears, reopen it with «Reopen project». If the project has revisions the button is not there: the status comes from the revisions and it is enough to reopen one with «Reopen revision» ([Open and closed revisions](#projects-revisions)).

**An attachment does not open.** If it is a «File kept on the server» use «Download»; if «The stored file is no longer available on the server.» appears, the file was removed from the server (or the attachment comes from a JSON import, which does not include files): upload it again with «Choose file…». If instead it is a plain link and the value is not an http(s) URL, it is shown as text (for example a network path) and has to be opened outside the application.

**I cannot upload a file.** If «The file exceeds the maximum allowed size.» appears, the file is over the server limit (25 MB by default, changeable by the administrator). If «The dedicated folder cannot be created or is not writable.» appears, ask the administrator to check the «Dedicated folder for files» in «Application settings».

**The path I typed was not copied.** Copying only happens with «Copy the file into the dedicated folder and update the path» on, for local paths inside the «Folders files may be copied from»; http(s) URLs and paths outside those folders stay links. If the file inside an allowed folder does not exist, «The file does not exist, is not a regular file or is not reachable from the allowed folders.» appears.

**I cannot find a project tab.** Each tab appears only with read permission on its section; «Report» also requires export permission on projects.

## Map, holidays and views {#views}

**The map does not show tiles or markers.** OpenStreetMap tiles require the Internet. Markers appear only for addresses and sites with coordinates: those of client addresses are entered in the client page ([Addresses](#registries-addresses)), those of sites cannot be entered from the interface ([Sites and coordinates](#registries-plants)); places without coordinates are listed separately.

**Holidays of another country are not loaded.** Automatic calculation is only available for Italy (`IT`): enter the holidays by hand as local ones ([Holidays](#holidays)).

**The dashboard is different on another computer.** The customization is saved in the browser ([Dashboard](#advanced-views-dashboard)).

## Reports, email and exports {#reports}

**The mail window opens but the body is empty.** This is normal: a `mailto:` link cannot contain the body. Paste with <kbd>Ctrl</kbd>+<kbd>V</kbd> the report copied to the clipboard ([Email with the HTML in the clipboard](#reports-exports-email)).

**«Copying to the clipboard failed» appears.** The browser denied access to the clipboard or the page is not secure (HTTPS or localhost is required). Try again, allow clipboard access or download the PDF.

**The report has no recipients.** No active user with an email is linked to the project, task or resource and the resources involved have no «Email»: enter the recipients by hand or fill in the «Email» in the resource page.

**After an import I have duplicate data.** The import always creates new records: repeating the same file duplicates the data ([Importing](#admin-data-import)). Delete the duplicates by hand. Projects with a code that is already in use are not imported instead: the whole import fails and lists the conflicting codes.

## Notifications {#notifications}

**I do not receive notifications in real time.** You need read permission on notifications and an active WebSocket connection; if it drops, the application retries by itself and on return reloads the list. If a proxy or corporate network blocks WebSockets, reload the page to refresh the list ([The notification bell](#comments-notifications-bell)).

**A mention notified nobody.** Check that the part before the at sign identifies a single active user: if it is ambiguous, use the full email ([Mentions](#comments-notifications-mentions)).

## Language {#language}

**The PDF is in a different language from the interface.** The report language is chosen in the «Report» panel, independently of the interface language.
