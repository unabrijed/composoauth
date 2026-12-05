CREATE TABLE IF NOT EXISTS preparation_jobs (
  id uuid PRIMARY KEY,
  idempotency_key uuid NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('discovery', 'context')),
  ip_hash text NOT NULL,
  input jsonb NOT NULL,
  fallback jsonb,
  status text NOT NULL DEFAULT 'queued',
  result jsonb,
  error text,
  usage jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL
);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS preparation_jobs_created_idx ON preparation_jobs (created_at);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS preparation_jobs_ip_created_idx ON preparation_jobs (ip_hash, created_at);
-- statement-breakpoint
CREATE OR REPLACE FUNCTION reserve_preparation(
  new_id uuid, request_key uuid, request_kind text, request_ip text,
  request_input jsonb, fallback_result jsonb, seconds integer,
  day_limit integer, concurrent_limit integer, hour_limit integer
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE existing preparation_jobs; new_job preparation_jobs;
BEGIN
  PERFORM pg_advisory_xact_lock(819728312);
  SELECT * INTO existing FROM preparation_jobs WHERE idempotency_key = request_key;
  IF FOUND THEN
    IF existing.input <> request_input OR existing.kind <> request_kind THEN
      RETURN jsonb_build_object('error', 'idempotency_conflict');
    END IF;
    RETURN jsonb_build_object('job', to_jsonb(existing), 'reused', true);
  END IF;
  UPDATE preparation_jobs SET status = CASE WHEN kind = 'context' THEN 'partial' ELSE 'failed' END,
    result = fallback, error = 'Preparation timed out. You can retry this lookup.'
    WHERE deadline_at <= now() AND status IN ('queued','running');
  IF (SELECT count(*) FROM preparation_jobs WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= day_limit THEN
    RETURN jsonb_build_object('error', 'daily_limit');
  END IF;
  IF (SELECT count(*) FROM preparation_jobs WHERE status IN ('queued','running')) >= concurrent_limit THEN
    RETURN jsonb_build_object('error', 'concurrency_limit');
  END IF;
  IF (SELECT count(*) FROM preparation_jobs WHERE ip_hash = request_ip AND created_at > now() - interval '1 hour') >= hour_limit THEN
    RETURN jsonb_build_object('error', 'hourly_limit');
  END IF;
  INSERT INTO preparation_jobs (id,idempotency_key,kind,ip_hash,input,fallback,deadline_at)
    VALUES (new_id,request_key,request_kind,request_ip,request_input,fallback_result,now() + make_interval(secs => seconds)) RETURNING * INTO new_job;
  RETURN jsonb_build_object('job', to_jsonb(new_job), 'reused', false);
END;
$$;
