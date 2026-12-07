# composioauth

An OAuth setup research assistant for the Composio APM take-home. Describe an app and what your agent should do, confirm the setup, and get a shareable guide covering launch gates, effort, approval waits, and next steps.

**Review the submission:** [Live application](https://composoauth.vercel.app) · [Reviewer guide](public/agent-guide.md) · [Agent index](https://composoauth.vercel.app/llms.txt). Select **Demo** for the saved experience without credentials or model calls. Repository agents should start with [AGENTS.md](AGENTS.md); [Agent.md](Agent.md) provides a short entry point.

The homepage is a light-blue conversation workspace with one floating composer. Submitted messages and confirmed answers stay visible. Guides show a concise launch summary and a numbered path with expandable instructions, relevant requirements, and evidence. **Share guide** and **Copy for my agent** remain separate actions. A public **Demo** walks through saved GitHub, Slack, and Gmail scenarios without API calls or credentials.

**Verification:** 74 unit/integration tests, TypeScript checks, and the webpack production build pass. The author reported completing the new conversation migration and database check. Browser tests are implemented but this session cannot launch Chrome or bind a local server, and its independent Neon check is still blocked by DNS. No new live model answer or provider setup is claimed. Details are in [the validation log](docs/validation.md).

## Run locally

Use Node.js 22+ and Yarn Classic 1.22.22.

```sh
yarn install --frozen-lockfile
yarn dev
```

Open http://127.0.0.1:3000. Click **Demo** for the complete saved experience without service configuration. The [guide library](/guides) and methodology also work without credentials.

For live research, copy `.env.example` to `.env.local` only if that file does not already exist. Configure these server-only variables locally:

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | API project key with credits, model access, and web-search access |
| `DATABASE_URL` | Existing Neon Postgres connection string |
| `DATABASE_URL_UNPOOLED` | Optional direct connection for migrations; the app keeps using `DATABASE_URL` |
| `RATE_LIMIT_SALT` | Random secret for hashing request IPs |
| `OPENAI_MODEL` | Defaults to `gpt-5.4-mini`; verify compatibility before changing it |

`.env.local` overrides `.env`; do not leave blank local overrides when values are in `.env`. Never commit credentials or prefix them with `NEXT_PUBLIC_`.

```sh
yarn db:migrate
yarn db:check
yarn check:services
yarn dev
```

All numbered migrations are additive and safe to rerun. **The new `003_conversation_turns.sql` migration is required for follow-up chat**, even if the preparation migration was already applied. The migration runner prefers the supplied direct URL and otherwise uses Neon's direct endpoint without modifying environment files.

Service checks do not generate content. A successful OpenAI model lookup verifies authentication/model access, not billing or web-search execution. Database errors distinguish authentication (`28P01`), permissions (`42501`), and DNS (`ENOTFOUND`) without printing credentials or raw upstream bodies.

## The experience

1. Send an app name, website, or combined request such as “Connect Slack so my agent can summarize channels.”
2. Pick and explicitly confirm the app. Describe the task in the bottom composer and select relevant action chips. Sending the task description advances locally without a model call. “Ask about this step” keeps a separate question draft. Metadata/icons identify the provider; they are not policy evidence.
3. Choose whose accounts will connect and answer relevant provider questions. Natural replies propose changes for confirmation; option clicks directly select an answer. Unknowns remain unknown.
4. Review the setup and click **Research this setup**. The result appears inline and has a permanent `/guides/[id]` link.
5. Ask follow-up questions. Answers use the saved guide, retain its checked date and conditions, and link to its evidence. **Live chat still consumes model credits**, even without web search.
6. When the saved guide cannot answer, **Research this question** opens a scope review. Confirming creates a new immutable guide with the research question and checked focused answer. The original task and guide remain intact.

History, drafts, and operation identities are stored in IndexedDB on this browser. There is no account or cross-device sync. Each submitted operation is persisted before sending; reopening polls its saved job, and interrupted submissions retain their original idempotency key. Browser storage must work before a new paid operation can be sent. Deleting a local chat does not cancel server work or delete shared guides.

## Credit-free demo

The top-bar **Demo** button opens three fixed, reviewed scenarios. Choose an app, step through confirmation/questions, play saved progress, and inspect the guide. “Open saved guide” skips the walkthrough in a new conversation. “Restart example” starts a fresh saved walkthrough and preserves the previous thread. Prepared follow-ups demonstrate launch blockers, agent assistance, and uncertainty when the audience changes.

Demo uses bundled data and a local transport; it performs no discovery, metadata, research, interpretation, or chat API calls. Unsupported text offers saved choices rather than falling through to live generation. It works in production without credentials. Demo conversations and checklist state are separate from live state, including after refresh. Switching to live opens a draft and does not submit it. Entering demo does not cancel an already-submitted live job.

`MOCK_RESEARCH=true` remains a separate development-only synthetic QA mode, rejected in production and on Vercel. It is not the public demo.

## Architecture and decisions

Next.js App Router, React, TypeScript, Zod, the OpenAI Responses API, and the existing Neon HTTP driver. The visual layer uses CSS/SVG, locally bundled Geist Sans (SIL OFL), reduced-motion handling, keyboard-aware composer positioning, and a single page scroll surface. No new runtime dependencies were added for this revision.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/discoveries` | Up to 800 characters of app/task input; returns candidates and an optional proposed task |
| `GET /api/discoveries/[id]` | Persisted discovery state |
| `POST /api/provider-contexts` | Confirm a candidate and investigate source-backed actions/questions |
| `GET /api/provider-contexts/[id]` | Persisted context or usable basic fallback |
| `POST /api/runs` | Freeze context, actions, task, audience, answers, and optional `researchFocus`; return an immutable guide ID |
| `GET /api/runs/[id]` | Persisted research progress/result |
| `POST /api/conversation-turns` | Interpret a natural setup reply or answer from a saved guide; requires an idempotency key and conversation credential |
| `GET /api/conversation-turns/[id]` | Private turn status/result, requiring the same credential |

The client controller renders both live and saved-demo states. Optional local message metadata records confirmed decisions and the originating context for setup proposals; existing browser histories remain readable without a new migration. Checklist completion is local progress only and never changes instruction support or provider approval. See [UI decisions and verification](docs/ui-refinement.md). Only the live transport can reach these APIs. Each async result belongs to its originating chat/operation. Shared guide actions always receive the canonical guide URL, not the current homepage URL. Embedded guide anchors are namespaced per message.

Research uses two bounded model calls: draft the full scenario from consulted sources, then check the actual requirement/step/verdict/timing wording against reopened evidence. Deterministic finalization withholds unsupported instructions; there is no model rewrite after checking. The optional focused answer follows the same checks. Existing version-one and version-two guides remain readable.

Chat uses a bounded no-tools draft and, for substantive provider guidance, a separate no-tools semantic check. The server loads the guide/context and up to four credential-owned prior turns; client text is never evidence. Model interpretations cannot execute setup changes or launch research. Unknown references, unsupported conclusions, and missing evidence do not become confirmed guidance. Neither schema validation nor a model checker proves accuracy.

| Accepted work | Daily UTC | Concurrent | Per IP/hour | Deadline |
| --- | --- | --- | --- | --- |
| Full research | 30 | 2 | 5 | 240 seconds |
| Discovery + preparation | 60 | 2 | 10 | 30 / 60 seconds |
| Conversational turns | 100 | 2 | 20 | 60 seconds |

Limits are configurable with the existing research/preparation variables and `CHAT_DAILY_LIMIT`, `CHAT_CONCURRENT_LIMIT`, `CHAT_HOURLY_IP_LIMIT`. Failed accepted jobs count. `GENERATION_ENABLED=false` pauses live submissions while saved demo remains available. `after()` workers are best-effort, not a durable queue; interrupted jobs expire and require an explicit new attempt. No automatic model retry or hidden demo-to-live fallback occurs.

Conversation credentials are generated in the browser and stored only as hashes server-side. Private turn endpoints require them; guide links do not include them. The browser holds the history index/transcript, while Neon stores bounded turn inputs/results for recovery as well as public research guides. Model calls use `store: false`. There is no automatic server retention job.

Site metadata fetching retains DNS/address validation, redirect checks, byte/deadline limits, and bounded raster icon decoding. Retrieved text is untrusted. The app never signs in to providers, accepts agreements, creates OAuth apps, or stores their client secrets/tokens.

## Check and deploy

```sh
yarn test
yarn typecheck
yarn build --webpack
yarn test:browser
```

Unit/integration tests exercise real reservation SQL in embedded Postgres, retry isolation across chats, evidence checks, focused research, saved-demo transitions, and zero-network demo boundaries. Playwright covers the actual live interface with intercepted responses and the public demo with application APIs blocked. Live fixtures skip when generation is disabled; demo tests require no keys. [GitHub CI](https://github.com/unabrijed/composoauth/actions/runs/47558179161) passed 74 unit/integration tests, 4 release-policy tests, type-checking, the production build, and 32 browser cases; 4 live-flow cases were skipped. Local browser execution remains restricted. See [validation](docs/validation.md).

Playwright uses installed Chrome by default. To use its Chromium, install it with `yarn playwright install chromium` and set `PLAYWRIGHT_BROWSER=chromium`. `PLAYWRIGHT_BASE_URL` targets an already-running server; otherwise the suite starts the built app. The existing GitHub workflow can run these checks in CI.

Follow [Git setup and production releases](docs/release.md) to create the repository in focused commits, protect `prod`, and connect the existing Vercel project. With the local service settings configured, deploy from a clean `prod` checkout matching `origin/prod`:

```sh
yarn deploy:vercel --check
yarn deploy:vercel
```

The helper reuses your Vercel CLI login and workspace project link. On first use, select your scope and create/link the project for this app. It bootstraps a pinned Vercel CLI with `npx` only when no CLI is installed; application installation/builds use Yarn. It updates only the explicitly listed production settings using private stdin, forces mock mode off, then deploys to production. It does not run migrations or change other projects. The `.vercelignore` excludes local environment files, agent configuration, caches, and test artifacts from uploads. Vercel uses the verified webpack build and Fluid compute; route duration exports allow the bounded background jobs to finish.

No public deployment has been verified from this restricted session: its Vercel API lookup fails with `ENOTFOUND`, before deployment starts. Running the helper from a connected terminal prints the production URL after a successful build. The selected source repository is [unabrijed/composoauth](https://github.com/unabrijed/composoauth); connect it to the existing Vercel project and track `prod` for production. Keep `.env*` (except the example), `.local`, traces, and credentials out of the submission.

Before submitting, run a real unfamiliar-provider flow and reopen its shared link in another browser:

```sh
yarn smoke:live --url http://127.0.0.1:3000 --provider linear.app --confirm-domain linear.app --task "Read issues" --audience external
```

This command uses API credits. Follow the [demo/release runbook](docs/demo.md), manually check a source sample, and record observed outcomes in [validation](docs/validation.md). No completed provider approval or authenticated setup attempt is implied by passing software tests.
