# Git and production releases

The intended flow is `main` (development) → pull request → `prod` (production). Keep small commits and use merge commits when releasing so their history survives. GitHub branch protection and Vercel branch tracking are remote settings; this file alone does not enforce them.

## First setup

From the project root, install [GitHub CLI](https://cli.github.com/) if missing (`brew install gh` on macOS), then sign in as `unabrijed`:

```sh
gh auth login --hostname github.com --git-protocol https --web
yarn git:setup --apply
```

The selected repository is [unabrijed/composoauth](https://github.com/unabrijed/composoauth), which the owner created as public. The helper preserves that visibility. It initializes Git on `main` if needed, creates the explicitly listed focused commits, pushes `main`, and seeds `prod` only if it does not exist. If the remote already has commits and the local branch has none, it fetches and adopts `origin/main` using a mixed reset that keeps working files intact. It refuses to do this with staged files or an existing local commit. New repositories are private only when the target does not already exist. It never force-pushes, rewrites existing history, changes repository visibility, replaces another remote, or weakens existing protection. A rerun can finish partially completed setup.

For `prod`, the helper requires a pull request, an up-to-date passing `check` CI job, and resolved conversations. It applies the rules to administrators and disables force pushes/deletion. No second-person approval is required because this is a solo project. The initial branch seed precedes protection and may still have CI running: wait for the first successful run before deploying.

[Private-repository branch protection requires GitHub Pro, Team, or Enterprise](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). If GitHub rejects protection, the repository/branches may already exist but `prod` is **not yet protected**. The script stops and leaves the repository private. Do not publish the repository merely to bypass this restriction without deciding to make the code public.

## Connect the existing Vercel project

Keep the existing `unabrijed-projects/composoauth` project and its production environment variables. In [its Git settings](https://vercel.com/unabrijed-projects/composoauth/settings/git), connect `unabrijed/composoauth`. Grant the Vercel GitHub installation access to that repository if needed. Do not create another Vercel project.

Then open **Settings → Environments → Production → Branch Tracking**, set the branch to `prod`, and save. Verify this before pushing more work; Vercel normally selects `main` on a new connection. [Vercel branch tracking documentation](https://vercel.com/docs/git#production-branch).

After the initial CI run succeeds, deploy `prod` through the existing project's dashboard or the local helper. The helper checks for a clean `prod` checkout whose commit matches the current remote `prod` before transferring environment settings:

```sh
git fetch origin
git switch prod
git merge --ff-only origin/prod
yarn deploy:vercel
git switch main
```

The Git branch rules do not restrict someone using Vercel's dashboard or a separate direct CLI command. Keep those manual production permissions limited to the project owner. Confirm the deployment's source branch/commit and Ready status in Vercel.

## Later releases

Commit related changes separately on `main` (or a feature branch). Bring the last production merge back into `main` before opening the next release:

```sh
git switch main
git fetch origin
git merge origin/prod
git push origin main
gh pr create --base prod --head main --title "Release: describe the change" --body "Describe the behavior and validation."
```

Wait for required checks and inspect the preview, then merge the PR with a merge commit. Once Vercel's connection and branch tracking are set, merging into `prod` triggers a production deployment. Use the saved demo for UI checks without API credits.

## Local setup status

This session could read files but could not create `.git` (`Operation not permitted`). The GitHub connection can publish commits remotely, but local Git setup, branch protection, and Vercel branch tracking require separate verification. The helper was checked locally with simulated CLI responses; remote success must be confirmed by its real output and GitHub/Vercel. `.git` is normally hidden in the file explorer; your editor's Source Control panel shows the repository once initialization succeeds.
