# Introduction and first steps

## What it is for {#overview}

Project Planner is a shared web application for planning projects, tasks and resources. All authorised users work on the same data and see each other's updates. It works on computers, tablets and smartphones, with a light or dark theme and an interface in Italian or English.

The central idea is the **hour budget**: every task starts with its planned hours, resources are assigned to calendar periods (the *slots*) and the hours actually worked are recorded in the time log. Progress is read by comparing these three quantities ([Tasks and the hours model](#tasks-hours)).

## Signing in and sessions {#login}

1. Open the application's address: if you do not have a valid session you are taken to the sign-in page.
2. Enter your email and password and press «Sign in». After signing in you land on the Dashboard; users with the «Resource» role who have a linked resource land on «My assignments».
3. If the data is wrong, the message «Invalid email or password.» appears: the application does not reveal whether the email exists.

**Lock after failed attempts.** After 5 consecutive failed attempts the account is temporarily locked (15 minutes by default; the value is configured on the server). During the lock even the correct password is rejected and the message shows the minutes to wait. To unlock a user immediately, an administrator uses «Reset password» on the «Users» page: the account is unlocked and all its sessions are closed ([User management](#roles-permissions-users)).

**Session.** The session renews itself; if it is no longer valid you are taken back to the sign-in page with the message «Your session has expired: please sign in again.». Reloading the page does not sign you out. The «Sign out» button (icon at the top right) ends the session.

**Changing your password.** Click your email address at the top right and choose «Change password». The new password must be at least 8 characters long. After the change, your other open sessions are closed. On first start of the installation there is an initial administrator with a starting password: change it right away.

## Theme and language {#theme-language}

- **Language:** the IT / EN buttons in the header (also present on the sign-in page) change the language of the interface, of this guide and of the notification texts. The language of PDF/email reports is chosen separately in the «Report» panel.
- **Theme:** the sun/moon button switches between the light and dark theme.
- Both preferences are saved in the browser. On your first visit the theme follows the operating system setting and the language is English if the browser is in English, Italian otherwise.

## Interface layout {#layout}

- **Fixed header:** application name (takes you back to the home page) with the installed version next to it (for example `v1.2.0`, which opens the «What's new» page), language selector, theme, notification bell ([Notifications](#comments-notifications-bell)), user menu, «Sign out», the «Report a bug» button (bug icon, [Reporting a bug](#getting-started-report-bug)) and the link to the guide (book icon).
- **Side menu**, organised in groups: «Work» (Dashboard, My assignments, Planning, Projects), «Views» (Gantt, Kanban board, Resource load, Controls calendar, Alerts, Task review, Annotations, Activity map), «Registry» (Clients, Resources, Leave requests, Holidays, Templates) and «Administration» (Users, Permissions, Resource types, Import/Export, Bug reports). A group with no usable items does not appear.
- **Breadcrumb** above the title: shows where you are (for example Clients › client › project › task) and lets you go back up.
- **Tablets and smartphones:** the menu opens with the three-line button in the header and closes after each choice; tables and planning scroll horizontally.
- **Accessibility:** the first link reachable with the Tab key is «Skip to content»; statuses are indicated by text labels as well as by colour; task bars have a text alternative.

**The menu depends on permissions.** You only see the items for which your role has at least read permission on the sections involved. Permissions are re-read when the window comes back to the foreground. If you manually open an address you are not allowed to see, «Access denied» appears; if the role has no section at all, a notice appears asking you to contact an administrator. The server remains the authority anyway: hiding an item is not the only protection.

## What's new and the installed version {#whats-new}

The installed version appears in the header, next to the application name (on narrow screens, at the bottom of the side menu). Clicking it, or opening the address `/whats-new`, opens the «What's new» page: it is available to **every authenticated user**, with no particular permission, and shows the version in use («In use») and the notes of the latest versions, split into sections («Added», «Changed», «Fixed», «Removed»).

- When the application is updated to a newer version, **all active users** receive a notification that leads to this page ([When a notification arrives](#comments-notifications-types)). It arrives only once per version: restarting the application does not repeat it.
- The notes are written in Italian, even if you use the interface in English.
- Whoever administers the installation also finds the available updates: see [Updates](#admin-data-updates).

## Reporting a bug {#report-bug}

From **any page** you can report a problem to the administrators, without email or other external channels: the bug icon in the header («Report a bug», also reachable with the Tab key) is available to **every authenticated user**, with no particular permission.

1. Click the icon and fill in «Title» and «Description»: what you were doing, what happened and what you expected.
2. Expand «Technical data included» to see what travels with the report: the page address (path and parameters, without the fragment; parameters that look like secrets, such as tokens or passwords, are hidden), page title, language, theme, window size, browser, application version and, in Planning, the active filters (view, date, project, resources, conflicts only, hidden resources). They are **read-only** and never include passwords, tokens, cookies or the content of fields.
3. Optionally attach a screenshot: choose a file with «Choose image…» or paste it (<kbd>Ctrl</kbd> + <kbd>V</kbd>) into the form. Only PNG, JPEG and WebP are accepted. **There is no automatic capture**: the image is attached only if you choose it, you see its preview and can remove it with «Remove screenshot» before sending. Make sure it does not show confidential data. The size limit is set by the administrator (environment variable `BUG_REPORT_SCREENSHOT_MAX_MB`, 5 MB by default).
4. Press «Send report»: the confirmation «Report sent to the administrators. Thank you!» appears.

The administrators receive a notification ([When a notification arrives](#comments-notifications-types)) and manage the reports in the «Bug reports» page ([Bug reports](#admin-data-bug-reports)).

## Keyboard shortcuts {#shortcuts}

Press <kbd>g</kbd> and, within about a second, a second letter to go to a section. Press <kbd>?</kbd> to open the list of shortcuts.

| Shortcut | Destination |
| --- | --- |
| <kbd>g</kbd> <kbd>d</kbd> | Dashboard |
| <kbd>g</kbd> <kbd>m</kbd> | My assignments |
| <kbd>g</kbd> <kbd>l</kbd> | Planning |
| <kbd>g</kbd> <kbd>p</kbd> | Projects |
| <kbd>g</kbd> <kbd>t</kbd> | Gantt |
| <kbd>g</kbd> <kbd>k</kbd> | Kanban board |
| <kbd>g</kbd> <kbd>a</kbd> | Alerts |
| <kbd>g</kbd> <kbd>c</kbd> | Clients |
| <kbd>g</kbd> <kbd>r</kbd> | Resources |
| <kbd>g</kbd> <kbd>f</kbd> | Leave requests |
| <kbd>g</kbd> <kbd>h</kbd> | Holidays |

Shortcuts only work for the items your role can use and are not active while you are typing in a field or when a dialog is open. Other keyboard actions are described in the planning chapters ([Keyboard](#slot-planning-keyboard)) and the Kanban chapter ([Kanban board](#advanced-views-kanban)). The <kbd>Esc</kbd> key closes dialogs and the notifications panel.

## Search and filters {#search}

**There is no global search.** Each list has its own search field or filters: Projects, Clients, Resources, Task review, Annotations and the panel of tasks to allocate in Planning. The advanced views offer filters by project, resource, owner or status. On many pages (Planning, Gantt, Kanban, Task review, Annotations) the filters end up in the page address: you can bookmark it or share it. This guide has its own search, in the left-hand column, which filters the sections and highlights the words found; the guide opens from the book icon in the header, follows the language you chose, and the «Print» button lets you print it or save it as a PDF from the browser.

## Markdown fields and pasting from other applications {#markdown-paste}

In the fields that support Markdown (project general information, task description and notes, issue description, meeting minutes, project updates and offer notes) text pasted from other applications is **converted to Markdown automatically**, so the formatting is kept:

- from **email, web pages and Word**: headings, bold, italic, strikethrough, links, bulleted and numbered lists (also nested), quotes, code blocks and tables;
- from **Excel and spreadsheets**: a range of cells becomes a Markdown table (the first row is the header), even when the clipboard only holds text with tab-separated columns;
- **plain text** (for instance copied from a code editor) is pasted as it is.

In fields without Markdown, such as comments, pasting is unchanged. You can fix the result by hand before saving; the structure and basic formatting are kept, not colours, fonts or images.
