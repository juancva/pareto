# Publishing a legal page creates its version

A consent named a version from an environment variable while an admin could change the text at any time, so two texts shared one version. Now a database trigger copies each published text to the append-only `legal_page_versions` and numbers it, and `record_consent` accepts only the number that is published now, so the text and its number cannot disagree. Consents from before keep their old label, and one older than the version it seems to name does not count.
