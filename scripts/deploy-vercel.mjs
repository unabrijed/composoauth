import { spawn } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertProductionCheckout } from "./production-git.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const required = ["OPENAI_API_KEY", "DATABASE_URL", "RATE_LIMIT_SALT"];
const defaults = {
  OPENAI_MODEL: "gpt-5.4-mini",
  GENERATION_ENABLED: "true",
  DAILY_RUN_LIMIT: "30",
  CONCURRENT_RUN_LIMIT: "2",
  HOURLY_IP_LIMIT: "5",
  PREPARATION_DAILY_LIMIT: "60",
  PREPARATION_CONCURRENT_LIMIT: "2",
  PREPARATION_HOURLY_IP_LIMIT: "10",
  CHAT_DAILY_LIMIT: "100",
  CHAT_CONCURRENT_LIMIT: "2",
  CHAT_HOURLY_IP_LIMIT: "20",
};

async function main() {
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Error(`Configure ${missing.join(", ")} in .env.local first. Values must stay local.`);
  const settings = Object.fromEntries(required.map((name) => [name, process.env[name]]));
  for (const [name, fallback] of Object.entries(defaults)) settings[name] = process.env[name] || fallback;
  settings.MOCK_RESEARCH = "false";

  // Never transfer unrelated local variables or the migration-only database URL.
  console.log(`Production settings ready: ${Object.keys(settings).join(", ")}. Values stay private.`);
  await access(join(root, ".vercelignore"));
  if (process.argv.includes("--check")) {
    console.log("Local deployment configuration passed. No Vercel request or deployment was made.");
    return;
  }

  const commit = assertProductionCheckout(root);
  console.log(`Verified clean prod checkout at ${commit.slice(0, 12)}, matching remote prod.`);

  try {
    // Any HTTP response proves reachability; auth is handled by the Vercel CLI.
    const response = await fetch("https://api.vercel.com/v2/user", { signal: AbortSignal.timeout(12_000) });
    await response.body?.cancel();
  } catch (error) {
    const code = error?.cause?.code || error?.name || "network error";
    throw new Error(`Cannot reach api.vercel.com (${code}). No deployment started. Run yarn deploy:vercel in a terminal with network access.`);
  }

  let command;
  for (const directory of (process.env.PATH || "").split(delimiter)) {
    const candidate = join(directory, process.platform === "win32" ? "vercel.cmd" : "vercel");
    try { await access(candidate, constants.X_OK); command = candidate; break; } catch { /* Try next PATH entry. */ }
  }
  // CLI bootstrap only; dependencies and the application build still use Yarn.
  const prefix = command ? [] : ["--yes", "vercel@58.1.0"];
  command ||= process.platform === "win32" ? "npx.cmd" : "npx";
  const childEnv = { ...process.env, VERCEL_TELEMETRY_DISABLED: "1", NO_UPDATE_NOTIFIER: "1" };
  for (const name of [...Object.keys(settings), "DATABASE_URL_UNPOOLED"]) delete childEnv[name];
  delete childEnv.VERCEL_PROJECT_ID;
  delete childEnv.VERCEL_ORG_ID;

  function run(args, secret) {
    return new Promise((resolve, reject) => {
      // Secrets travel through stdin, never command arguments or console output.
      const child = spawn(command, [...prefix, ...args], {
        cwd: root, env: childEnv,
        stdio: secret === undefined ? "inherit" : ["pipe", "ignore", "ignore"],
      });
      child.once("error", () => reject(new Error("Could not start the Vercel CLI. Install it or check that npx is available.")));
      child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(
        secret === undefined
          ? args[0] === "deploy"
            ? "Vercel CLI did not confirm completion. If an Inspect URL was printed, check that deployment's status before retrying: its remote build may still finish."
            : `Vercel ${args[0]} failed. Resolve the CLI error above, then rerun yarn deploy:vercel.`
          : `Could not save ${args[2]} to Vercel. Check project permissions and CLI sign-in, then rerun. Secret-command output was withheld.`,
      )));
      if (secret !== undefined) {
        child.stdin.on("error", () => {}); // The exit handler reports early CLI failures.
        child.stdin.end(secret);
      }
    });
  }

  let linked;
  try { linked = JSON.parse(await readFile(join(root, ".vercel/project.json"), "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw new Error("The local Vercel project link is invalid. Repair .vercel/project.json before deploying."); }
  if (!linked) {
    console.log("Choose your Vercel scope and create/link this app's project. Do not select an unrelated project.");
    await run(["link"]);
    linked = JSON.parse(await readFile(join(root, ".vercel/project.json"), "utf8"));
  }
  if (!linked?.projectId || !linked?.orgId) throw new Error("Vercel did not save a usable project link. Run vercel link, then retry.");
  // Pin every subsequent command to this workspace's project, even if shell IDs differ.
  childEnv.VERCEL_PROJECT_ID = linked.projectId;
  childEnv.VERCEL_ORG_ID = linked.orgId;
  console.log(`Deploying linked project ${linked.projectName || linked.projectId}. Updating only the listed production settings.`);
  for (const [name, value] of Object.entries(settings)) {
    await run(["env", "add", name, "production", "--sensitive", "--force", "--yes"], value);
    console.log(`Saved ${name}.`);
  }
  await run(["deploy", "--prod", "--yes"]);
  console.log("Vercel deployment completed. Use the production URL printed above to test the app.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
