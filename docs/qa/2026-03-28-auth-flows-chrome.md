# QA: Auth Flows (Sign Up, Login, Forgot Password)

**Date:** 2026-03-28
**Mode:** claude --chrome (interactive)
**Branch:** feat/auth-ux-improvements
**Dev server:** http://localhost:3000

## Test Accounts

No pre-existing test accounts. Sign-up creates a new user (email confirmation disabled in local dev).

## Flows to Test

### Flow 1: Sign Up

| #   | Action                                                                   | Expected                                                                                                               |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | Navigate to `/sign-up`                                                   | Form renders: Email, Password (with strength meter), Confirm Password, T&C checkbox (if NEXT_PUBLIC_TERMS_VERSION set) |
| 2   | Submit empty form                                                        | Button disabled (form invalid)                                                                                         |
| 3   | Type invalid email "notanemail"                                          | Validation error: "Please enter a valid email"                                                                         |
| 4   | Type valid email `qatest@example.com`                                    | Error clears                                                                                                           |
| 5   | Type weak password "abc"                                                 | Strength: Weak, checklist shows unmet items                                                                            |
| 6   | Type medium password "Abcdefgh" (3/4 rules)                              | Strength: Medium, 3 checks green                                                                                       |
| 7   | Type strong password "Testpass1" (4/4 rules)                             | Strength: Strong, all checks green                                                                                     |
| 8   | Click eye icon on password field                                         | Password visible, icon changes to EyeOff, aria-pressed="true"                                                          |
| 9   | Click eye icon again                                                     | Password hidden again                                                                                                  |
| 10  | Type different confirm password "Testpass2"                              | Error: "Passwords do not match"                                                                                        |
| 11  | Change password field (trigger cross-field validation)                   | confirmPassword error should re-evaluate                                                                               |
| 12  | Match confirm password "Testpass1"                                       | Error clears, button enabled                                                                                           |
| 13  | If T&C enabled: try submit without checkbox                              | Terms error appears                                                                                                    |
| 14  | Check T&C checkbox, submit                                               | Redirect to `/account`                                                                                                 |
| 15  | Verify "Already have an account? Login" link passes email as query param | `/login?email=qatest%40example.com`                                                                                    |

### Flow 2: Login

| #   | Action                                                          | Expected                                                                      |
| --- | --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | Navigate to `/login`                                            | Form renders: Email, Password (with eye toggle), "Forgot your password?" link |
| 2   | Submit empty form                                               | Button disabled                                                               |
| 3   | Type email + wrong password, submit                             | Error alert: auth error message                                               |
| 4   | Type correct credentials, submit                                | Redirect to `/protected`                                                      |
| 5   | Verify "Forgot your password?" link passes email as query param | `/forgot-password?email=...`                                                  |
| 6   | Verify "Don't have an account? Sign up" link                    | `/sign-up?email=...`                                                          |

### Flow 3: Forgot Password

| #   | Action                           | Expected                                                |
| --- | -------------------------------- | ------------------------------------------------------- |
| 1   | Navigate to `/forgot-password`   | Form renders: Email field, "Send reset email" button    |
| 2   | Submit empty                     | Button enabled but validation catches empty email       |
| 3   | Type valid email, submit         | Success card: "Check Your Email", shows submitted email |
| 4   | Verify "Login" link passes email | `/login?email=...`                                      |

### Flow 4: Update Password (Link Expired state)

| #   | Action                                                      | Expected                                                         |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Navigate to `/update-password` directly (no recovery token) | Shows "Link Expired" card with "Request a new reset link" button |

### Cross-flow: Navigation Links

| #   | Action                             | Expected                   |
| --- | ---------------------------------- | -------------------------- |
| 1   | Sign up page "Login" link          | Goes to `/login`           |
| 2   | Login page "Sign up" link          | Goes to `/sign-up`         |
| 3   | Login page "Forgot password?" link | Goes to `/forgot-password` |
| 4   | Forgot password "Login" link       | Goes to `/login`           |

### UI Checks

- Dark mode toggle (if available)
- Password strength meter colors: destructive (weak), warning (medium), success (strong)
- Responsive at mobile width (375px)
- Console errors after each flow
