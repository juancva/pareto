# Glossary

A template with no business domain of its own: a project made from it adds its own terms.

## People and roles

**User**:
A person, who stays the same when their way of signing in changes.
_Avoid_: Customer, client

**Public ID**:
The text that names a User or a Workspace outside the database. It never changes and is never given to another one.
_Avoid_: Short ID, external ID, alias, slug

**Login**:
A verified identity with which a User signs in. It can be retired while the User and their Memberships remain.

**Profile**:
The product's information about one User: name, avatar and App Role. Every User has exactly one.
_Avoid_: Account, user record

**App Role**:
What a Profile may do across the whole platform: admin or standard.
_Avoid_: Global role, user type

**App Admin**:
A Profile whose App Role is admin: it manages the platform.
_Avoid_: Admin on its own, superuser

**Standard User**:
A Profile whose App Role is standard: it has no access to platform administration.
_Avoid_: Regular user, Member

**App Invitation**:
An offer, sent by email from an App Admin, to open an account with one App Role. It can carry a name, which a Profile without one takes on acceptance. It joins no Workspace.
_Avoid_: Invitation on its own, sign-up link

**Deactivated User**:
A User an App Admin has blocked from the platform. The Profile and its history stay, and access can be restored.
_Avoid_: Deleted user, banned user

**Password Pause**:
The time in which a Login refuses every password after too many wrong ones. Other ways to log in and open sessions keep working.
_Avoid_: Lockout, blocked user, ban, Deactivated User

**Test User**:
An invented person, for one case, whose session the Dev Toolbar opens without a password.
_Avoid_: Seed user, demo account, fake user

**Dev Toolbar**:
The buttons that open any screen as a Test User or at the size of a device, never in production.
_Avoid_: Debug bar, admin toolbar

## Workspaces

**Workspace**:
A group of Profiles that share a space.
_Avoid_: Organization, account, tenant, team

**Membership**:
The link between one Profile and one Workspace, with one Workspace Role. Closing it removes access and keeps the record; coming back creates another.

**Invitation**:
An offer, sent by email, of a Membership with one Workspace Role: only for Workspaces.
_Avoid_: App Invitation, invite link, sign-up link

**Workspace Role**:
What a Profile may do inside one Workspace: owner, admin or member. The same Profile can have a different one in each.
_Avoid_: Role on its own

**Owner**:
A Profile whose Workspace Role is owner in that Workspace. Only an Owner can grant or remove ownership, and a Workspace can have several.
_Avoid_: Creator, Workspace Admin

**Workspace Admin**:
A Profile whose Workspace Role is admin. Manages the roles of the Workspace except ownership, and has no platform-wide access.
_Avoid_: Admin on its own, App Admin

**Member**:
A Profile whose Workspace Role is member: it belongs to the Workspace and does not manage it.
_Avoid_: Standard User, or Member for anyone who belongs to the Workspace

## Records and settings

**Audit Log**:
The permanent record of sensitive actions, logins and refused attempts.
_Avoid_: Activity log, history

**System Log**:
A record of a technical error or event, kept for a limited time to diagnose problems. It is not evidence of what a User did.
_Avoid_: Audit Log, error log

**App Settings**:
Platform-wide values an App Admin can change without a release. The name, logo and contact of the app are not among them: they live in code.

**Email Template**:
An email that the platform sends by itself. An App Admin changes its text, not when it goes out.
_Avoid_: Notification, campaign

**Email Version**:
One saved text of an Email Template, with its date and author. It never changes.
_Avoid_: Draft, revision

**Notice**:
A message that tells an open screen which table changed, and nothing else.
_Avoid_: Notification, which a person reads

**Security Notice**:
An email that tells the owner of a Login about its security. A Notice is for a screen and this one is for a person.
_Avoid_: Notice on its own, alert

## Legal

**Legal Page**:
A legal text the platform publishes: the terms or the privacy policy.
_Avoid_: Policy, document

**Legal Version**:
The exact text of a Legal Page that was published at one moment.

**Legal Consent**:
Proof that a User accepted a specific Legal Version.
_Avoid_: Consent on its own, Cookie Consent

**Cookie Consent**:
A visitor's choice to allow or refuse analytics. It is separate from Legal Consent.
_Avoid_: Consent on its own
