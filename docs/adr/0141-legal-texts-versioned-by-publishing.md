# Publishing a legal page creates its version

A consent named a version from two environment variables while an admin could change the text at any time, so two texts shared one version and the older one was lost. Now a database trigger copies each published text with a new title or content to the append-only `legal_page_versions` and numbers it, and `record_consent` accepts only the number that is published now. The database owns both the text and its number, so they cannot disagree, and a cached page cannot record an old version. The terms are asked for once both pages are published.

Consents from before this change keep the label of the environment variable, such as `1.0`. They do not name a row of `legal_page_versions`; tell them apart by their date, which is earlier than `published_at` of the first version. A page that was already published when the change arrived got version 1, dated at its last edit.
