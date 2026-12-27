# Browser clients read tables but write only through functions

`anon` and `authenticated` have `SELECT` grants and no others, public tables have no client write policies, and files enter storage only with a signed upload URL (the exceptions are avatars, ADR-0090, and an admin's uploads to `app-assets`). Every write goes through a function or the server. With direct writes, each rule had to be repeated in the grants, the policies and the function, and the forgotten copy was the way in: a deactivated user could still write, and a user could skip the checks of the upload function.
