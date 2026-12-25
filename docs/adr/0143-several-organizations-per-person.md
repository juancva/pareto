# A person can belong to several organizations, with one role in each

A Membership is a row of `organization_members`: a person, an organization and one role. A closed one keeps its row, so history survives and coming back creates another. This replaces the single organization stored on the profile, because adding it later means changing the schema and every policy with real data inside.

`my_memberships()` is the only function that decides access, and it asks the database every time; `is_org_admin()` and `lock_organization_as_member()` read it. The active organization is never in the token: two tabs would share it, and a removed role would last until the token renews. There is one role per Membership, because each role includes the ones below it; to combine roles, change that function and add a table of roles.
