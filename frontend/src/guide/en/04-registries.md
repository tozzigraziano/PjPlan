# Clients, addresses and sites

## Clients {#clients}

Clients are the parties for whom projects are planned. They are managed in «Registry» › «Clients».

1. Press «New client» and fill in the name, «Contacts» (free text: phone numbers, emails, contact people) and notes.
2. The list has a search field; clicking a client opens its page with the information, addresses and linked projects.
3. From the client page you can create a project already associated with the client using «New project».
4. Deleting a client deletes its addresses, while the projects remain and become «No client». If some tasks use the client's addresses or sites, the application asks you to update them before changing a project's client.

## Addresses {#addresses}

In the client page, «Addresses» section, press «New address» and enter «Label» (for example "Bologna plant"), address, city, postal code, «Province», country, «Latitude», «Longitude» and notes.

«Latitude» and «Longitude» are optional but **are needed to show the address on the «Activity map»**: write them in decimal degrees (for example `45.4642` and `9.19`; a comma or a dot are both fine). Latitude must be between -90 and 90 and longitude between -180 and 180: if the value is not valid the field says so and saving stays disabled. In the address list the row shows the coordinates, or «No coordinates: it is not shown on the map.». The application does not look the coordinates up from the address.

Addresses are needed when you plan a task **at the client's site**: in the task form, when you choose the place «At client», the «Client address» field offers only the addresses of the project's client. If the project has no client, the field is disabled.

## Sites and coordinates {#plants}

Sites are work locations of two types: «Company site» and «Client site». They are used in two places:

- in local holidays, to limit a holiday to the tasks of one site ([Company and local holidays](#holidays-local));
- in the «Activity map», together with client addresses ([Activity map](#advanced-views-map)).

The task form no longer asks for a site: the place of work is given with «On site (company)», «At client» (with the «Client address») or «Remote». A task that already has a site from earlier data keeps it, and the map keeps showing the task on that site.

> **Limitation of the current version.** The interface has no screen for creating or editing **sites** and no fields for their coordinates. Sites can be loaded through the JSON import ([Import/Export](#admin-data)) or from the API; once present they appear in the local holidays selector and on the map. The coordinates of **client addresses**, instead, are entered in the client page ([Addresses](#registries-addresses)). Places without coordinates cannot be positioned on the map and are listed separately.
