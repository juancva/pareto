# The database says what each screen reads

Every screen has to stay current, and keeping a trigger, an event, a channel and a query in step by hand failed silently whenever one was forgotten. So the database catalog says which tables each read uses, `announce_change()` tells the people who see a changed row only the name of its table, `LiveUpdates` reads again each query that uses that table, and only the owner can approve an exception. A notice goes to personal topics, not to one per Organization, because a former Member could keep hearing that one for up to an hour.
