# Background Jobs & Async Tasks

For operations that take too long for a request/response cycle (>10s).

> **Analogía:** Como pedir comida para llevar — tú haces el pedido (request), te dan un número de ticket (job ID), y te avisan cuando está listo (webhook/polling). No te quedas parado en el mostrador 15 minutos.

## When You Need Background Jobs

| Operation | Time | Background? |
|-----------|------|-------------|
| Create a record | <1s | No — do it inline |
| Send one email | 1-3s | No — Edge Function is fine |
| Generate a PDF report | 5-15s | **Yes** |
| Export 10K rows to CSV | 10-60s | **Yes** |
| Bulk email to 500 users | 30-120s | **Yes** |
| Process uploaded images | 5-30s | **Yes** |
| Sync data from external API | 10-300s | **Yes** |

**Rule:** If it takes >10 seconds, move it to a background job. Users should never stare at a spinner for 30s.

## Pattern 1: Database Queue (Simple, No Extra Infrastructure)

```sql
-- jobs table: your queue
CREATE TABLE background_jobs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type        text NOT NULL,            -- 'csv_export', 'bulk_email', 'pdf_report'
  status      text NOT NULL DEFAULT 'pending',  -- pending → processing → completed → failed
  payload     jsonb NOT NULL DEFAULT '{}',
  result      jsonb,                    -- output data (download URL, count, etc.)
  error       text,
  attempts    smallint NOT NULL DEFAULT 0,
  max_attempts smallint NOT NULL DEFAULT 3,
  created_by  uuid REFERENCES auth.users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  started_at  timestamptz,
  completed_at timestamptz
);

-- Index for polling: "what jobs need processing?"
CREATE INDEX idx_jobs_pending ON background_jobs (status, created_at)
WHERE status = 'pending';
```

### Client: Create Job + Poll

```tsx
// Create the job
const createExport = useMutation({
  mutationFn: async () => {
    const { data } = await supabase.from('background_jobs').insert({
      type: 'csv_export',
      payload: { table: 'orders', filters: currentFilters },
    }).select().single();
    return data;
  },
});

// Poll for completion
const { data: job } = useQuery({
  queryKey: ['job', jobId],
  queryFn: () => supabase.from('background_jobs').select('*').eq('id', jobId).single(),
  refetchInterval: (query) => {
    const status = query.state.data?.data?.status;
    return status === 'completed' || status === 'failed' ? false : 2000; // Poll every 2s
  },
  enabled: !!jobId,
});

// Show status
{job?.status === 'pending' && <p>Queued...</p>}
{job?.status === 'processing' && <p>Processing... {job.progress}%</p>}
{job?.status === 'completed' && <a href={job.result.download_url}>Download CSV</a>}
{job?.status === 'failed' && <p>Failed: {job.error}</p>}
```

### Server: Process Jobs (Cron Edge Function)

```ts
// supabase/functions/process-jobs/index.ts
// Triggered by cron: every 30 seconds
Deno.serve(async () => {
  const supabase = createClient(/* service_role */);

  // Pick next pending job
  const { data: job } = await supabase
    .from('background_jobs')
    .update({ status: 'processing', started_at: new Date().toISOString(), attempts: /* +1 */ })
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)
    .select()
    .single();

  if (!job) return new Response('No pending jobs');

  try {
    const result = await processJob(job.type, job.payload);

    await supabase.from('background_jobs').update({
      status: 'completed',
      result,
      completed_at: new Date().toISOString(),
    }).eq('id', job.id);
  } catch (error) {
    const shouldRetry = job.attempts < job.max_attempts;
    await supabase.from('background_jobs').update({
      status: shouldRetry ? 'pending' : 'failed',
      error: error.message,
    }).eq('id', job.id);
  }

  return new Response('OK');
});
```

## Pattern 2: Supabase Realtime (Better UX)

Instead of polling, subscribe to job status changes:

```tsx
// Subscribe to job updates — instant feedback
useEffect(() => {
  if (!jobId) return;

  const channel = supabase
    .channel(`job-${jobId}`)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'background_jobs',
      filter: `id=eq.${jobId}`,
    }, (payload) => {
      queryClient.setQueryData(['job', jobId], payload.new);
    })
    .subscribe();

  return () => { supabase.removeChannel(channel); };
}, [jobId]);
```

## Pattern 3: pg_cron (Scheduled Tasks)

```sql
-- Enable pg_cron extension (Supabase Dashboard → Extensions)
-- Schedule cleanup of old jobs
SELECT cron.schedule(
  'cleanup-old-jobs',
  '0 3 * * *',  -- Every day at 3 AM
  $$DELETE FROM background_jobs WHERE completed_at < now() - interval '30 days'$$
);

-- Schedule periodic data sync
SELECT cron.schedule(
  'sync-external-data',
  '*/15 * * * *',  -- Every 15 minutes
  $$SELECT net.http_post(
    'https://your-project.supabase.co/functions/v1/sync-data',
    '{}', 'application/json',
    ARRAY[http_header('Authorization', 'Bearer ' || current_setting('app.service_role_key'))]
  )$$
);
```

## UX Patterns

| Pattern | When |
|---------|------|
| **Toast + poll** | Quick jobs (10-30s): "Exporting... " then "Download ready!" |
| **Progress bar** | Medium jobs (30s-5min): show percentage if calculable |
| **Email when done** | Long jobs (>5min): "We'll email you when your report is ready" |
| **Status page** | All jobs: `/settings/jobs` showing recent exports/imports |

## Rules

- **>10s → background job** — never block the user
- **Database queue for simplicity** — no Redis/RabbitMQ needed for most apps
- **Poll or Realtime** — poll for simple, Realtime for instant UX
- **Max 3 retries** — then mark as failed, alert, manual review
- **Cleanup old jobs** — pg_cron to delete completed jobs >30 days
- **Show status to user** — pending/processing/completed/failed
- **Email for long jobs** — if >5 min, don't make them wait
- See also: `edge-function-design` for Edge Function patterns
- See also: `realtime-cleanup` for Supabase Realtime subscription cleanup
- See also: `toast-notification-system` for job completion notifications
