# Guidance validation and setup-attempt log

Checked on **2026-12-05**. This is a source audit performed by a development-time research agent, using public provider documentation and read-only visits to registration entry points. It is not a human review, a measurement of the live generator's accuracy, or a completed OAuth integration test.

## GitHub CI verification (2026-12-06 local time)

[Application checks run 3](https://github.com/unabrijed/composoauth/actions/runs/47558179161) passed on commit `e68e93bb945731771266ece9aed56fc81f15ea9a` (December 5 UTC). Type-checking, all 74 unit/integration tests, all 4 release-policy tests, and `yarn build` passed. Chromium browser tests passed **32 desktop/mobile cases**; **4 live-flow cases were skipped** because generation was not configured. Saved-demo tests blocked application API requests and verified that none were made. No paid model calls were used.

The first CI run caught two overly broad test selectors (history deletion buttons and a separate route status announcement also matched), plus a real startup race that could discard typing before history restoration. The composer and starter prompts now wait for restoration, and the tests target the intended controls. The corrected run passed the draft-preservation case on desktop and mobile. These checks do not establish live provider-research accuracy, physical-device keyboard behavior, or a successful Vercel deployment.

## UI refinement and local checks (2026-12-05)

The live experience now uses one bottom composer, persistent answer records, and a numbered guide with expandable steps and contextual requirements. The saved demo uses the same presentation; restart and direct-guide shortcuts preserve previous conversations. See [UI refinement](ui-refinement.md) for the implementation decisions.

- `yarn test`: **74 passed, 0 failed** (exit 0). New tests cover draft modes, old-history restoration, stale proposal protection, immutable answer records, demo continuity, and preservation of guide uncertainty.
- `yarn typecheck`: passed (exit 0).
- `yarn build --webpack`: passed (exit 0); compiled in 1823ms and generated all 10 static pages reported by Next.
- `yarn test:browser --list`: **36 cases**, across desktop and mobile. These include intercepted live-flow requests and zero-API demo assertions.
- `yarn test:browser --project=desktop --workers=1` stopped before assertions because the local server could not bind `127.0.0.1:3000` (`listen EPERM`). A separate start on port 3100 failed with the same permission error. The later CI run above exercised browser interactions; visual approval, screenshots and physical-device keyboard behavior remain unverified.
- One redirected test invocation was blocked before tests by the tsx IPC pipe (`listen EPERM`); rerunning the normal `yarn test` command passed all 74 tests.
- No new live application-model calls, database migrations, deployment, or credential changes were made for this UI pass.

The following sections preserve earlier implementation and provider-evidence history.

## Scenario-flow revision (2026-12-05)

The app now confirms provider identity before preparing use-case questions. The stored scenario, requirement applicability, checked instruction wording, and agent handoff all use the same finalized records. Older shared guides retain their original format and explicitly say that answer-specific explanations were not recorded.

### Verification for this revision

- `yarn test`: **51 tests passed**, including the new scenario checks and an isolated discovery → confirmation → guide persistence test. The latter uses explicit synthetic local QA data, not live provider research.
- `yarn typecheck`: passed.
- `yarn build --webpack`: passed; the route report includes discovery, provider contexts, research runs, and guides.
- The real preparation SQL was executed twice in embedded Postgres (PGlite), then exercised for request deduplication, conflicting input, concurrency/rate caps, timeout fallback, and rejection of late writes.
- The author confirmed running `yarn db:migrate` and `yarn db:check` after this change. This session could not independently reach Neon: DNS returned `ENOTFOUND` before authentication. No credential validity conclusion is inferred from that failure.
- `yarn start --port 3107` could not bind the server (`listen EPERM`). The targeted Playwright confirmation test could not launch Chrome (`SIGABRT` / `EPERM`) and failed before executing browser assertions. Browser layout, the revised live OpenAI flow, its latency/cost, and deployment remain unverified here.
- The author reported the earlier generator working before this revision. That is distinct from a successful live run of this revised pipeline.

### Reopened source sample and corrections

| Item | Evidence inspected | Result / change |
| --- | --- | --- |
| GitHub registration belongs to the developer's app, while organization access is a separate question | [Creating an OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app), ownership and registration steps | Registration remains required for the fixed own-app example. Customer organization applicability remains unknown rather than universally mandatory. The already-selected OAuth app type is no longer repeated as the first decision. |
| Slack's development workspace is different from customer distribution | [App lifecycle and distribution](https://docs.slack.dev/app-management/distribution/), undistributed and unlisted sections | The curated example explicitly selects new commercial customer installations and history reading. Its explanation connects that scenario to external installation and Marketplace preparation rather than treating all Slack use as commercial distribution. |
| Gmail inbox reading is different from send-only access | [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), sensitive/restricted tables | The selected reading task drives restricted-scope guidance. The next action maps that feature to scopes instead of asking the user to re-decide whether they need inbox reading. Actual assessment applicability remains a named unresolved condition. |

These are documentation checks by the development-time agent, not authenticated setup tests or an evaluation of an actual new live-generated guide. The two broader corrections are independently covered by synthetic regression tests: a real citation does not prove applicability, and a later formatting model must not turn checked conditional advice into a mandatory instruction. New guides check final wording and render it without another model rewrite.

The sections below retain the earlier source audit and runtime history; the latest UI refinement section records the current software verification status.

## Coverage and evidence rules

- **15 material claims checked:** five each for GitHub, Slack and Gmail. These are the requirements selected for the initial guide library, not an exhaustive audit of every sentence or future generated guide.
- **Two public registration entry points attempted:** GitHub and Slack. Slack's public page exposed a sign-in prerequisite. GitHub's registration page could not be retrieved by the browsing tool.
- **No authenticated setup, app creation, token exchange, token refresh, provider approval, or end-to-end OAuth flow was tested.** No accounts were created, messages sent, or credentials accessed during this audit.
- **Sourced** means the linked primary document supports the stated claim and its conditions. **Observed** is limited to the exact public-page behavior recorded below. **Uncertain** means a required fact was not established. An observation about a login prerequisite does not make an entire setup guide tested.
- Hands-on effort is not measured here. Any product estimate must remain explicitly labeled an estimate. Published review durations apply to their named stage and are not launch guarantees.

All sources below were reopened on the check date. The browsing service may return a cached/indexed representation; these checks do not establish a provider's account-specific dashboard state. The tables paraphrase the relevant passages and identify the section to inspect.

## Public setup attempts

### A1 — GitHub OAuth app registration

**Goal:** inspect the registration form and identify the required setup information without creating an app.

1. Opened [GitHub's registration instructions](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app). The document supplied the settings path and registration fields.
2. Attempted to open [the new OAuth app page](https://github.com/settings/applications/new) with the text browsing tool.
3. The tool returned an internal retrieval error and reported that the URL was not accessible through that tool. It returned no registration or login page content.

**Result:** documentation inspected; interactive registration not observed. This is a **tool limitation**, not evidence that GitHub displayed a login gate, rejected an account, or blocked registration. No field was filled or submitted.

**Effect on the guide:** registration steps remain sourced. Do not mark the form, account eligibility, completion time, or successful registration as tested. A developer still needs to open the portal in an authenticated browser and record the actual outcome.

### A2 — Slack app dashboard

**Goal:** inspect the app creation entry point without signing in or creating an app.

1. Opened [Slack's app dashboard](https://api.slack.com/apps) with the text browsing tool.
2. The returned public page was titled `Your Apps` and stated: “You'll need to sign in to your Slack account to create an application.”
3. Stopped at this explicit prerequisite. No authenticated session, workspace selector, creation form, installation, or review form was accessed.

**Result:** the public page's sign-in prerequisite was **observed**. This establishes only what the signed-out entry page says; it does not establish that a particular workspace permits app creation.

**Effect on the guide:** the user must supply their own authorized Slack session/workspace to continue. Registration, workspace permissions, OAuth configuration and Marketplace submission remain sourced or untested.

**Additional retrieval limitation:** attempts to open the older `/authentication/oauth-v2/` documentation path and the current [OAuth installation guide](https://docs.slack.dev/authentication/installing-with-oauth/) did not return page content through this tool. Search discovery of the current URL was not treated as an authenticated setup attempt or sufficient evidence for detailed redirect-matching instructions.

## Five GitHub claims checked

| ID | Claim and applicable conditions | Evidence and outcome |
| --- | --- | --- |
| GH1 | The documented registration flow supports a personal account or an organization for which the developer has administrative access; it asks for an app name, homepage and callback URL. | **Sourced.** [Creating an OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app), opening paragraph and registration steps. The live form was not observed in A1. |
| GH2 | Registering an app does not guarantee access to organization resources: an organization owner may need to approve the OAuth app. | **Sourced.** [Requesting organization approval](https://docs.github.com/en/account-and-profile/how-tos/organization-membership/requesting-organization-approval-for-oauth-apps), prerequisites and request steps. Customer-admin approval is distinct from provider registration. |
| GH3 | A GitHub App is a relevant alternative for repository automation because it supports fine-grained permissions and can act independently of a user; an OAuth app acts on behalf of a user. | **Sourced.** [Authorizing OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps), introductory note. This does not establish that switching app types is transparent. |
| GH4 | Classic OAuth `repo` access is broad, including read/write access to private repositories; scopes do not grant permissions beyond those the authorizing user already has. | **Sourced.** [Scopes for OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps), introduction and available-scopes table. The guide must not call `repo` a read-only permission. |
| GH5 | Current registration documentation permits up to ten callback URLs and says expiring user access tokens are enabled by default. | **Sourced.** [Creating an OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app), callback and token-expiry steps. Do not repeat older one-callback or universally non-expiring-token assumptions. |

**Still untested:** account eligibility, actual form behavior, client-secret creation, callback execution, scope consent, organization approval, token lifetimes in a real connection, and elapsed setup effort. The documented registration workflow alone does not justify “nothing can block GitHub.”

## Five Slack claims checked

| ID | Claim and applicable conditions | Evidence and outcome |
| --- | --- | --- |
| SL1 | The public app-dashboard page requires sign-in before app creation. | **Observed public-page statement** in A2 and [Slack's app dashboard](https://api.slack.com/apps). No claim about authenticated workspace permissions was tested. |
| SL2 | The affected commercially distributed non-Marketplace apps have a one-request-per-minute limit on each of `conversations.history` and `conversations.replies`, with a maximum of fifteen objects per request. Internal customer-built apps and existing installations have the exceptions described in the current changelog. | **Sourced.** [Non-Marketplace rate-limit changes](https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps/), scope of changes and method-specific bullets. This is not a limit on every Slack API method or every unlisted app. |
| SL3 | The Marketplace submission prerequisite is ten active workspace installations, and the installation count must remain at least ten during review. | **Sourced.** [Updated installation requirement](https://docs.slack.dev/changelog/2026/09/01/slack-marketplace-install-requirement/) and [review prerequisites](https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide/). The changelog describes a July 2026 effective change. The review guide defines an active workspace using a 28-day window and describes an exception for qualifying Discovery API partners. |
| SL4 | Slack publishes separate estimates: preliminary feedback up to ten business days; functional review up to ten weeks for a new submission and six weeks for a published app's changes. These vary with volume and feedback cycles. | **Sourced.** [Marketplace review process](https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide/), submission timeline. These stages must not be presented as a guaranteed total approval time. |
| SL5 | A new Marketplace submission needs a demonstration video covering the install/OAuth flow, setup, working features and uninstallation; reviewers also need usable access to the submitted service. | **Sourced.** [Marketplace review process](https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide/), help-us-review and demo sections. A drafted video script is not a completed demonstration. |

**Still untested:** app creation, workspace-admin restrictions, bot/user scope configuration, redirect behavior, installation into another workspace, rate-limit behavior on real tokens, the submission form, and any approval timeline. Rate-limit documentation is not blanket permission for commercial distribution outside the Marketplace.

## Five Gmail claims checked

| ID | Claim and applicable conditions | Evidence and outcome |
| --- | --- | --- |
| GM1 | `gmail.send` is sensitive, while `gmail.readonly`, `gmail.modify` and `gmail.compose` are restricted. | **Sourced.** [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), sensitive/restricted tables. “Send-only” and “read inbox” must not receive the same review verdict automatically. |
| GM2 | External apps in Testing have a hundred-test-user limit and seven-day authorizations, including refresh tokens issued for offline access; identity-only scope requests have an exception. | **Sourced.** [Manage App Audience](https://support.google.com/cloud/answer/15549945?hl=en), Testing section. This does not describe every Google app or every token. |
| GM3 | Personal mode is limited to the creator's account and is exempt from app verification and seven-day test-token expiry. Internal mode is limited to the parent organization and can still be subject to administrator controls. | **Sourced.** [Manage App Audience](https://support.google.com/cloud/answer/15549945?hl=en), user-type sections. Personal mode is a one-time selection and is not a migration path for an existing External project. |
| GM4 | Where no applicable exception applies, restricted-scope data accessed through or stored/transmitted on servers requires a security assessment; maintaining verified restricted scopes includes reassessment at least every twelve months after the assessment letter's approval. | **Sourced.** [Restricted-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification), exceptions and security-assessment sections. Do not imply every Gmail integration requires an audit. |
| GM5 | Google's published expected completion times distinguish brand verification (two to three business days), sensitive-scope verification (ten business days) and restricted-scope verification (six weeks). | **Sourced.** [Verification FAQ](https://support.google.com/cloud/answer/13463817?hl=en), verification-types table. These are stage expectations, not measured project effort, a guaranteed end date, or an independently measured assessor timeline. |

**Still untested:** Cloud project creation, consent configuration, API enablement, actual scope consent, domain verification, Personal-mode availability in a particular account, assessment applicability to a concrete architecture, assessor fees, form submission and token refresh. No Gmail console setup was attempted during this audit.

## Corrections and learning log

These entries distinguish **the user's initial proposal** from later research findings. They are not errors produced by a live pipeline: no live-generation run is being evaluated in this document.

| Origin | Original or tempting claim | Corrected guidance | What caught it |
| --- | --- | --- | --- |
| Initial proposal | GitHub is an easy baseline with nothing to approve. | Self-serve registration still leaves possible customer-organization approval; setup duration has not been measured. | GH2; separate provider registration from customer-admin consent. |
| Initial proposal | A commercially distributed non-Marketplace Slack app gets one history/thread read per minute. | Apply the limits to each named method and the affected app/install cohorts, preserving the internal-app and existing-installation exceptions. | SL2; read the applicability text, not only the headline numbers. |
| Initial proposal | Google Testing limits and seven-day expiry describe the general Google path. | State External/Testing explicitly; preserve identity-only exceptions and separate Personal/Internal audiences. | GM2–GM3; inspect the whole audience page. |
| Initial proposal | Gmail requires an annual assessment for certain scopes. | Specify restricted data, server handling and applicable exceptions before concluding that an assessment applies. | GM1 and GM4; combine the scope table with the assessment rules. |
| Earlier secondary research, not the initial proposal | Five active Slack workspaces are enough to submit. | The current prerequisite is ten, maintained through review. | SL3; reopen primary documentation and the dated change notice instead of relying on older summaries. |
| Potential inference from our attempt, rejected | GitHub registration failed because sign-in was required. | The browsing tool failed to retrieve the page; the page's actual behavior is unknown. | A1; distinguish a tool error from provider evidence. |
| Potential inference from a source, rejected | A provider's published review time is the developer's launch date. | Separate preparation, prerequisites, review stages and response cycles; keep uncertainty visible. | SL4 and GM5; check what each duration measures. |

## What remains to validate before submission

1. Have the author inspect a sample of the cited source passages. This development-time agent review does not substitute for a claimed human check.
2. If authorized authenticated accounts are available, continue at least one registration flow and record the actual outcome with sanitized evidence. Keep the present limitations visible if that is not practical.
3. Run the deployed live generator on unfamiliar providers and compare its output to primary sources. Record actual corrected outputs separately from the proposal corrections above.
4. Check persistence/share links, timeout recovery, evidence labels and credential handling in the deployed application. This research log does not certify those implementation behaviors.

No unsupported success rate is inferred from this selected sample. Fifteen supported claims do not prove that all seed content, every scenario, or future generated guidance is accurate.

## Implementation verification — December 5, 2026

The checked claims were reconciled with `src/data/guides.ts`. The three examples contain 29 claim records and 18 primary-source records. GitHub preserves the unresolved disagreement about default token expiry rather than choosing a default. Slack preserves the applicable rate-limit cohorts and separate review stages. Gmail's timing card was updated from an unknown total to Google's documented stage expectations, while keeping the end-to-end launch date unknown. The verification FAQ was reopened for that update.

| Check | Result and limit |
| --- | --- |
| Yarn installation | Yarn Classic 1.22.22 is pinned. `yarn install --frozen-lockfile --non-interactive` passed with the new `yarn.lock`. Direct dependency versions are unchanged. |
| TypeScript | `yarn typecheck` passed; the final production build also completed TypeScript checking. |
| Automated tests | `yarn test`: 38 passed, zero failed. Includes actual Postgres migration/reservation SQL in PGlite, evidence integrity, the real research orchestrator through a simulated OpenAI HTTP transport, submission retries across refresh, browser fetch receiver compatibility, origin validation through the actual POST handler, safe database diagnostics through the installed Neon driver, OpenAI quota/rate-limit classification and privacy, output-schema serialization and explicit local-fixture persistence. |
| Production build | The requested `npm run build` passed with Turbopack: `Compiled successfully in 1324ms`, TypeScript completed, and all six static pages were generated. `yarn build --webpack` also passed earlier. An earlier `yarn build` attempt encountered a sandbox denial of Turbopack's internal port binding. Yarn remains the project package manager. |
| Database behavior | The author's terminal output confirms `Database migration completed.` followed by `Database: connected and the required schema is present.` Embedded Postgres separately exercised duplicate request IDs, input conflicts, limits, expiry and terminal-write protection. A complete live generation persisted to Neon remains unverified. |
| Browser checks | The initial ten desktop/mobile cases were attempted; Chrome failed to launch with environment permission errors before assertions ran. The suite now lists 14 cases, including sharing success and rejection, and a GitHub workflow is prepared. No browser or remote-CI pass is claimed. |
| HTTP preview | `npm run start -- --port 3000` reported `Ready in 101ms`. The agent's separate local HTTP request failed with `EPERM`. Subsequently, the author's browser/terminal output confirmed successful page loads, POST acceptance, the saved run page and status polling. The automated browser suite remains unverified. |
| Live research | The author submitted Linear for external users. Their terminal recorded `POST /api/runs 202`, guide-page/status responses of HTTP 200, and research failure classified as `upstream_429`. This establishes live reservation and failed-run persistence, but not a completed guide or successful web search. The original log omitted the specific 429 code, so it cannot distinguish exhausted credit from a temporary rate limit. The author reported no separately purchased API credits; subscription-credit activation is being checked. No extra live request was made to diagnose the error. |
| Neon agent tooling | The author ran the installers after this environment's network/filesystem restrictions blocked them. Verified `neon` and `neon-postgres` under `.agents/skills/`, including their references and `skills-lock.json`. The new `.codex/config.toml` uses the Neon MCP HTTPS endpoint, OAuth, and the requested project ID. Existing global Codex settings, Prism skill, app dependencies, Yarn lockfile and environment files match the pre-install checksums. `neon skills status` cannot reach GitHub here; the current Codex MCP listing does not expose Neon, so activation/authentication and a live MCP call remain unverified. No `neon.ts` or `.neon` file is present in this workspace, so CLI initialization/deployment is not claimed. |
| Publishing | Not performed. This environment denied Git initialization; no new GitHub repository or Vercel login was available. Setup and release instructions are in the README. |

### Implementation corrections

These were reproduced with synthetic fixtures during code review, not observed live-model mistakes:

- A formatter could attach an empty evidence list to a confident verdict or instruction, or cite an uncertain claim for a documented wait. The finalizer now withholds unsupported instructions, downgrades unsupported verdicts/times, and keeps uncertain findings visible as evidence. Regression tests cover these cases.
- Generated output could describe a duration as observed despite no setup executor. Such timings now become unknown. Guessed provider waits also become unknown; hands-on editorial estimates remain explicitly labeled.
- Search-result URLs and reopened-page URLs were originally treated alike by the checker. Only completed open-page or find-in-page calls now qualify for the source-rechecked label. Search-only results cannot earn it.
- Summary and scenario fields had no claim references. Generated versions now describe the provider and requested use case using server-controlled wording, rather than adding uncited provider requirements.
- A lost submission response or a server error could cause the client to discard its reservation key. The form now retains it across retry and refresh in session storage, while an explicit new scenario gets a new key. Synthetic network-failure tests verify these cases.
- The author reported an immediate connection error when submitting the form; the development trace showed page loads but no submission request. The default transport stored native `fetch` as a class property, giving it the client instance as its receiver when called. A regression test enforcing the browser's global-receiver requirement reproduced the exact reported message before the fix. The transport now calls `globalThis.fetch` through a wrapper. The same test passes and confirms that an existing submission key is reused. This does not establish completion of a live research run.
- The next browser attempt reached the API but returned `Cross-origin submissions are not allowed.` The guard used `request.url`, which Next.js can construct from its listening address rather than the browser's destination. It now compares Origin against the actual Host and request protocol, without trusting additional forwarding headers. Tests invoke the real POST handler: localhost, IPv4, IPv6 and a public host pass the origin gate, while foreign hosts, different ports/schemes, opaque origins, malformed hosts and cross-site browser metadata remain rejected. Generation is paused in these tests so they cannot reserve runs or spend credits.
- A real research request then failed with OpenAI HTTP 429, while the page displayed only a generic research failure. Known quota/credit/spending-limit and rate-limit codes now produce distinct actionable messages. Unknown 429 codes remain ambiguous. Sanitized stage/status/code diagnostics are persisted and logged as one string so Next's development log retains the details. Tests use SDK HTTP error responses, verify that private bodies and unknown code/type fields stay private, and confirm that no automatic generation retry occurs.
- A successful formatter could omit research-stage open questions. Server-side finalization now merges those findings back into the guide, including checker failures.
- Setup scripts used top-level `await` under the project's CommonJS execution mode. Running the commands exposed the error; async entry points now start correctly. Missing configuration and connection failures produce bounded, non-secret diagnostics.
- Empty settings in the private `.env.local` template masked values supplied in `.env`. Only the empty overrides were removed, and CLI commands now load both files with the same precedence as the app. No credential value was printed or added to source.
- A migration failure was reported with a generic message that obscured authentication, HTTP endpoint and permission errors. Both setup commands now report a sanitized diagnostic code and failed stage, and `yarn db:check` isolates the database. Tests use the installed Neon driver with simulated authentication/HTTP responses and verify that passwords, usernames and connection URLs do not appear in the diagnosis. The author's next output identified `28P01`; after updating local credentials, the author confirmed a successful migration and schema check.

`yarn smoke:live --help` and Playwright's 14-case listing run successfully. The live smoke command itself has not passed against a real deployment. Its report explicitly separates transport/persistence checks from pending human source review.

The remaining evidence limitation is semantic: a valid citation can still be irrelevant to a sentence, and an automated checker can misread a page. Source presence, schema validation and passing tests do not prove factual accuracy. A real unfamiliar-provider run and manual source sample remain necessary before submission.


## Conversation workspace and public demo — December 5, 2026

This revision replaces the homepage wizard presentation with a single light-blue hero, a floating growing composer, app confirmation/question cards, inline guides, and browser-local conversation history. The public demo uses saved GitHub, Slack, and Gmail scenarios and replies. It does not change the underlying provider-source audit above or establish any newly tested provider setup.

### Verification of this revision

| Check | Observed result | Limit |
| --- | --- | --- |
| Automated tests | `yarn test`: **65 passed, 0 failed**, exit 0 | Synthetic model outputs and local Postgres do not establish live model quality or production connectivity. |
| TypeScript | `yarn typecheck` passed, exit 0 | Includes the new routes, state controller, and browser test types. |
| Production build | `yarn build --webpack` passed; new conversation-turn routes and `/guides` index included | A build is not an interactive browser test. |
| Conversation migration | Actual `003_conversation_turns.sql` executed twice in PGlite; owner-bound idempotency, input conflicts, concurrent/hourly/daily caps, expiry, and late-write exclusion passed | This migration has **not** been applied to live Neon by this session. The earlier preparation migration confirmation does not include migration 003. |
| Demo isolation | All three scenarios round-trip every saved stage with network access replaced by a throwing function; the live transport rejects demo submission/polling before fetch | Browser-level network assertions are written but have not run successfully here. |
| Chat checks | No-tools draft/check orchestration, invalid citations, unsupported semantics, fabricated option IDs, checker failure, expired turns, and focused-answer withholding passed | Semantic checking reduces errors; it does not prove factual accuracy. |
| Recovery | Two chats retain distinct operation keys across lost responses/serialization; acknowledged requests recover by GET. Repeated terminal responses do not append another guide; mismatched/late replies cannot update another conversation or demo | Browser IndexedDB behavior and page refresh remain to be verified in a working browser. |
| Browser suite discovery | `yarn test:browser --list` lists **30 desktop/mobile cases** in two files | Listing tests does not execute their assertions. |
| Browser execution attempt | The saved GitHub walkthrough was attempted. Chrome exited with `SIGABRT`; cleanup reported `kill EPERM`, before any assertions ran | No browser pass or screenshot review is claimed. |
| Local server | `yarn start --port 3107` failed with `listen EPERM: operation not permitted 127.0.0.1:3107` | This session cannot host a preview. No existing user server was stopped. |
| Live database | `yarn db:check` failed with `ENOTFOUND`, before authentication | Credential validity and migration state cannot be determined from this session. The author was asked to run `yarn db:migrate` and `yarn db:check` locally. |
| Live model calls | No paid app-model or research request was issued during implementation verification | A real follow-up answer and focused research revision remain to be tested after migration. |

### Corrections made during implementation

- Inline sharing previously depended on the current browser URL. Share, agent-copy, and download now use the immutable guide route; earlier messages retain their own guide identity.
- Demo checklist keys now have their own namespace, so exploring a saved example does not mark steps complete on the standalone curated guide.
- Domain-leading messages such as `slack.com so my agent can summarize channels` remain natural text instead of entering whole-URL normalization.
- A single global pending request key could be overwritten by a second chat. Each conversation now keeps the exact input and key for every operation, writes it before POST, and retains the returned job ID with that record.
- A model-provided citation ID alone does not establish an answer. Guide-based replies receive a no-tools semantic check; missing or unsupported answers offer explicit fresh research.
- Fresh research focus is recorded separately from the original task, participates in the request identity, and produces an independently checked focused answer. Missing support withholds that answer.
- The new model-facing focused-answer field initially broke a synthetic research fixture. The fixture was updated with explicit null; the full two-call research regression now passes.
- Failed live research returns to the review state. Pending replies and late callbacks stay attached to their original operation; they cannot replace a different chat or a demo screen.

### Remaining acceptance checks

The author subsequently replied “done” to the request to run `yarn db:migrate` and `yarn db:check`. This records author-reported completion of the conversation migration/schema check, not an independently inspected command result. A new read-only `yarn db:check` in this session still failed with `ENOTFOUND` before authentication. No migration rerun or paid generation was requested to diagnose that local restriction.

Start the app and run `yarn test:browser` in a permitted environment. Inspect desktop/mobile layout, keyboard overlap, reduced motion, and history restoration. Complete a live app-and-task request, one guide-based follow-up, and one explicitly confirmed focused research revision; inspect the actual cited evidence and record the results here. The demo can be explored immediately without configuring services.

## Vercel deployment preparation — December 5, 2026

The author authorized production deployment. A local Vercel CLI sign-in was found, superseding the earlier publishing note about unavailable login. The current tool session exposes no connected Vercel tools, and a read-only Vercel API request fails with `ENOTFOUND`. No remote project, environment variable, or deployment was changed by this session.

- Added `yarn deploy:vercel` to link this workspace, transfer an explicit allowlist of production settings through private stdin, and deploy with the existing Vercel login. Unrelated settings and the migration-only URL are not transferred. The helper pins commands to the workspace project, forces mock mode off, and stops before mutation if required credentials or network access are missing.
- Added `.vercelignore` to exclude environment files, local agent configuration, caches, and artifacts. Configured Vercel to use `yarn build --webpack`, matching the verified build.
- `yarn deploy:vercel --check` passed with local settings. A temporary stub CLI/network test passed for project isolation, secret transport/output suppression, allowlisting, mock disabling, and refusal when a required key is missing. These are helper checks, not a live Vercel test.
- `yarn build --webpack` passed again (exit 0, 6.83 seconds). The attempted `yarn deploy:vercel` stopped at Vercel connectivity with `ENOTFOUND`, before linking or uploading. The author was asked to run that command in their connected terminal and share the production URL.

The author's subsequent terminal run linked `unabrijed-projects/composoauth`, reported saving all 15 production settings, and printed [deployment CMDynvTiJvB4oKeh5pexVSYeLp6p](https://vercel.com/unabrijed-projects/composoauth/CMDynvTiJvB4oKeh5pexVSYeLp6p) before `Error: fetch failed`. This establishes creation of a deployment record, not a successful remote build. The local project link is present and `yarn check:config` still passes after Vercel updated `.env.local`. Independent status lookup remains blocked by `ENOTFOUND`; public-page retrieval also failed. No second deployment was triggered. The helper's failure message now directs users to inspect an existing deployment before retrying. The author was asked for the dashboard status/build error.
