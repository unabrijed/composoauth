#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const repo = "unabrijed/composoauth";
const remote = `https://github.com/${repo}.git`;
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const allowedRemotes = new Set([remote, remote.slice(0, -4), `git@github.com:${repo}.git`, `ssh://git@github.com/${repo}.git`]);

function command(binary, argv, { optional = false, inherit = false, input } = {}) {
  const result = spawnSync(binary, argv, {
    cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" },
    stdio: inherit ? "inherit" : "pipe", input,
  });
  if (!optional && (result.error || result.status !== 0)) {
    // Do not echo upstream bodies, credentials, or configured remote URLs.
    throw new Error(`${binary} ${argv[0]} failed. ${inherit ? "See the terminal output above." : "Check connectivity and account permissions locally."}`);
  }
  return result;
}

function api(path, { method = "GET", body, missingOK = false } = {}) {
  const result = command("gh", ["api", `repos/${repo}${path}`, "--method", method,
    "-H", "Accept: application/vnd.github+json", ...(body ? ["--input", "-"] : [])],
  { optional: true, input: body ? JSON.stringify(body) : undefined });
  if (result.error || result.status !== 0) {
    if (missingOK && /HTTP 404/.test(result.stderr || "")) return null;
    const status = result.stderr?.match(/HTTP (\d{3})/)?.[1];
    throw new Error(`GitHub ${method} ${path || "repository"} failed${status ? ` (HTTP ${status})` : ""}. Check sign-in, connectivity, and repository administration access. Private-repository branch protection requires an eligible GitHub plan. No visibility or existing protection was changed.`);
  }
  return result.stdout.trim() ? JSON.parse(result.stdout) : null;
}

function protectedAsRequired(value) {
  return value?.required_status_checks?.strict === true
    && value.required_status_checks.contexts?.includes("check")
    && value.enforce_admins?.enabled === true
    && value.required_pull_request_reviews != null
    && value.allow_force_pushes?.enabled === false
    && value.allow_deletions?.enabled === false
    && value.required_conversation_resolution?.enabled === true;
}

