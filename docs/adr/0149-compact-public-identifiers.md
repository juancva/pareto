# ADR-0149: Compact public identifiers for Users and Organizations

Users and Organizations need short, recognizable identifiers for URLs, support and external contracts, while their permanent UUIDs must remain independent of presentation and authentication providers.

Store a unique, immutable `public_id` for these two resources, using `user_` and `org_` followed by 16 cryptographically random characters from the Bitcoin Base58 alphabet, and retain native UUIDs for identity, relationships, authorization and internal operations.

Superseding the public identifier decision in ADR-0148, resolve public identifiers at application boundaries, preserve existing UUID and prefixed UUID links, and allow reverting to native UUID emission without rewriting business data or invalidating previously issued identifiers.
