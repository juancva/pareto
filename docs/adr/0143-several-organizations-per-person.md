# A person can belong to several organizations, with one role in each

A Membership is a row of `organization_members`: a person, an organization and one role. A closed one keeps its row, so history survives and coming back creates another. This replaces the single organization stored on the profile, because adding it later means changing the schema and every policy with real data inside.

`is_org_member()` and `is_org_admin()` are the only functions that decide access, and they ask the database every time. The active organization is never in the token: two tabs would share it, and a removed role would last until the token renews. There is one role per Membership, because each role includes the ones below it; to combine roles, change those two functions and add a table of roles.
