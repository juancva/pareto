# One organization per user, with both roles on the profile

A profile belongs to at most one organization, and its platform role and its organization role are two columns on `profiles`. Sign-up creates an organization with the new user as its owner; only an owner grants or removes ownership, and the last active owner cannot be demoted, nor deleted or deactivated while other active members remain.

Several organizations per user need a membership table with its own policies, an active organization in the token and a switcher. That is a choice made when forking, and `docs/specs/multi-org-readiness.md` maps what it touches.
