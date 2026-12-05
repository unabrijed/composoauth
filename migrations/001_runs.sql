CREATE TABLE IF NOT EXISTS research_runs (
  id uuid PRIMARY KEY,
  idempotency_key uuid NOT NULL UNIQUE,
  ip_hash text NOT NULL,
  input jsonb NOT NULL,
  status text NOT NULL,
  stage_message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL,
  guide jsonb,
  candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  error text,
  discovered_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  usage jsonb NOT NULL DEFAULT '{}'::jsonb
);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS research_runs_created_idx ON research_runs (created_at);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS research_runs_ip_created_idx ON research_runs (ip_hash, created_at);
-- statement-breakpoint
CREATE OR REPLACE FUNCTION reserve_research_run(
  new_id uuid, request_key uuid, request_ip text, request_input jsonb,
  day_limit integer, concurrent_limit integer, hour_limit integer
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE existing research_runs; new_run research_runs;
BEGIN
  PERFORM pg_advisory_xact_lock(819728311);
  SELECT * INTO existing FROM research_runs WHERE idempotency_key = request_key;
  IF FOUND THEN
    IF existing.input <> request_input THEN
      RETURN jsonb_build_object('error', 'idempotency_conflict');
    END IF;
    RETURN jsonb_build_object('run', to_jsonb(existing), 'reused', true);
  END IF;
  UPDATE research_runs SET status = 'timed_out', stage_message = 'Research was interrupted. You can start a new attempt.', error = 'The research deadline passed.'
    WHERE deadline_at <= now() AND status IN ('queued','researching','checking','formatting');
  IF (SELECT count(*) FROM research_runs WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= day_limit THEN
    RETURN jsonb_build_object('error', 'daily_limit');
  END IF;
  IF (SELECT count(*) FROM research_runs WHERE status IN ('queued','researching','checking','formatting')) >= concurrent_limit THEN
    RETURN jsonb_build_object('error', 'concurrency_limit');
  END IF;
  IF (SELECT count(*) FROM research_runs WHERE ip_hash = request_ip AND created_at > now() - interval '1 hour') >= hour_limit THEN
    RETURN jsonb_build_object('error', 'hourly_limit');
  END IF;
  INSERT INTO research_runs (id,idempotency_key,ip_hash,input,status,stage_message,deadline_at)
    VALUES (new_id,request_key,request_ip,request_input,'queued','Your research is queued.',now() + interval '240 seconds') RETURNING * INTO new_run;
  RETURN jsonb_build_object('run', to_jsonb(new_run), 'reused', false);
END;
$$;
