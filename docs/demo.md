# Demo and release runbook

This is a runbook, not a record of a successful deployment. Record actual outcomes in `docs/validation.md` before submission.

## Explore without credits

1. Start the app with `yarn dev` and click **Demo** in the top bar. Credentials are not needed.
2. Choose GitHub, Slack, or Gmail. The scenario is fixed and labeled as a saved example.
3. Confirm the app, choose **Use this example**, select external customers, and confirm the explicitly labeled saved assumption. The original message and each answer remain in the conversation.
4. Click **Show saved research**. This is an explicitly labeled preview; **Show saved result now** skips the short delay. The guide shows the next move and every numbered step; expand a step for its requirements, instructions and evidence.
5. **Open saved guide** creates a separate conversation labeled “Walkthrough skipped.” **Restart example** starts a fresh walkthrough and keeps the previous thread in History. Neither calls a service.
6. Try “What blocks launch?”, “What can an agent do?”, and “What if the audience changes?” Suggested questions fill the composer; Send displays the corresponding saved reply. Other text gets a local explanation of demo limits.
7. Refresh to restore the demo. Exit to return to the live draft, or open another conversation from History. Share the guide to verify it points at `/guides/github`, `/guides/slack`, or `/guides/gmail`.

The public demo never calls application APIs or model services. Its checklist changes do not affect the standalone curated guides. A live research job submitted before entering demo may still finish in the background.

## Prepare the live services

Keep `OPENAI_API_KEY`, `DATABASE_URL` and `RATE_LIMIT_SALT` in `.env.local` or `.env`. Neither belongs in Git or chat. The application and CLI commands use `.env.local` ahead of `.env`; remove empty local overrides if your values are in `.env`.

From a terminal with network access, run:

```sh
yarn check:config
yarn db:migrate
yarn check:services
yarn build --webpack
yarn start
```

The migrations create research, preparation, and conversation-turn tables, indexes, and reservation functions; they are safe to rerun. Migration 003 is new and required for follow-up chat. The service checker reads the schema and OpenAI model metadata; it does not generate a guide. DNS or permission errors do not establish that a key is invalid. If the model lookup succeeds but research fails, check the API project's credits and model/web-search access.

For a database-only failure, run `yarn db:check`. The command distinguishes failure to connect from failure to inspect the schema and prints a safe error code with a suggested next step. Migration also reports whether it failed while connecting or at a specific numbered SQL statement. Copy this sanitized output when asking for help; keep `DATABASE_URL` and raw error objects private.

Use the README's Vercel steps for a public deployment. After changing hosted environment values, redeploy. The evaluator must be able to open the production guide URL without a Vercel login.

## Rehearse one unfamiliar provider

In a second terminal, substitute the provider and feature you want to investigate:

```sh
yarn smoke:live --url http://127.0.0.1:3000 --provider linear.app --confirm-domain linear.app --task "Read issues and create tasks" --audience external
```

This explicitly starts discovery, question preparation and one paid research attempt. It confirms only a candidate matching `--confirm-domain`; follow-ups are answered “Not sure” for this smoke test. It prints a submission key before sending the request, followed by a saved guide URL and a resume command. If the first response is lost, reuse the printed key with the same input using `--submission-key`. Once you have a run ID, `--resume` only reads that run and never starts another.

The command polls for a terminal result, validates guide references, rejects fixtures, re-fetches the saved guide, and opens its HTTP page without a session. It writes `artifacts/live-smoke-<run-id>.json`, including a sample of five claims and their source URLs. A partial guide can pass these structural checks; an insufficient guide cannot pass as an actionable demo. No result automatically counts as factually reviewed.

Manually read the selected sources and record:

| Claim ID | Source passage or section | Outcome | Correction or remaining uncertainty | Reviewer and date |
| --- | --- | --- | --- | --- |
| Fill after an actual run | | Supported / corrected / unconfirmed | | |

If you continue a provider registration flow, record the exact action, audience/scopes, observed result and stopping point. A signed-out portal, an entered form and a successful token exchange establish different things. Do not label the whole guide tested because one step worked.

## Present the experience

1. Explain the developer's decision: which launch gates apply, what they can do now, and where they must wait. Show that audience and actions change the path.
2. Compare the prepared guides: GitHub's organization-access dependency, Slack's commercial distribution review, and Gmail's scope-dependent verification. Open the evidence for a material claim and distinguish the editorial effort estimate from published wait stages.
3. Let the evaluator enter an unfamiliar app name or website, pick a result and confirm it with “Confirm app.” Choose actions and audience, answer any relevant follow-ups, then generate. Show the inline progress and refresh once to check recovery.
4. On completion, inspect the verdict, next action, human/agent ownership and unresolved questions. If a source cannot be confirmed, show that gap rather than treating it as a successful finding.
5. Use “Copy for my agent” to copy the structured handoff without exposing it as a page section. Separately, copy the guide URL and open it in a fresh browser context. The saved guide should be the same; checklist ticks should remain private to the original browser.
6. Ask a follow-up about the guide, inspect its evidence, and demonstrate that an uncovered question offers an explicit new research action. Live follow-ups consume model credits; they do not automatically browse.
7. Show the validation log, an actual manually checked live sample, and any corrections. State which setup actions were actually attempted.

## Remaining release checks

- Run the desktop/mobile browser cases in a permitted browser environment or through the supplied GitHub workflow. The local environment used for implementation could not launch Chrome.
- Exercise at least one real unfamiliar-provider run on the deployed URL, not just localhost.
- Inspect a live source sample by hand. Synthetic pipeline tests and model rechecks do not replace this.
- Confirm sharing without login, recovery after refresh, and a clear terminal result after an interrupted run.
- Supply the actual public URL and repository URL. Do not submit placeholders or describe the project as deployed before those links work.
