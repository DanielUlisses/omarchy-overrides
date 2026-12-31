about: tickets, hours, mail, invoices, Daniel's day and agenda
when: \b(secretary|tickets?|jira|todoist|my (day|hours)|invoices?|e?mails?|work items?|agenda)\b
---
The secretary is `~/repos/daniel/secretary`. It runs on Claude (SUPER + S), with the sign-ins you do not have. His open tickets: `tickets-list [client]`. You may read there:
- `clients/<client>.cache.json`: open work items from the last refresh. Say how old it is: `stat -c %y <file>`. Pick fields with `jq`, never print the whole file.
- `clients/<client>.yaml` (settings), `docs/clients/<client>.md` (what is known), `CONTEXT.md` (what the words mean).
You never book hours, change tickets, send mail, make invoices or run anything in `bin/`. For those, write the request as one short message for Daniel to paste into the secretary.
