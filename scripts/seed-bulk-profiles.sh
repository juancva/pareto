#!/usr/bin/env bash
# Seed 100K+ profile rows for performance testing.
# Creates auth.users entries first (profiles auto-created by trigger),
# then updates profiles with varied names for search testing.
# Usage: bash scripts/seed-bulk-profiles.sh [count]
#   count: total rows (default: 100000). Max recommended: 1000000.

set -euo pipefail

COUNT="${1:-100000}"
BATCH=5000
# Derive container from project_id so this works in forks (reuses dev-start.sh:282).
PROJECT_ID=$(grep -E '^project_id' supabase/config.toml | sed -E 's/project_id = "(.*)"/\1/')
CONTAINER="supabase_db_${PROJECT_ID}"

echo "Seeding $COUNT users+profiles in batches of $BATCH..."

# Clean previous bulk data
echo "Cleaning previous bulk data..."
docker exec "$CONTAINER" psql -U postgres -d postgres -c \
  "DELETE FROM public.profiles WHERE email LIKE 'bulk-perf-%@test.com';" 2>/dev/null || true
docker exec "$CONTAINER" psql -U postgres -d postgres -c \
  "DELETE FROM auth.users WHERE email LIKE 'bulk-perf-%@test.com';" 2>/dev/null || true

ORG_ID=$(docker exec "$CONTAINER" psql -U postgres -d postgres -t -c \
  "SELECT id FROM public.organizations LIMIT 1;" | tr -d ' ')

OFFSET=1
INSERTED=0
while [ "$OFFSET" -le "$COUNT" ]; do
  END=$((OFFSET + BATCH - 1))
  if [ "$END" -gt "$COUNT" ]; then END=$COUNT; fi

  # Insert into auth.users (trigger creates profiles)
  docker exec "$CONTAINER" psql -U postgres -d postgres -c "
    INSERT INTO auth.users (
      id, instance_id, aud, role, email,
      encrypted_password, email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, confirmation_token
    )
    SELECT
      gen_random_uuid(),
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'bulk-perf-' || gs.n || '@test.com',
      '\$2a\$10\$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012',
      now(),
      now() - ((gs.n % 365) || ' days')::interval,
      now(),
      '{\"provider\":\"email\",\"providers\":[\"email\"]}'::jsonb,
      json_build_object(
        'first_name',
        (ARRAY['James','Mary','John','Patricia','Robert','Jennifer','Michael',
               'Linda','David','Elizabeth','William','Barbara','Richard','Susan',
               'Joseph','Jessica','Thomas','Sarah','Charles','Karen',
               'Christopher','Lisa','Daniel','Betty','Matthew','Sandra',
               'Anthony','Margaret','Mark','Ashley','Donald','Dorothy',
               'Steven','Kimberly','Paul','Emily','Andrew','Donna',
               'Joshua','Michelle','Kenneth','Carol','Kevin','Amanda',
               'Brian','Melissa','George','Deborah','Timothy','Stephanie'])[1 + ((gs.n - 1) % 50)],
        'last_name',
        (ARRAY['Smith','Johnson','Williams','Brown','Jones','García','Miller',
               'Davis','Rodríguez','Martínez','Hernández','López','González',
               'Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin',
               'Lee','Pérez','Thompson','White','Harris','Sánchez','Clark',
               'Ramírez','Lewis','Robinson','Walker','Young','Allen','King',
               'Wright','Scott','Torres','Nguyen','Hill','Flores','Green',
               'Adams','Nelson','Baker','Hall','Rivera','Campbell','Mitchell',
               'Muñoz','Núñez'])[1 + ((gs.n - 1) % 50)]
      )::jsonb,
      ''
    FROM generate_series($OFFSET, $END) AS gs(n)
    ON CONFLICT (id) DO NOTHING;
  " 2>/dev/null

  INSERTED=$((INSERTED + END - OFFSET + 1))
  printf "\r  auth.users: %d / %d (%.0f%%)" "$INSERTED" "$COUNT" "$(echo "scale=0; $INSERTED * 100 / $COUNT" | bc)"
  OFFSET=$((END + 1))
done

echo ""
echo "Updating profiles with names and roles..."

# Update profiles with varied data (trigger creates them with minimal data)
docker exec "$CONTAINER" psql -U postgres -d postgres -c "
  UPDATE public.profiles p
  SET
    first_name = (u.raw_user_meta_data->>'first_name'),
    last_name = (u.raw_user_meta_data->>'last_name'),
    app_role = CASE WHEN random() < 0.01 THEN 'admin' ELSE 'standard' END,
    is_active = CASE WHEN random() < 0.02 THEN false ELSE true END,
    organization_id = '$ORG_ID'::uuid
  FROM auth.users u
  WHERE p.id = u.id
    AND p.email LIKE 'bulk-perf-%@test.com'
    AND p.first_name IS NULL;
" 2>/dev/null

echo "Running ANALYZE..."
docker exec "$CONTAINER" psql -U postgres -d postgres -c "ANALYZE public.profiles; ANALYZE auth.users;"

TOTAL=$(docker exec "$CONTAINER" psql -U postgres -d postgres -t -c \
  "SELECT COUNT(*) FROM public.profiles;")
echo "Done. Total profiles: $TOTAL"
