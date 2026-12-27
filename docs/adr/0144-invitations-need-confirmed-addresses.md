# Invitations need confirmed addresses

An invitation is accepted only by a session whose confirmed address is the invited one. With email confirmation off, Supabase Auth marks every address as confirmed at sign-up, so a stranger could register the invited address first. Every environment that sends real invitations therefore has `enable_confirmations = true`. This limits ADR-0112 to the local project and to apps that invite nobody.

Supabase Auth invitations are not used, because they create the account when they are sent. The link carries a random code, stored only as a hash.
