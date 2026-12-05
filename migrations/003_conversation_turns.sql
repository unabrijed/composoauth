CREATE TABLE IF NOT EXISTS conversation_turns (
  id uuid PRIMARY KEY,
  idempotency_key uuid NOT NULL UNIQUE,
  owner_hash text NOT NULL,
  ip_hash text NOT NULL,
  input jsonb NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','complete','failed')),
  result jsonb,
  error text,
  usage jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL
);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS conversation_turns_created_idx ON conversation_turns (created_at);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS conversation_turns_ip_created_idx ON conversation_turns (ip_hash, created_at);
-- statement-breakpoint
CREATE OR REPLACE FUNCTION reserve_conversation_turn(
  new_id uuid, request_key uuid, request_owner text, request_ip text, request_input jsonb,
  day_limit integer, concurrent_limit integer, hour_limit integer
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE existing conversation_turns; new_job conversation_turns;
BEGIN
  PERFORM pg_advisory_xact_lock(819728313);
  SELECT * INTO existing FROM conversation_turns WHERE idempotency_key = request_key;
  IF FOUND THEN
    IF existing.input <> request_input OR existing.owner_hash <> request_owner THEN
      RETURN jsonb_build_object('error', 'idempotency_conflict');
    END IF;
    RETURN jsonb_build_object('job', to_jsonb(existing), 'reused', true);
  END IF;
  UPDATE conversation_turns SET status='failed', error='This reply was interrupted. Start an explicit new attempt to try again.'
    WHERE deadline_at <= now() AND status IN ('queued','running');
  IF (SELECT count(*) FROM conversation_turns WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= day_limit THEN
    RETURN jsonb_build_object('error','daily_limit');
  END IF;
  IF (SELECT count(*) FROM conversation_turns WHERE status IN ('queued','running')) >= concurrent_limit THEN
    RETURN jsonb_build_object('error','concurrency_limit');
  END IF;
  IF (SELECT count(*) FROM conversation_turns WHERE ip_hash=request_ip AND created_at > now() - interval '1 hour') >= hour_limit THEN
    RETURN jsonb_build_object('error','hourly_limit');
  END IF;
  INSERT INTO conversation_turns (id,idempotency_key,owner_hash,ip_hash,input,deadline_at)
    VALUES (new_id,request_key,request_owner,request_ip,request_input,now()+interval '60 seconds') RETURNING * INTO new_job;
  RETURN jsonb_build_object('job',to_jsonb(new_job),'reused',false);
END;
$$;
