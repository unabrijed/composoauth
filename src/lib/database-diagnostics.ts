type ErrorDetail = { code?: unknown; name?: unknown; message?: unknown; cause?: unknown; sourceError?: unknown; errors?: unknown };
type Diagnosis = { code: string; message: string; nextStep: string };

function details(error: unknown): ErrorDetail[] {
  const queue: unknown[] = [error];
  const seen = new Set<unknown>();
  const result: ErrorDetail[] = [];
  while (queue.length && result.length < 24) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    const detail = current as ErrorDetail;
    result.push(detail);
    queue.push(detail.cause, detail.sourceError, ...(Array.isArray(detail.errors) ? detail.errors.slice(0, 24) : []));
  }
  return result;
}

const networkCodes: Record<string, string> = {
  EPERM: "Network access was denied by the execution environment.",
  EACCES: "Network access was denied by the execution environment.",
  ENOTFOUND: "DNS lookup failed before authentication.",
  EAI_AGAIN: "DNS lookup temporarily failed before authentication.",
  ECONNREFUSED: "The connection was refused before a database session could be established.",
  ENETUNREACH: "The service address could not be reached.",
  ECONNRESET: "The connection was reset before the request completed.",
  ETIMEDOUT: "The connection timed out.",
  UND_ERR_CONNECT_TIMEOUT: "The connection timed out.",
  CERT_HAS_EXPIRED: "TLS certificate validation failed: the certificate has expired.",
  DEPTH_ZERO_SELF_SIGNED_CERT: "TLS certificate validation failed: an untrusted certificate was presented.",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "TLS certificate validation failed: the certificate chain could not be verified.",
  SELF_SIGNED_CERT_IN_CHAIN: "TLS certificate validation failed: an untrusted certificate was in the chain.",
};

export function networkReason(error: unknown): string | null {
  for (const detail of details(error)) {
    if (typeof detail.code === "string" && Object.hasOwn(networkCodes, detail.code)) return `[${detail.code}] ${networkCodes[detail.code]} Credential validity remains unconfirmed.`;
    if (detail.name === "TimeoutError" || detail.name === "AbortError") return "[TIMEOUT] The request did not finish before its timeout. Credential validity remains unconfirmed.";
  }
  return null;
}

const sqlStates: Record<string, Omit<Diagnosis, "code">> = {
  "28P01": { message: "Postgres rejected the database username or password.", nextStep: "Copy a fresh connection string for the intended branch, role and database from Neon Connect. Update DATABASE_URL locally; never paste it into chat." },
  "28000": { message: "The database rejected authorization.", nextStep: "Check the selected Neon role, password and project access restrictions." },
  "3D000": { message: "The database named in the connection string does not exist.", nextStep: "Select the intended database in Neon Connect and replace DATABASE_URL with that connection string." },
  "42501": { message: "The database role does not have permission for this operation.", nextStep: "Run the migration with the database owner or a role allowed to create the table, indexes and function in the public schema." },
  "25006": { message: "The database connection is read-only.", nextStep: "Use the branch's read-write endpoint when applying migrations." },
  "42P01": { message: "A required database table is missing.", nextStep: "Apply yarn db:migrate to the same database used by the app." },
  "42703": { message: "An existing table does not have a required column.", nextStep: "Check that DATABASE_URL points to this project's database. Do not delete existing tables to resolve a schema mismatch." },
  "42883": { message: "A required database function is missing or has a different signature.", nextStep: "Apply yarn db:migrate to the same database used by the app." },
  "42601": { message: "Postgres rejected the migration SQL syntax.", nextStep: "Report this code and the migration statement number so the SQL can be corrected." },
  "53300": { message: "The database's connection capacity has been reached.", nextStep: "Check active connections and endpoint health in Neon, then retry after capacity is available." },
  "57P03": { message: "The database is not ready to accept connections.", nextStep: "Check the branch endpoint's status in Neon, allow it to become ready, then retry." },
};

export function diagnoseDatabaseError(error: unknown): Diagnosis {
  const network = networkReason(error);
  if (network) return { code: "CONNECTION", message: network, nextStep: "Check connectivity, DNS or the local network restrictions. Keep TLS verification enabled." };
  const chain = details(error);
  for (const detail of chain) {
    if (typeof detail.code === "string" && Object.hasOwn(sqlStates, detail.code)) return { code: detail.code, ...sqlStates[detail.code] };
  }
  // Match known signatures without ever copying provider text, SQL, URLs or credentials into output.
  const message = chain.map((item) => typeof item.message === "string" ? item.message : "").join("\n");
  if (/password authentication failed/i.test(message)) return { code: "28P01", ...sqlStates["28P01"] };
  if (/endpoint.*(?:disabled|suspended)|project.*(?:disabled|suspended)/i.test(message)) return {
    code: "ENDPOINT_INACTIVE", message: "Neon reported that the endpoint or project is inactive.", nextStep: "Check the project's endpoint status and any displayed suspension reason in the Neon console." };
  if (/endpoint.*(?:not found|does not exist)/i.test(message)) return {
    code: "ENDPOINT_MISSING", message: "Neon could not find the endpoint named by the connection string.", nextStep: "Select an existing branch in Neon Connect and copy its current connection string into DATABASE_URL." };
  if (/unsupported startup parameter/i.test(message)) return {
    code: "UNSUPPORTED_PARAMETER", message: "The connection includes a startup parameter the endpoint does not accept.", nextStep: "Copy the serverless-driver connection string from Neon Connect. Preserve its SSL settings." };
  if (/not a valid URL|wrong URL scheme|missing user, host or database/i.test(message)) return {
    code: "CONNECTION_STRING", message: "DATABASE_URL is not a complete Postgres connection URL.", nextStep: "Use the connection URL from Neon Connect, without a surrounding psql command." };
  const http = /^Server error \(HTTP status (\d{3})\):/m.exec(message)?.[1];
  if (http && ["400", "401", "403", "404", "409", "422", "423", "429", "500", "502", "503", "504"].includes(http)) return {
    code: `HTTP_${http}`, message: "Neon's HTTP SQL endpoint rejected the request before a usable query result was returned.",
    nextStep: ["401", "403"].includes(http) ? "Check the connection string and project IP/network access restrictions in Neon." : "Check the branch endpoint and Neon service status, then retry. This response does not establish a DDL-permission problem.",
  };
  const sqlState = chain.find((item) => typeof item.code === "string" && /^(?:[0-9][0-9A-Z]|F0|HV|P0|XX)[0-9A-Z]{3}$/.test(item.code))?.code;
  if (typeof sqlState === "string") return { code: sqlState, message: "Postgres returned an error that needs further diagnosis.", nextStep: "Report this SQLSTATE and the failed stage. Credentials, SQL details and the provider's raw message remain private." };
  // Unknown codes/messages may themselves contain private values. Never print them verbatim.
  return { code: "UNCLASSIFIED", message: "The database request failed without a recognized safe error code.", nextStep: "Check the endpoint in Neon Connect and report this diagnosis plus the failed stage; keep credentials and raw error objects private." };
}

export function formatDatabaseError(error: unknown): string {
  const result = diagnoseDatabaseError(error);
  return `[${result.code}] ${result.message}\nNext: ${result.nextStep}`;
}
