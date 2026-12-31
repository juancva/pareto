# Glossary

A starting template for web apps: accounts, roles, organizations, administration and legal pages. It has no business domain of its own; a project made from it adds its own terms.

## People and roles

**User**:
A person represented by a permanent app UUID. Their sign-in can change independently.
_Avoid_: Customer, client

**Public ID**:
The text that names a User or an Organization outside the database: `user_` or `org_` and 16 random characters. It never changes and is never given to another one.
_Avoid_: Short ID, external ID, alias, slug

**Login**:
A verified identity from one issuer, identified by the issuer and subject together. A login may be retired while the User and their Memberships remain.

**Profile**:
The product's information about one User: name, avatar and App Role. Every User has exactly one.
_Avoid_: Account, user record

**App Role**:
What a Profile may do across the whole platform: admin or standard.
_Avoid_: Global role, user type

**App Admin**:
A Profile whose App Role is admin. Manages users, App Settings, Email Templates, Legal Pages and the Audit Log.
_Avoid_: Admin on its own, superuser

**Standard User**:
A Profile whose App Role is standard: it has no access to platform administration.
_Avoid_: Regular user, Member

**App Invitation**:
An offer, sent by email from an App Admin, to open an account with one App Role. Only the person with that confirmed address can accept it, once, within seven days. Sending it again replaces its link and its role. It joins no Organization and never lowers the App Role of who accepts.
_Avoid_: Invitation on its own, sign-up link

**Deactivated User**:
A User an App Admin has blocked from the platform. The Profile and its history stay, and access can be restored.
_Avoid_: Deleted user, banned user

**Password Pause**:
The time in which a Login refuses every password, the right one too, after too many wrong ones. It ends by itself or with a new password. The other ways to log in and the open sessions keep working.
_Avoid_: Lockout, blocked user, ban, Deactivated User

**Test User**:
An invented person, for one case, whose session the Dev Toolbar opens without a password. The list is fixed in code.
_Avoid_: Seed user, demo account, fake user

**Dev Toolbar**:
The button and panel that open any screen as a Test User and show the page at the size of a device, on a local copy and on a Preview that turned it on. It is not part of a production build.
_Avoid_: Debug bar, admin toolbar

## Organizations

**Organization**:
A group of Profiles that share a space. A Profile can belong to several.
_Avoid_: Tenant, workspace, team

**Membership**:
The link between one Profile and one Organization, with one Org Role. Closing it removes access and keeps the record; coming back creates another.
_Avoid_: Seat, assignment

**Invitation**:
An offer, sent by email, of a Membership with one Org Role: only for Organizations. Only the person with that confirmed address can accept it, once, within seven days. Sending it again replaces its link.
_Avoid_: App Invitation, invite link, sign-up link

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
Platform-wide values an App Admin can change without a release, such as whether the login page offers a sign-in link. The name, logo and contact of the app are not among them: they live in code.
_Avoid_: Configuration, preferences

**Email Template**:
An email that the platform sends, with a fixed trigger and an original text that lives in code. An App Admin changes its text, not when it goes out.
_Avoid_: Notification, campaign

**Email Version**:
One saved text of an Email Template, with its date and author. It never changes: the newest one is in use, and it can stand for the original.
_Avoid_: Draft, revision

**Email Variable**:
A name in double braces, such as `{{app_name}}`, that becomes its value when the email goes out. Each Email Template has its own list.
_Avoid_: Placeholder, merge tag

**Notice**:
A message that tells an open screen which table changed, and nothing else. It goes to each person who sees that row or whose access depends on it.
_Avoid_: Notification, which a person reads

**Security Notice**:
An email that tells the owner of a Login about its security, such as a changed password or a Password Pause. It is always on. A Notice is for a screen and this one is for a person.
_Avoid_: Notice on its own, alert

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
