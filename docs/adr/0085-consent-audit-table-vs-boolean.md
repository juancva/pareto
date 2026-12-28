# Consent is an append-only history, not a column on profiles

Each time a user accepts the terms or the privacy policy, `user_consents` gets a new row with the document and its version. A boolean on `profiles` is simpler, but it proves neither the version nor the moment, and nobody can rebuild lost history later.

Deleting an auth user keeps their consent rows and clears only the user id: the append-only trigger allows that one change, and only once the user no longer exists.

The version is the number of a stored text, which publishing creates: ADR-0141.

Deleting a login no longer clears the user id, only erasing the profile does: ADR-0148.
