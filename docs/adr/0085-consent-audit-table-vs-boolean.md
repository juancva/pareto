# Consent is an append-only history, not a column on profiles

Each time a user accepts the terms or the privacy policy, `user_consents` gets a new row with the document and its version. A boolean on `profiles` is simpler, but it proves neither the version nor the moment, and nobody can rebuild lost history later.

Known limit: deleting an auth user who has consent rows fails today. The foreign key tries to clear the user id, and the append-only trigger rejects every update.
