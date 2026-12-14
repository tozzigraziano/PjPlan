# Advanced views

The «Views» group of the menu collects the analysis and monitoring screens. Each one requires read access to the sections whose data it uses ([Screens index](#screens-index)); the optional parts (slots, resources, meetings, milestones, sites, absences) appear only if you also have the relevant permission. Where the specification lists only the name of a view, this guide describes the **interpretation adopted by the application**.

The views share the same project, task and slot data and **realign after every change**: if you delete a project or a task, it disappears at once from the Gantt, Kanban, dashboard and the other views (without reloading the page); creating, copying and changing projects, tasks, slots and time logs make the data reload on the next visit.

## Dashboard {#dashboard}

The Dashboard (shortcut <kbd>g</kbd> <kbd>d</kbd>) is the home page for all roles except «Resource». It shows indicators (KPIs) with doughnut and bar charts; every chart has a legend with the values and a text alternative for screen readers.

The available widgets:

- «Open and closed projects»;
- «Planned, logged, remaining hours» with the logged percentage;
- «Tasks by status»;
- «Tasks over planned hours»;
- «Resource load» (next 4 weeks, most heavily loaded resources; requires read access to resources and slots);
- «Upcoming deadlines» (open tasks with remaining hours and a deadline within 14 days, overdue ones included);
- «Alerts» (14-day window; requires read access to tasks and slots).

**Filtering and sorting.** With the dashboard filters choose a client and/or a project; «Sort lists» sorts the lists by «Due date», «Name», «Remaining hours» or «Excess».

**Customizing.** Press «Customize»: you can show or hide each widget and change its order with the arrows; «Reset to default» returns to the initial layout.

> **Where the choices are saved.** Visible widgets, order, filters and sorting are saved **only in the browser you are using**, for your user: they are not stored on the server and are not found on another computer or browser. Clearing the site data restores the defaults.

## Gantt {#gantt}

The «Gantt» view has two modes, chosen in «Gantt type», and a zoom by day, week or month.

- **«By project»:** choose the project; tasks are grouped by revision («No revision» for the others) and milestones appear as markers. Each task's bar goes from the start date to the deadline; if the task has no dates the bar covers the period of its slots (flagged in the legend as «Period derived from slots (task without dates)»); with a single date a marker appears; with no dates and no slots the task stays in the list marked «No dates» and with no bar. The bar shows the assigned share and the logged share (the same logic as the three bars) and the excess beyond plan; an indicator marks today.
- **«By resource»:** shows the resources' timeline with their slots, holidays, absences, permits and travel blocks, **read-only** («Read-only: use Planning to edit slots.»).

## Kanban board {#kanban}

The «Kanban board» (<kbd>g</kbd> <kbd>k</kbd>) shows tasks in columns by status: «Open», «In progress», «Completed», «Paused», «Cancelled».

1. Filter by «Projects», «Owner» or «Resource».
2. **Change the status** by dragging the card to another column, or, from the keyboard or by touch, with the status selector on the card.
3. The change is immediate; if the server rejects it (for example because the project is closed) the card goes back to where it was and a message appears.

The board is read-only for closed projects and for those without update permission on tasks. The «Completed» or «Cancelled» status closes the task ([Task statuses](#tasks-hours-statuses)).

## Resource load {#resource-load}

The «Resource load» view is a heat map of allocated hours against each resource's available hours, by day, week or month. Availability is the capacity of the resource's calendar, already net of holidays, absences and permits. The colour indicates the level: «Free», «Low (< 50%)», «Medium (< 85%)», «High (up to 100%)» and «Overloaded (> 100%)».

You can filter by «Resource type», «Department» and project, show «Overloaded only» and include the «Hidden resources». Clicking a cell opens Planning on the same period, where you can edit the slots.

## Alerts {#alerts}

The «Alerts» view (<kbd>g</kbd> <kbd>a</kbd>) groups by type what needs attention, in the coming days chosen in «Days ahead» (7, 14, 30 or 60; default 14):

- «Imminent deadlines»: open tasks with remaining hours and a near or already passed deadline;
- «Hours over plan»: tasks with a time log above the planned hours;
- «Slot conflicts and overloads»: the days when the sum of the hours allocated to a resource exceeds its capacity (declared overtime included); a mere overlap of slots within capacity does not appear;
- «Travel-block conflicts»: slots of tasks at the client on travel-block days.

Each alert has its text in the chosen language and links to the task, project or resource. Next to «Alerts», the menu shows the number of active alerts, updated when you enter the application, when the window comes back to the foreground and every 5 minutes. With the «Own only» scope you only see the alerts of your own tasks.

## Task review {#review}

«Task review» is a **control table of all tasks** (adopted interpretation): for each one it shows status, owner, deadline, planned, logged and remaining hours, completion, excess and the status against the deadline ([Status against the deadline](#tasks-hours-deadline)).

1. Filter with the search, «Projects», «Status», the owner, «Against the deadline» and «Only over planned».
2. Sort by clicking a column header (again to reverse).
3. Change a task's status directly from the row, if you have permission.

## Annotations {#annotations}

The «Annotations» view collects in a single place the «Annotation» field of the tasks of all projects (adopted interpretation).

1. With «Show» choose «With annotation», «To annotate» (open tasks with no annotation) or «All».
2. Filter by project or search by text.
3. Write or correct the annotation on the task («Add» for tasks that have none); it is plain text, and leaving it empty removes the annotation. You need update permission on tasks.

## Activity map {#map}

The «Activity map» shows on a map (Leaflet with OpenStreetMap tiles) the **client addresses and the sites that have coordinates**, with the tasks that use them: in each place's popup you find the tasks with their status and the link to the project.

- Filters: «Client», «Projects», «Only places with tasks», «Open tasks only».
- The summary says how many places are on the map and how many **have no coordinates**; the latter are listed separately, because they cannot be positioned. The application does not do geocoding.
- The tiles require an Internet connection: if they do not load the page flags it and markers and list remain usable.
- The coordinates of client addresses are entered in the client page ([Addresses](#registries-addresses)); those of sites cannot be entered from the interface ([Sites and coordinates](#registries-plants)).

## Controls calendar {#calendar}

The «Controls calendar» is a **monthly calendar** (adopted interpretation) that brings together the dates already present in the data: «Task due date», «Milestone», «Meeting» (recurring ones too, every week from the start day), «Absence» (approved only), «Travel block» and «Holiday».

1. Navigate with «Previous month» and «Next month».
2. Filter by project, resource and item type with the ticks.
3. Click a day to read its details; cells that are too full show "+N more".

It is not a calendar in which to enter events: entries are created in their respective screens (tasks, milestones, meetings, absences...).
