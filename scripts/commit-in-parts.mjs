#!/usr/bin/env node
// Run from your terminal: yarn node scripts/commit-in-parts.mjs --apply
// Without --apply, this only validates and prints the proposed commit sequence.
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
if (args.some((arg) => !["--apply", "--dry-run"].includes(arg)) || (args.includes("--apply") && args.includes("--dry-run"))) {
  console.error("Usage: yarn node scripts/commit-in-parts.mjs [--dry-run | --apply]");
  process.exit(1);
}
const apply = args.includes("--apply");

const groups = [
  ["chore: bootstrap Next.js and Yarn project configuration", [
    ".gitignore", ".env.example", "package.json", "yarn.lock", "tsconfig.json", "next-env.d.ts", "next.config.ts", "postcss.config.mjs",
  ]],
  ["feat: define OAuth scenarios and evidence validation", [
    "src/lib/schema.ts", "src/lib/context.ts", "src/lib/evidence.ts", "src/lib/guide-schema.ts", "src/lib/guide-decisions.ts",
  ]],
  ["feat: persist research and conversation jobs in Postgres", [
    "migrations/001_runs.sql", "migrations/002_preparations.sql", "migrations/003_conversation_turns.sql",
    "src/lib/config.ts", "src/lib/store.ts", "src/lib/preparation-store.ts", "src/lib/conversation-store.ts", "src/lib/database-diagnostics.ts",
  ]],
  ["feat: discover providers and prepare relevant setup questions", [
    "src/data/providers.ts", "src/lib/site-metadata.ts", "src/lib/preparation.ts",
  ]],
  ["feat: research OAuth requirements and verify source support", [
    "src/lib/research.ts", "src/lib/research-v2.ts", "src/lib/research-errors.ts",
  ]],
  ["feat: expose research APIs with request and retry safeguards", [
    "src/lib/api-request.ts", "src/lib/request-origin.ts", "src/lib/submission.ts",
    "src/app/api/discoveries/route.ts", "src/app/api/discoveries/[id]/route.ts",
    "src/app/api/provider-contexts/route.ts", "src/app/api/provider-contexts/[id]/route.ts",
    "src/app/api/runs/route.ts", "src/app/api/runs/[id]/route.ts",
  ]],
  ["feat: add reviewed GitHub Slack and Gmail guide scenarios", [
    "src/data/guides.ts", "src/data/curated-scenarios.ts",
  ]],
  ["feat: provide evidence disclosures and shareable agent handoffs", [
    "src/lib/agent-brief.ts", "src/components/evidence.tsx", "src/components/guide-actions.tsx",
  ]],
  ["feat: add guide library and research reading surfaces", [
    "src/components/brand.tsx", "src/components/page-chrome.tsx", "src/components/guide-view.tsx",
    "src/components/run-progress.tsx", "src/components/research-form.tsx", "src/app/guides/page.tsx",
    "src/app/guides/[id]/page.tsx", "src/app/method/page.tsx", "src/app/validation/route.ts",
    "src/app/error.tsx", "src/app/not-found.tsx", "src/app/icon.svg",
  ]],
  ["feat: ground conversational replies in saved guide evidence", [
    "src/lib/conversation-schema.ts", "src/lib/conversation-research.ts",
    "src/app/api/conversation-turns/route.ts", "src/app/api/conversation-turns/[id]/route.ts",
  ]],
  ["feat: preserve chat decisions drafts and reconnect identities", [
    "src/lib/conversation-state.ts", "src/lib/conversation-history.ts", "src/lib/conversation-transport.ts",
  ]],
  ["feat: add credit-free saved conversation demos", ["src/data/demo-conversations.ts"]],
  ["feat: build the single-composer conversation workspace", [
    "src/components/use-conversation.ts", "src/components/conversation.tsx", "src/app/page.tsx",
  ]],
  ["feat: organize guides into expandable actionable steps", [
    "src/lib/guide-presentation.ts", "src/components/scenario-guide-view.tsx",
  ]],
  ["style: unify the blue hero conversation and guide interfaces", [
    "src/app/globals.css", "src/components/conversation.module.css", "src/components/scenario-guide.module.css",
  ]],
  ["style: self-host Geist and configure the application layout", [
    "src/app/layout.tsx", "src/app/fonts/geist-latin.woff2", "src/app/fonts/OFL.txt", "src/app/fonts/SOURCE.md",
  ]],
  ["test: cover evidence integrity and scenario research", [
    "tests/evidence.test.ts", "tests/research.test.ts", "tests/scenario.test.ts",
  ]],
  ["test: cover persistence request safety and retry recovery", [
    "tests/database.test.ts", "tests/database-diagnostics.test.ts", "tests/flow.test.ts",
    "tests/runtime.test.ts", "tests/origin.test.ts", "tests/submission.test.ts",
  ]],
  ["test: cover conversation continuity and saved demo isolation", [
    "tests/conversation.test.ts", "tests/design-flow.test.ts",
  ]],
  ["test: add desktop mobile and CI application checks", [
    "playwright.config.ts", "tests/browser/site.spec.ts", "tests/browser/conversation.spec.ts",
    "tests/browser/live-conversation.spec.ts", ".github/workflows/checks.yml",
  ]],
  ["chore: add service checks migrations and live smoke tooling", [
    "scripts/check-config.mjs", "scripts/check-services.ts", "scripts/migrate.ts", "scripts/smoke-live.ts",
  ]],
  ["chore: configure Vercel deployment and private environment transfer", [
    "vercel.json", ".vercelignore", "scripts/deploy-vercel.mjs",
  ]],
  ["chore: restrict manual production deploys to the released commit", ["scripts/production-git.mjs", "scripts/release-policy.test.mjs"]],
  ["docs: explain setup demo operation and validation limits", [
    "README.md", "docs/demo.md", "docs/validation.md",
  ]],
  ["docs: record UI decisions and Emil design guidance", [
    "AGENTS.md", "DESIGN.md", "docs/hero-design-review.md", "docs/ui-refinement.md",
    "skills/emil-design-eng/SKILL.md", "skills/emil-design-eng/LICENSE", "skills/emil-design-eng/SOURCE.md",
  ]],
  ["chore: retain project planning guidance and skill provenance", [
    "codex-prompts/prism-plan.md", "skills/prism-plan/SKILL.md", "skills/prism-plan/LICENSE", "skills-lock.json",
  ]],
  ["chore: add explicit multipart commit tooling", ["scripts/commit-in-parts.mjs"]],
  ["chore: set up GitHub and protect production releases", ["scripts/setup-github.mjs", "docs/release.md"]],
];

