import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";

export function assertProductionCheckout(cwd, run = (args) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 30_000 });
  if (result.error || result.status !== 0) throw new Error("Git verification failed. Check the repository, origin access, and network before deploying. No deployment started.");
  return result.stdout.trim();
}) {
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) {
    if (process.env[name]) throw new Error(`Unset ${name} before deploying this project.`);
  }
  if (realpathSync(run(["rev-parse", "--show-toplevel"])) !== realpathSync(cwd)) {
    throw new Error("Initialize this project as its own repository before deploying; see docs/release.md.");
  }
  if (run(["symbolic-ref", "--short", "HEAD"]) !== "prod") {
    throw new Error("Production deploys require branch prod. Merge a release PR first, then use a clean prod checkout; see docs/release.md.");
  }
  if (run(["status", "--porcelain", "--untracked-files=all"])) {
    throw new Error("Production deploys require a clean working tree. Commit changes on a development branch and release through a PR.");
  }
  const head = run(["rev-parse", "HEAD"]);
  const remote = run(["ls-remote", "--exit-code", "--refs", "origin", "refs/heads/prod"]).split(/\s+/);
  if (remote.length !== 2 || remote[0] !== head || remote[1] !== "refs/heads/prod") {
    throw new Error("This checkout differs from the current remote prod. Fetch and fast-forward prod before deploying.");
  }
  return head;
}