try {
  if (args.some((arg) => !["--apply", "--dry-run"].includes(arg)) || args.length > 1) {
    throw new Error("Usage: yarn git:setup [--dry-run | --apply]");
  }
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) {
    if (process.env[name]) throw new Error(`Unset ${name} before running project setup.`);
  }
  console.log(`Target: ${repo}. New repositories are private. Working branch: main. Release branch: prod.`);
  console.log("The apply command creates the focused commits, pushes main, seeds prod only if absent, then requires pull requests and CI for prod.");
  if (!apply) {
    command(process.execPath, ["scripts/commit-in-parts.mjs", "--dry-run"], { inherit: true });
    console.log("No repository or remote settings changed. Apply with yarn git:setup --apply.");
    process.exit(0);
  }
  if (command("gh", ["--version"], { optional: true }).status !== 0) {
    throw new Error("Install GitHub CLI first (on macOS: brew install gh), then run gh auth login --hostname github.com --git-protocol https --web. Rerun yarn git:setup --apply.");
  }
  const identity = command("gh", ["api", "user", "--jq", ".login"], { optional: true });
  if (identity.status !== 0) throw new Error("Run gh auth login --hostname github.com --git-protocol https --web, finish browser sign-in, then retry.");
  if (identity.stdout.trim() !== "unabrijed") throw new Error("GitHub CLI is using another account. Switch to unabrijed before running this project-specific setup.");

  const location = command("git", ["rev-parse", "--show-toplevel"], { optional: true });
  if (location.status === 0) {
    if (realpathSync(location.stdout.trim()) !== root) throw new Error("This folder is inside another repository. Its Git configuration was preserved.");
    const branch = command("git", ["symbolic-ref", "--short", "HEAD"]).stdout.trim();
    if (branch !== "main") throw new Error("Switch to main before setup. This helper never commits to prod or changes your current branch.");
    for (const flags of [[], ["--push"]]) {
      const urls = command("git", ["remote", "get-url", ...flags, "--all", "origin"], { optional: true });
      if (urls.status === 0 && urls.stdout.trim().split("\n").some((url) => !allowedRemotes.has(url))) {
        throw new Error("origin points somewhere else or has multiple destinations. Existing remote configuration was preserved; inspect it locally.");
      }
    }
  }

  let repository = api("", { missingOK: true });
  if (repository && (!repository.permissions?.admin || repository.archived)) {
    throw new Error("The existing repository must be writable and administered by this account. Its settings were preserved.");
  }
  // The repository selected by the owner may already have been populated through
  // the GitHub connection while this workspace's .git directory was read-only.
  // Adopt that history only on an unborn local branch; keep every working file.
  const remoteMain = repository ? api("/branches/main", { missingOK: true }) : null;
  if (remoteMain && command("git", ["rev-parse", "--verify", "HEAD"], { optional: true }).status !== 0) {
    if (location.status !== 0) command("git", ["init", "-b", "main"], { inherit: true });
    if (command("git", ["remote", "get-url", "origin"], { optional: true }).status !== 0) {
      command("git", ["remote", "add", "origin", remote]);
    }
    if (command("git", ["diff", "--cached", "--name-only"]).stdout.trim()) {
      throw new Error("Existing staged files were preserved. Resolve staging before adopting the remote history.");
    }
    command("git", ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "fetch", "origin"], { inherit: true });
    command("git", ["reset", "--mixed", "refs/remotes/origin/main"]);
    command("git", ["branch", "--set-upstream-to=origin/main", "main"]);
    console.log("Adopted existing main history in the new local repository. Working files were kept intact.");
    if (command("git", ["status", "--porcelain", "--untracked-files=all"]).stdout.trim()) {
      throw new Error("Local files differ from the adopted remote history. Review and commit intended differences before rerunning; remote files were not overwritten.");
    }
  }
  command(process.execPath, ["scripts/commit-in-parts.mjs", "--apply"], { inherit: true });
  if (command("git", ["status", "--porcelain", "--untracked-files=all"]).stdout.trim()) {
    throw new Error("Uncommitted or unlisted files remain. Review and commit them explicitly before pushing; nothing was pushed by setup.");
  }
  if (!repository) {
    command("gh", ["repo", "create", repo, "--private", "--description", "OAuth setup and approval guides for agent builders"], { inherit: true });
    repository = api("");
  }
  if (!repository.permissions?.admin || repository.archived) throw new Error("Could not verify repository administration access. Nothing was pushed.");
  if (command("git", ["remote", "get-url", "origin"], { optional: true }).status !== 0) {
    command("git", ["remote", "add", "origin", remote]);
  }
  // Reuse gh credentials only for this push; do not rewrite global credential helpers.
  command("git", ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--set-upstream", "origin", "main"], { inherit: true });
  console.log(`Pushed main to https://github.com/${repo}.`);
  const head = command("git", ["rev-parse", "HEAD"]).stdout.trim();
  let production = api("/branches/prod", { missingOK: true });
  if (!production) {
    // POST creates only: a concurrent creator cannot have its branch overwritten.
    api("/git/refs", { method: "POST", body: { ref: "refs/heads/prod", sha: head } });
    production = api("/branches/prod");
    if (command("git", ["show-ref", "--verify", "--quiet", "refs/heads/prod"], { optional: true }).status !== 0) {
      command("git", ["branch", "prod", head]);
    }
    console.log("Created prod from the initial main commit. CI may still be running; this does not deploy the app.");
  } else {
    console.log("Existing prod preserved. Future releases must use pull requests.");
  }
  const protection = api("/branches/prod/protection", { missingOK: true });
  if (protection && !protectedAsRequired(protection)) {
    throw new Error("prod already has protection settings that differ from this policy. They were preserved. In GitHub, require PRs, strict check status, admin enforcement, and resolved conversations; disable force pushes and deletion.");
  }
  if (!protection) api("/branches/prod/protection", { method: "PUT", body: {
    required_status_checks: { strict: true, contexts: ["check"] },
    enforce_admins: true,
    required_pull_request_reviews: { required_approving_review_count: 0, dismiss_stale_reviews: true },
    restrictions: null,
    allow_force_pushes: false, allow_deletions: false,
    required_conversation_resolution: true,
  } });
  if (!protectedAsRequired(api("/branches/prod/protection"))) throw new Error("Could not verify the required prod protections. Do not treat production setup as complete.");
  console.log("Verified prod: PRs + passing check required, admins included, force-push and deletion disabled.");
  console.log("No second-person approval is required for this solo project. Existing stricter protections are preserved.");
  console.log("Vercel is not changed by this command. Complete the existing-project connection and prod Branch Tracking in docs/release.md before deploying.");
  console.log(`Repository: https://github.com/${repo}\nCI: https://github.com/${repo}/actions`);
} catch (error) {
  console.error(`Setup stopped: ${error.message}`);
  console.error("Completed steps remain in place. No history was reset or force-pushed. Resolve the reported issue, then rerun.");
  process.exitCode = 1;
}
