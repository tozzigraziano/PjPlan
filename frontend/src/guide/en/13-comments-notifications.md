# Comments, mentions and notifications

## Task comments {#comments}

Every task has a discussion in its own page, «Comments» section.

1. Write in the «New comment» field and press «Post comment».
2. The author (or whoever has update/delete permission on comments) can edit a comment with «Edit comment» (the «edited» label appears) or delete it with «Delete comment».
3. Comments are **plain text**, not Markdown; @mentions are highlighted.
4. If the project is closed, comments can be read but not written.

The project's «Comments» tab collects them all, read-only ([Project comments](#project-modules-comments)).

## Mentions (@) {#mentions}

To get a colleague's attention write `@` followed by the part of their email before the at sign: for `mario.rossi@company.com` write `@mario.rossi`; the full email also works.

- While you type, the application suggests active users: autocompletion requires read permission on users. Without that permission the rule still applies, but you must type the name in full.
- If the local part is **ambiguous** (two users share it) the mention is ignored and nobody receives the notification: use the full email.
- Every mentioned user, **except the author**, receives a notification.
- Mentions recognised by the system are highlighted more strongly in the comment.

## The notification bell {#bell}

The bell icon in the header shows the number of unread notifications (out of the last 100 loaded; above 99 "99+" appears).

1. Click the bell to open the panel with the list, most recent first; unread ones are highlighted.
2. Click a notification to open the linked page: the notification is marked as read (this requires update permission on notifications).
3. «Mark all as read» resets the counter.
4. The panel closes with <kbd>Esc</kbd> or by clicking outside.

**Real time.** Notifications arrive **without reloading the page**, through a WebSocket connection kept open while you use the application. If the connection drops it is restored automatically with increasingly spaced attempts and, after reconnection, the list is reloaded. If you do not see the bell, your role does not have read permission on notifications.

**Language.** The server generates the texts in English: the interface shows them in the language you chose (IT or EN). For an unknown notification type or one with an unexpected format, the original text is shown.

## When a notification arrives {#types}

| Type | Who receives it | When | Where it leads |
| --- | --- | --- | --- |
| Mention | The mentioned user (not the author) | A task comment cites them with @ | Task |
| Leave/permits approved or rejected | Whoever made the request (not whoever decided) | An approver decides the request | «Leave requests» |
| Issue assigned | The assignee user | A client issue is assigned to them | Project's «Client issues» tab |
| Planned hours exceeded | Task owner and project's project manager (not the author) | A time log takes the logged hours beyond the planned ones | Task |
| Assignment conflict | Task owner, project manager and users linked to the resource (not the author) | A slot is saved with a `RESOURCE_OVERLOAD` warning (sum of hours beyond capacity; a mere overlap does not notify) | Task |
| Application updated | All active users | The application starts with a version newer than the last announced one, that is after an update (no notification on first installation) | «What's new» |
| Bug report | All active administrators (also the author, if an administrator) | A user sends a report with «Send report» ([Reporting a bug](#getting-started-report-bug)) | «Bug reports» |

Notifications are personal: everyone sees only their own.

## Notifications and the Alerts view {#vs-alerts}

Notifications are **events** that reach you at the moment they happen. The «Alerts» view is instead an **always up-to-date snapshot** of the situation (imminent deadlines, hours beyond plan, slot and travel conflicts): see [Alerts](#advanced-views-alerts).
