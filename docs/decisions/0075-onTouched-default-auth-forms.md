# ADR-0075: onTouched as Default Validation Mode for Auth Forms

**Status:** Accepted
**Date:** 2026-04-12
**Decision:** Use `mode: "onTouched"` as the default react-hook-form validation mode for auth and user-facing forms.

## Context

Auth forms used `mode: "onChange"`, which triggers validation on every keystroke. This showed "Enter a valid email" while the user was still typing in a focused field, an anti-pattern that interrupts the user before they finish input.

## Decision

Change all auth and user-facing forms (3+ fields) to `mode: "onTouched"`:

1. First touch: no error while field is focused
2. On blur: if invalid, mark field with error
3. After touched: error stays visible even on re-focus, updates on every change
4. On submit: validates all fields (catches untouched ones)

## Affected files

- `login-form.tsx`, `sign-up-form.tsx`, `update-password-form.tsx`, `magic-link-form.tsx`, `password-form.tsx`

## Not affected

- `forgot-password-form.tsx`: no explicit mode (defaults to `onSubmit`, correct for single-field)
- `help4.tsx`: already `mode: "onSubmit"` (correct for marketing contact)

## Compatibility with `disabled={!isValid}`

`disabled={isSubmitting || !isValid}` works identically with `onTouched`: button starts disabled (empty fields fail Zod), enables progressively as fields are completed. The only difference is when error messages appear.

## Standard

Updated: `agent-os/standards/frontend/form-patterns.md` (Validation modes table, recommended defaults, submit button disabled pattern).

## Alternatives considered

- `onBlur`: validates on every blur, not just the first. More aggressive than needed.
- `onSubmit`: delays all feedback until submit. Poor UX for forms with multiple fields.
- `onChange`: current behavior. Too aggressive; shows errors while typing.
