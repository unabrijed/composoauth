import { neon } from "@neondatabase/serverless";
import { readFile, readdir } from "node:fs/promises";
import { formatDatabaseError } from "../src/lib/database-diagnostics";

async function main() {
  let stage = "connecting to the database";
  try {
    if (!process.env.DATABASE_URL) {
      console.error("Set DATABASE_URL in .env.local or .env before running migrations.");
      process.exitCode = 1;
    } else {
      const connection = new URL(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);
      // Neon HTTP supports DDL; use the direct endpoint for migrations while leaving app credentials untouched.
      if (connection.hostname.endsWith(".neon.tech")) connection.hostname = connection.hostname.replace(/-pooler(?=\.)/, "");
      const sql = neon(connection.toString(), { fetchOptions: { signal: AbortSignal.timeout(30_000) } });
      await sql`SELECT 1 AS connected`;
      console.log("Database connection succeeded. Applying migration.");
      stage = "reading the migration file";
      const files = (await readdir("migrations")).filter((file) => /^\d+_.*\.sql$/.test(file)).sort();
      for (const file of files) {
        const migration = await readFile(`migrations/${file}`, "utf8");
        const statements = migration.split("-- statement-breakpoint").filter((statement) => statement.trim());
        for (const [index, statement] of statements.entries()) {
          stage = `${file}, statement ${index + 1} of ${statements.length}`;
          await sql.query(statement);
        }
        console.log(`Applied ${file}.`);
      }
      console.log("Database migration completed.");
    }
  } catch (error) {
    // Driver errors can include connection details. Do not print raw errors or request bodies.
    console.error(`Migration stopped while ${stage}.\n${formatDatabaseError(error)}\nThe migration is safe to rerun after resolving this issue.`);
    process.exitCode = 1;
  }
}
void main();
