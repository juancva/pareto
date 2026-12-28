# Glossary

A starting template for web apps: accounts, roles, organizations, administration and legal pages. It has no business domain of its own; a project made from it adds its own terms.

## People and roles

**User**:
A person represented by a permanent app UUID. Their sign-in can change independently.
_Avoid_: Customer, client

**Public ID**:
The text that names a User or an Organization outside the database. It has three written forms: the UUID, the type prefix with the UUID, and the Short ID.
_Avoid_: External ID

**Short ID**:
The Public ID of 16 random characters after `user_` or `org_`, stored in `public_id`. It never changes and is never given out again. The setting calls this form `compact`.
_Avoid_: Alias, slug

**Login**:
A verified identity from one issuer, identified by the issuer and subject together. A login may be retired while the User and their Memberships remain.

**Profile**:
The product's information about one User: name, avatar and App Role. Every User has exactly one.
_Avoid_: Account, user record

**App Role**:
What a Profile may do across the whole platform: admin or standard.
_Avoid_: Global role, user type

**App Admin**:
A Profile whose App Role is admin. Manages users, App Settings, Legal Pages and the Audit Log.
_Avoid_: Admin on its own, superuser

**Standard User**:
A Profile whose App Role is standard: it has no access to platform administration.
_Avoid_: Regular user, Member

**Deactivated User**:
A User an App Admin has blocked from the platform. The Profile and its history stay, and access can be restored.
_Avoid_: Deleted user, banned user

## Organizations

**Organization**:
A group of Profiles that share a space. A Profile can belong to several.
_Avoid_: Tenant, workspace, team

**Membership**:
The link between one Profile and one Organization, with one Org Role. Closing it removes access and keeps the record; coming back creates another.
_Avoid_: Seat, assignment

**Invitation**:
An offer, sent by email, of a Membership with one Org Role. Only the person with that confirmed address can accept it, once, within seven days. Sending it again replaces its link.
_Avoid_: Invite link, sign-up link

**Org Role**:
What a Profile may do inside one Organization: owner, admin or member. The same Profile can have a different one in each.
_Avoid_: Role on its own

**Owner**:
A Profile whose Org Role is owner in that Organization. Only an Owner can grant or remove ownership, and an Organization can have several.
_Avoid_: Creator, Org Admin

**Org Admin**:
A Profile whose Org Role is admin. Manages the roles of the Organization except ownership, and has no platform-wide access.
_Avoid_: Admin on its own, App Admin

**Member**:
A Profile whose Org Role is member: it belongs to the Organization and does not manage it.
_Avoid_: Standard User, or Member for anyone who belongs to the Organization, except as the heading of the list of its people

## Records and settings

**Audit Log**:
The permanent record of who changed what, and when.
_Avoid_: Activity log, history

**System Log**:
A record of a technical error or event, kept for a limited time to diagnose problems. It is not evidence of what a User did.
_Avoid_: Audit Log, error log

**App Settings**:
Platform-wide values an App Admin can change without a release, such as the app name.
_Avoid_: Configuration, preferences

**Notice**:
A message that tells an open screen which table changed, and nothing else. It goes to each person who sees that row or whose access depends on it.
_Avoid_: Notification, which a person reads

## Legal

**Legal Page**:
A legal text the platform publishes: the terms or the privacy policy.
_Avoid_: Policy, document

**Legal Version**:
The exact text of a Legal Page that was published at one moment, with a number that grows each time the title or the text changes.
_Avoid_: Revision, draft

**Legal Consent**:
Proof that a User accepted a specific Legal Version.
_Avoid_: Consent on its own, Cookie Consent

**Cookie Consent**:
A visitor's choice to allow or refuse analytics. It is separate from Legal Consent.
_Avoid_: Consent on its own
