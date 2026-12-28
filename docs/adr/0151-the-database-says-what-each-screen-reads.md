# The database says what each screen reads

Every screen has to stay current, and keeping a trigger, an event, a channel and a query in step by hand failed silently whenever one was forgotten. So the read map takes from the database catalog the tables that each function reads, `announce_change()` tells the people who see a changed row only the name of its table, and `LiveUpdates` reads again each query that uses that table. Adding a table to a read without saying who hears about it fails a test, and only the owner can approve an exception. We tell people on their personal topic, not on one per Organization, because a former Member could keep hearing that one for up to an hour.

What we accept:

- Supabase does not guarantee delivery. A lost notice corrects itself with the timed refetch: 60 seconds in the admin users list, 5 minutes elsewhere, and about 10 in a legal page, which also has a server cache.
- One notice goes to each person. A change to a Profile with 100 connected colleagues is about 200 messages, and the Free plan of Supabase allows 100 per second.
- A change that was already saving when a person was removed can still send them one notice, with a table name and nothing else.
- A Deactivated User cannot join their personal topic. Only a channel that was already open hears that they were deactivated.
- A statement that inserts some rows and updates others can send two notices to one person. Emptying a table without deleting its rows sends none.
- An error while sending never cancels a save, but a statement timeout does, because Postgres does not let a function catch it.
- After a new release, a tab opened before it no longer refreshes its server parts (the app name and other public settings, and the legal pages) until the person goes to another page or reloads, because Next would reload the page and lose unsaved text. Its queries keep updating.
- We have not measured hosted Realtime, nor many people who reconnect together.

A fork that already has users takes this in two releases: first everything except the commit with the migration `remove_the_old_realtime_layer`, whose checks reject the old layer, and that commit once no tab from before is open. Those tabs listen only to the old triggers and would go silent.
