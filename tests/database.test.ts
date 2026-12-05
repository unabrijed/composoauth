import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Postgres reservation atomically enforces idempotency, caps and expiry", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../migrations/001_runs.sql", import.meta.url), "utf8"));
    type Result = { error?: string; reused?: boolean; run?: { id: string; status: string } };
    async function reserve(options: { key?: string; ip?: string; input?: string; day?: number; concurrent?: number; hour?: number } = {}) {
      const result = await db.query<{ result: Result }>("SELECT reserve_research_run($1::uuid,$2::uuid,$3,$4::jsonb,$5,$6,$7) AS result",
        [randomUUID(), options.key || randomUUID(), options.ip || "ip-a", options.input || '{"provider":"Slack"}', options.day || 30, options.concurrent || 2, options.hour || 5]);
      return result.rows[0].result;
    }
    const key = randomUUID();
    const first = await reserve({ key });
    assert.ok(first.run?.id);
    const duplicate = await reserve({ key });
    assert.equal(duplicate.reused, true);
    assert.equal(duplicate.run?.id, first.run?.id);
    assert.equal((await reserve({ key, input: '{"provider":"Gmail"}' })).error, "idempotency_conflict");
    const racing = await Promise.all([reserve(), reserve()]);
    assert.equal(racing.filter((result) => result.run).length, 1);
    assert.equal(racing.filter((result) => result.error === "concurrency_limit").length, 1);
    await db.exec("UPDATE research_runs SET status='failed'");
    assert.equal((await reserve({ hour: 2 })).error, "hourly_limit");
    assert.equal((await reserve({ ip: "ip-b", day: 2 })).error, "daily_limit");
    const third = await reserve({ ip: "ip-b" });
    assert.ok(third.run?.id);
    await db.query("UPDATE research_runs SET deadline_at=now()-interval '1 second' WHERE id=$1::uuid", [third.run!.id]);
    assert.ok((await reserve({ ip: "ip-c", concurrent: 1 })).run);
    const expired = await db.query<{ status: string }>("SELECT status FROM research_runs WHERE id=$1::uuid", [third.run!.id]);
    assert.equal(expired.rows[0].status, "timed_out");
    const lateWrite = await db.query("UPDATE research_runs SET status='complete' WHERE id=$1::uuid AND status IN ('queued','researching','checking','formatting') AND deadline_at>now() RETURNING id", [third.run!.id]);
    assert.equal(lateWrite.rows.length, 0);
  } finally { await db.close(); }
});

test("preparation migration reruns safely, deduplicates, enforces caps and expires to a usable fallback", async () => {
  const db = new PGlite();
  try {
    const migration = await readFile(new URL("../migrations/002_preparations.sql", import.meta.url), "utf8");
    await db.exec(migration); await db.exec(migration);
    type Result = { error?: string; reused?: boolean; job?: { id: string; status: string; result: unknown } };
    const fallback = { version: 1, provider: { name: "Synthetic" }, actions: [], questions: [], limitations: ["Preparation interrupted"], sources: [], tailored: false };
    const reserve = async (options: { key?: string; kind?: string; input?: string; day?: number; concurrent?: number; hour?: number; ip?: string } = {}) => {
      const result = await db.query<{ result: Result }>("SELECT reserve_preparation($1::uuid,$2::uuid,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10) AS result",
        [randomUUID(), options.key || randomUUID(), options.kind || "context", options.ip || "ip", options.input || '{"candidateId":"example"}', JSON.stringify(fallback), 60, options.day || 60, options.concurrent || 2, options.hour || 10]);
      return result.rows[0].result;
    };
    const key = randomUUID(); const first = await reserve({ key });
    assert.equal((await reserve({ key })).job?.id, first.job?.id);
    assert.equal((await reserve({ key, kind: "discovery" })).error, "idempotency_conflict");
    assert.equal((await reserve({ key, input: '{"candidateId":"tampered"}' })).error, "idempotency_conflict");
    const racing = await Promise.all([reserve(), reserve()]);
    assert.equal(racing.filter((result) => result.job).length, 1);
    assert.equal(racing.filter((result) => result.error === "concurrency_limit").length, 1);
    await db.exec("UPDATE preparation_jobs SET deadline_at=now()-interval '1 second'");
    assert.equal((await reserve({ hour: 2 })).error, "hourly_limit");
    assert.equal((await reserve({ ip: "other", day: 2 })).error, "daily_limit");
    const expired = await db.query<{ status: string; result: unknown }>("SELECT status,result FROM preparation_jobs WHERE id=$1::uuid", [first.job!.id]);
    assert.equal(expired.rows[0].status, "partial");
    assert.deepEqual(expired.rows[0].result, fallback);
    const late = await db.query("UPDATE preparation_jobs SET status='complete' WHERE id=$1::uuid AND status IN ('queued','running') AND deadline_at>now() RETURNING id", [first.job!.id]);
    assert.equal(late.rows.length, 0);
  } finally { await db.close(); }
});
