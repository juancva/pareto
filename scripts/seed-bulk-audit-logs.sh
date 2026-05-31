#!/usr/bin/env bash
# Seed 100K+ audit log rows for performance testing.
# Run AFTER `supabase db reset` (requires bulk users to exist).
# Usage: bash scripts/seed-bulk-audit-logs.sh [count]
#   count: total rows (default: 100000). Max recommended: 1000000.

set -euo pipefail

COUNT="${1:-100000}"
BATCH=10000
# Derive container from project_id so this works in forks (reuses dev-start.sh:282).
PROJECT_ID=$(grep -E '^project_id' supabase/config.toml | sed -E 's/project_id = "(.*)"/\1/')
CONTAINER="supabase_db_${PROJECT_ID}"

echo "Seeding $COUNT audit log rows in batches of $BATCH..."

# Clean previous bulk audit data
docker exec "$CONTAINER" psql -U postgres -d postgres -c \
  "DELETE FROM public.audit_logs WHERE entity_id LIKE 'seed-audit-bulk-%';"

OFFSET=1
while [ "$OFFSET" -le "$COUNT" ]; do
  END=$((OFFSET + BATCH - 1))
  if [ "$END" -gt "$COUNT" ]; then END=$COUNT; fi

  docker exec "$CONTAINER" psql -U postgres -d postgres -c "
    WITH bulk_ids AS (
      SELECT array_agg(id ORDER BY id) AS ids
      FROM auth.users WHERE email LIKE 'bulk-%@test.com'
    )
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id,
      before_data, after_data, ip_address, created_at
    )
    SELECT
      CASE WHEN gs.n % 20 = 0 THEN NULL
      ELSE b.ids[1 + ((gs.n - 1) % array_length(b.ids, 1))]
      END,
      (ARRAY['profile.created','user.profile_updated','user.signup',
             'user.deactivated','user.reactivated','user.role_changed',
             'setting.updated'])[1 + ((gs.n - 1) % 7)],
      (ARRAY['user','setting','organization'])[1 + ((gs.n - 1) % 3)],
      'seed-audit-bulk-' || lpad(gs.n::text, 7, '0'),
      jsonb_build_object('seed', true, 'seq', gs.n, 'field', 'before'),
      jsonb_build_object('seed', true, 'seq', gs.n, 'field', 'after'),
      '192.168.' || (1 + ((gs.n - 1) % 3))::text || '.' || (1 + ((gs.n - 1) % 200))::text,
      (timestamptz '2025-01-01 00:00:00+00') + ((gs.n - 1) * interval '30 seconds')
    FROM generate_series($OFFSET, $END) AS gs(n)
    CROSS JOIN bulk_ids b;
  "

  echo "  Inserted rows $OFFSET - $END"
  OFFSET=$((END + 1))
done

TOTAL=$(docker exec "$CONTAINER" psql -U postgres -d postgres -t -c \
  "SELECT count(*) FROM audit_logs;")
echo "Done. Total audit_logs rows: $TOTAL"
