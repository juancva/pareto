#!/usr/bin/env bats
# Regression tests for state.sh secret-refusal guard.
#
# How to run (bats not required for /setup-providers; this is opt-in):
#   brew install bats-core
#   bats .claude/skills/setup-providers/references/secrets-guard-tests.bats
#
# What this verifies:
#   1. state_write rejects values matching each known secret family.
#   2. state_write rejects oversized values (length cap, 4096 chars).
#   3. The [REFUSED] message NEVER echoes the offending value to stdout/stderr
#      (the secret must not leak via the error path).
#   4. Normal metadata writes still succeed.

setup() {
  export PROJECT_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/pareto-bats.XXXXXX")"
  cd "$PROJECT_ROOT"
  STATE_SH="$(git -C "$(dirname "$BATS_TEST_FILENAME")" rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/state.sh"
  bash "$STATE_SH" init >/dev/null
}

teardown() {
  rm -rf "$PROJECT_ROOT"
}

# Helper: run a write that should be REFUSED and assert the value is NOT echoed.
assert_refused_and_no_leak() {
  local key="$1"
  local value="$2"
  run bash "$STATE_SH" write "$key" "\"${value}\""
  [ "$status" -ne 0 ]
  [[ "$output" == *"[REFUSED]"* ]]
  # The value itself must NOT appear anywhere in stdout+stderr.
  [[ "$output" != *"${value}"* ]]
}

@test "rejects JWT (eyJ...)" {
  assert_refused_and_no_leak '.providers.supabase.url' 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig'
}

@test "rejects Stripe sk_live_" {
  assert_refused_and_no_leak '.providers.supabase.url' 'sk_live_abc123def456ghi789'
}

@test "rejects Stripe whsec_" {
  assert_refused_and_no_leak '.providers.supabase.url' 'whsec_abcdef1234567890'
}

@test "rejects Resend re_" {
  assert_refused_and_no_leak '.providers.resend.domain' 're_abc123def456ghi789jkl'
}

@test "rejects GitHub ghp_" {
  assert_refused_and_no_leak '.providers.vercel.preview_url' 'ghp_abcdefghijklmnop12345'
}

@test "rejects GitHub github_pat_" {
  assert_refused_and_no_leak '.providers.vercel.preview_url' 'github_pat_11ABCDEF0_abcdefghij'
}

@test "rejects AWS AKIA" {
  assert_refused_and_no_leak '.providers.supabase.url' 'AKIAIOSFODNN7EXAMPLE'
}

@test "rejects Google AIza" {
  assert_refused_and_no_leak '.providers.supabase.url' 'AIzaSyA-abcdef1234567890ghijklmnop'
}

@test "rejects Anthropic sk-" {
  assert_refused_and_no_leak '.providers.supabase.url' 'sk-ant-abc123def456ghi789jkl'
}

@test "rejects URL-embedded password" {
  assert_refused_and_no_leak '.providers.supabase.url' 'postgres://user:supersecret@host:5432/db'
}

@test "rejects substring _key" {
  assert_refused_and_no_leak '.providers.supabase.url' 'something_key_value'
}

@test "rejects oversized value (length cap)" {
  local big
  big="$(printf 'A%.0s' {1..5000})"
  run bash "$STATE_SH" write '.providers.supabase.url' "\"${big}\""
  [ "$status" -ne 0 ]
  [[ "$output" == *"[REFUSED]"* ]]
  [[ "$output" == *"4096"* ]]
}

@test "accepts normal metadata (status)" {
  run bash "$STATE_SH" write '.providers.supabase.status' '"ready"'
  [ "$status" -eq 0 ]
}

@test "accepts normal metadata (project_ref short slug)" {
  run bash "$STATE_SH" write '.providers.supabase.project_ref' '"abcdefghijklmnop"'
  [ "$status" -eq 0 ]
}

@test "accepts ISO timestamp" {
  run bash "$STATE_SH" write '.providers.supabase.last_smoke_at' '"2026-05-25T14:30:00Z"'
  [ "$status" -eq 0 ]
}
