---
name: secretary
description: Look up Daniel's clients, work items and routines in the secretary repo, read-only. Use for his day, tickets, hours, invoices or mail.
---

# Secretary

The secretary is `~/repos/daniel/secretary`. It runs on Claude (SUPER + S), with the sign-ins you do not have.

You may read:

- `clients/<client>.yaml`: a client's settings.
- `clients/<client>.cache.json`: open work items from the last refresh. Say how old it is: `stat -c %y <file>`. Pick fields with `jq`; never print the whole file.
- `docs/clients/<client>.md`: what is known about the client.
- `CONTEXT.md`: what the words mean.

You must not book hours, change tickets, send mail, create invoices, or run anything in `bin/`. For those, write the request as one short message for Daniel to paste into the secretary.
