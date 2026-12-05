import test from "node:test";
import assert from "node:assert/strict";
import { neon, neonConfig } from "@neondatabase/serverless";
import { diagnoseDatabaseError, formatDatabaseError, networkReason } from "../src/lib/database-diagnostics";

const syntheticSecret = "synthetic-password-that-must-stay-private";
const syntheticUrl = `postgresql://private-role:${syntheticSecret}@ep-private.example.neon.tech/private_database`;

async function driverError(response: Response) {
  const previous = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async () => response;
  try {
    await neon(syntheticUrl)`SELECT 1`;
    throw new Error("The synthetic request should have failed");
  } catch (error) { return error; }
  finally { neonConfig.fetchFunction = previous; }
}

test("real Neon driver authentication errors become actionable without revealing the response body", async () => {
  const error = await driverError(Response.json({ code: "28P01", message: `password authentication failed for private-role: ${syntheticSecret}`, detail: syntheticUrl }, { status: 400 }));
  assert.equal(diagnoseDatabaseError(error).code, "28P01");
  assert.match(formatDatabaseError(error), /username or password/);
  assert.doesNotMatch(formatDatabaseError(error), /private-role|private_database|synthetic-password|postgresql:\/\//);
});

test("Neon HTTP errors retain the response status while withholding connection details", async () => {
  const error = await driverError(new Response(`Access denied: ${syntheticUrl}`, { status: 403 }));
  const diagnosis = diagnoseDatabaseError(error);
  assert.equal(diagnosis.code, "HTTP_403");
  assert.match(diagnosis.nextStep, /access restrictions/);
  assert.doesNotMatch(formatDatabaseError(error), /private-role|synthetic-password|private_database/);
});

test("permission and missing-database errors have distinct remedies", () => {
  assert.match(diagnoseDatabaseError({ code: "42501", message: syntheticSecret }).nextStep, /database owner/);
  assert.match(diagnoseDatabaseError({ code: "3D000", message: syntheticUrl }).nextStep, /intended database/);
  assert.match(diagnoseDatabaseError({ code: "25006" }).nextStep, /read-write endpoint/);
  assert.equal(diagnoseDatabaseError({ code: "XX000", message: syntheticSecret }).code, "XX000");
});

test("nested network failures and timeouts do not imply invalid credentials", () => {
  const error = { sourceError: { cause: { code: "ENOTFOUND", message: syntheticUrl } } };
  assert.match(networkReason(error)!, /ENOTFOUND.*before authentication/);
  assert.doesNotMatch(formatDatabaseError(error), /synthetic-password/);
  assert.match(formatDatabaseError({ sourceError: { name: "TimeoutError", message: syntheticSecret } }), /TIMEOUT/);
});

test("unknown and cyclic errors cannot leak arbitrary fields into the diagnostic", () => {
  const error: { code: string; message: string; cause?: unknown } = { code: syntheticSecret, message: syntheticUrl };
  error.cause = error;
  assert.equal(diagnoseDatabaseError(error).code, "UNCLASSIFIED");
  assert.doesNotMatch(formatDatabaseError(error), /synthetic-password|private-role|private_database/);
  assert.equal(diagnoseDatabaseError(new Error(`endpoint private-endpoint is disabled ${syntheticSecret}`)).code, "ENDPOINT_INACTIVE");
});
