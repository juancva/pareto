#!/usr/bin/env bash

set -euo pipefail

PROJECT_ID=$(grep -E '^project_id' supabase/config.toml | sed -E 's/project_id = "(.*)"/\1/')
CONTAINER="supabase_db_${PROJECT_ID}"

echo "Seeding demo logs (1 system_log + 50 audit_logs)..."

docker exec "$CONTAINER" psql -U postgres -d postgres -c "
  -- 1 system log marker (log_event is service_role only; psql runs as postgres superuser)
  SELECT log_event('info', 'seed', 'Demo logs seeded: 50 audit fixtures', '{\"version\": \"2.0\"}'::jsonb);

  -- Clean previous demo audit fixtures, then insert 50 sample rows
  DELETE FROM public.audit_logs WHERE entity_id LIKE 'seed-audit-%';

  WITH bulk_ids AS (
    SELECT array_agg(id ORDER BY id) AS ids
    FROM auth.users
    WHERE email LIKE 'bulk-%@example.com'
  )
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id,
    before_data, after_data, ip_address, created_at
  )
  SELECT
    CASE WHEN gs.n % 20 = 0 THEN NULL
    ELSE b.ids[1 + ((gs.n - 1) % array_length(b.ids, 1))]
    END,
    (ARRAY[
      'profile.created', 'user.profile_updated', 'user.signup',
      'user.deactivated', 'user.reactivated', 'user.role_changed',
      'setting.updated'
    ])[1 + ((gs.n - 1) % 7)],
    (ARRAY['user', 'setting', 'organization'])[1 + ((gs.n - 1) % 3)],
    'seed-audit-' || lpad(gs.n::text, 4, '0'),
    jsonb_build_object('seed', true, 'seq', gs.n),
    jsonb_build_object('seed', true, 'seq', gs.n),
    '192.168.1.' || (1 + ((gs.n - 1) % 200))::text,
    now() - ((50 - gs.n) * interval '2 hours')
  FROM generate_series(1, 50) AS gs(n)
  CROSS JOIN bulk_ids b;
"

SYS=$(docker exec "$CONTAINER" psql -U postgres -d postgres -t -A -c "SELECT count(*) FROM system_logs;")
AUD=$(docker exec "$CONTAINER" psql -U postgres -d postgres -t -A -c "SELECT count(*) FROM audit_logs;")
echo "Done. system_logs: $SYS, audit_logs: $AUD"
