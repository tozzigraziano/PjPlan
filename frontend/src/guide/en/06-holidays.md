# Holidays and default country

## National holidays {#national}

The «Registry» › «Holidays» page shows, for the chosen year («Previous year» and «Next year» arrows), the **national holidays** of the default country, calculated automatically and read-only, and below them the company and local holidays.

> **Limitation of the current version.** Automatic calculation is only available for **Italy (`IT`)**. If you set another country the application responds «National holidays are not available for this country.». For another country you can still enter holidays by hand as local holidays.

## Default country {#default-country}

The «Default country» field (2-letter ISO code) determines which national holidays are used by the assignment calculation. It can only be changed by whoever has the update permission on settings (normally the administrator): type the code and press «Save». Until it is saved, the server's default value applies, as the message under the field reminds you.

## Company and local holidays {#local}

The administrator (or whoever has permissions on the Holidays section) adds the closing days specific to the company context with «New holiday», and can edit or delete them.

- «Date» and «Name» are required.
- «Country»: empty means the holiday applies to any default country; with a code it only applies when it matches the default country.
- «Site»: if specified, the holiday only applies to the tasks of that site (those that already have a site from earlier data: the task form no longer lets you choose it); empty = «All sites».

## How they affect planning {#effects}

- A holiday (national or local, applicable to the task) **excludes the day** from a slot's capacity calculation, and in planning the column is highlighted.
- To work on a holiday, turn on the «Holidays» exception on the slot (or «Working holidays» on the task, as the default value for new slots): the resource's working days do not change.
- The «Holidays» exception only makes usable a day that would be a working day for the resource anyway: a holiday falling on a Saturday or Sunday also requires the «Saturday» or «Sunday» exception ([Exceptions](#slot-planning-exceptions)).
- An approved absence always wins: the day stays excluded even with the exception ([Absences](#resources-absences)).