function git(argv, { optional = false, inherit = false } = {}) {
  const result = spawnSync("git", argv, { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: inherit ? "inherit" : "pipe" });
  if (!optional && (result.error || result.status !== 0)) {
    throw new Error(`git ${argv[0]} failed. ${result.error?.message || result.stderr?.trim() || "See the terminal output above."}`);
  }
  return result;
}

try {
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) {
    if (process.env[name]) throw new Error(`${name} is set. Run from a normal project terminal so only this repository is affected.`);
  }
  const planned = new Set();
  const blocked = /^(?:\.git\/|\.env(?:\.|$)|\.agents\/|\.codex\/|\.aws\/|\.vercel\/|\.local\/|node_modules\/|\.next\/|artifacts\/|playwright-report\/|test-results\/)/;
  const credentialPatterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}\b/,
    /\b(?:ghp_|github_pat_)[A-Za-z0-9_]{30,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
  ];
  for (const [, files] of groups) for (const file of files) {
    if (planned.has(file)) throw new Error(`File occurs in more than one commit: ${file}`);
    if ((blocked.test(file) && file !== ".env.example") || file.endsWith(".tsbuildinfo")) throw new Error(`Private or generated path in commit plan: ${file}`);
    const absolute = resolve(root, file);
    if (!existsSync(absolute) || !lstatSync(absolute).isFile() || lstatSync(absolute).isSymbolicLink() || relative(root, realpathSync(absolute)) !== file) {
      throw new Error(`Missing, redirected, or non-file commit input: ${file}`);
    }
    if (!file.endsWith(".woff2") && credentialPatterns.some((pattern) => pattern.test(readFileSync(absolute, "utf8")))) {
      throw new Error(`Possible credential found in ${file}. Inspect locally before committing; no value was printed.`);
    }
    planned.add(file);
  }

  const location = git(["rev-parse", "--show-toplevel"], { optional: true });
  const existing = location.status === 0;
  if (existing && realpathSync(location.stdout.trim()) !== root) throw new Error("This folder is inside another repository. No parent repository will be modified.");
  if (!existing && existsSync(resolve(root, ".git"))) throw new Error("A Git entry exists but could not be read. Resolve its permissions or configuration first.");
  if (existing) {
    const staged = git(["diff", "--cached", "--name-only", "-z"]).stdout;
    if (staged) throw new Error("The index already contains staged changes. Commit or unstage them yourself first; this script preserves existing staging.");
    for (const marker of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply"]) {
      const markerPath = git(["rev-parse", "--git-path", marker]).stdout.trim();
      if (existsSync(resolve(root,markerPath))) throw new Error("Finish the current Git merge/rebase/cherry-pick before creating these commits.");
    }
  }

  console.log(`${apply ? "Creating" : "Previewing"} ${groups.length} focused commits across ${planned.size} explicitly listed files.`);
  console.log(existing ? "Using this project’s existing repository." : "The apply command will initialize this folder on branch main.");
  for (const [index, [title, files]] of groups.entries()) {
    console.log(`\n${String(index + 1).padStart(2, "0")}. ${title}`);
    files.forEach((file) => console.log(`    ${file}`));
  }
  if (!apply) {
    console.log("\nDry run complete. No Git metadata or files were changed. Apply with: yarn node scripts/commit-in-parts.mjs --apply");
    process.exit(0);
  }
  if (git(["var", "GIT_AUTHOR_IDENT"], { optional:true }).status !== 0) {
    throw new Error("Git author identity is not configured. Configure your own user.name and user.email, then rerun. No identity was invented.");
  }
  if (!existing) git(["init", "-b", "main"], { inherit:true });

  const created = [];
  for (const [title, files] of groups) {
    git(["--literal-pathspecs", "add", "--", ...files]);
    const staged = git(["diff", "--cached", "--name-only", "-z"]).stdout.split("\0").filter(Boolean);
    if (!staged.length) { console.log(`Already committed: ${title}`); continue; }
    if (staged.some((file) => !files.includes(file))) throw new Error("Unexpected staged file found. Stopping without resetting or committing it.");
    console.log(`\nCommitting: ${title}`);
    git(["commit", "-m", title], { inherit:true });
    created.push(`${git(["rev-parse", "--short", "HEAD"]).stdout.trim()} ${title}`);
  }
  console.log(`\nCreated ${created.length} commits. Nothing was pushed.`);
  created.forEach((line) => console.log(line));
  git(["status", "--short"], { inherit:true });
} catch (error) {
  console.error(`\n${error.message}`);
  if (apply) console.error("Stopped without resetting history. If a commit failed after staging, resolve that failure and commit the staged group before rerunning; already-committed groups are skipped.");
  process.exit(1);
}
