# ADR-0120: Forms save everything on Save, files included

Accepted, 2026-05-31.

## Context

The profile form uploaded the photo when it was chosen, but saved the name on Save. The storage path is stable, so
canceling had already overwritten the old photo.

## Decision

In a form with a Save button, nothing persists before Save, files included. Choosing a file only previews it. If
the upload fails, the other fields are not saved either. A single toggle without a Save button, such as the theme,
may save at once.

## Consequences

- Leaving without saving changes nothing.
