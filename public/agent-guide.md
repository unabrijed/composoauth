# composioauth: reviewer guide

An OAuth setup research assistant built for the Composio APM take-home.
It helps developers and agent builders understand what stands between an
integration idea and launch: permissions, registration, distribution, reviews,
customer approvals, uncertainty, and the next action.

## Entry points

- [Live application](https://composoauth.vercel.app/)
- [Source and local setup](https://github.com/unabrijed/composoauth)
- [Saved guide library](https://composoauth.vercel.app/guides)
- [Research method](https://composoauth.vercel.app/method)
- [Validation log](https://composoauth.vercel.app/validation)
- [Machine-readable index](https://composoauth.vercel.app/llms.txt)

## Review without credentials or API credits

1. Open the application and select **Demo** in the top bar.
2. Choose GitHub, Slack, or Gmail. Walk through the saved setup and guide.
3. Inspect the launch gates, numbered steps, uncertainty, checked date, and source links.
4. Try the prepared follow-up questions. These are saved examples, not fresh research.
5. Try **Share guide** and **Copy for my agent** to inspect the two handoff formats.

For text-only evaluation, open the server-rendered example pages directly:

- [GitHub](https://composoauth.vercel.app/guides/github)
- [Slack](https://composoauth.vercel.app/guides/slack)
- [Gmail](https://composoauth.vercel.app/guides/gmail)

The interactive demo requires JavaScript and browser storage. It uses bundled
data, needs no service credentials, and does not call the live application APIs.

## Live workflow

Describe an app and task, confirm the provider, select whose accounts will connect,
answer the relevant questions, and review the setup before requesting research.
Live discovery, preparation, research, and chat can consume model credits and are
rate limited. Availability depends on configured services and generation settings.
Do not submit live work as part of passive crawling.

Research produces an immutable shareable guide. Follow-up chat uses its saved
evidence; fresh research requires an explicit scope review. Browser history is
local, with no account or cross-device synchronization. Shared guides are public
to anyone with their URL; private conversation credentials are not share links.

## Implementation and limitations

The application uses Next.js App Router, React, TypeScript, Zod, OpenAI Responses,
and Neon Postgres. Research drafts a scenario from consulted sources, then checks
its substantive wording against evidence. Deterministic finalization withholds
unsupported instructions. Model checking and schema validation do not prove
accuracy; inspect the sources, scenario conditions, and checked date.

The app provides setup guidance. It does not create provider OAuth applications,
sign in to providers, accept agreements, store provider client secrets, or prove
that a provider approved an integration. Published review durations and effort
estimates are not guaranteed launch dates.

See the validation log for dated checks and their limits. Saved examples and
synthetic tests do not establish live model quality or completed provider setup.

## Repository navigation

- `src/app/`: pages and API routes.
- `src/components/`: conversation workspace and guide rendering.
- `src/data/`: saved examples and provider definitions.
- `src/lib/`: research, evidence checks, persistence, and conversation state.
- `tests/`: automated unit/integration checks.
- `docs/validation.md`: recorded results and limitations.
- `docs/release.md`: protected production release workflow.

Use Node.js 22+ and Yarn Classic. See the repository README for installation,
environment configuration, `yarn test`, `yarn typecheck`, production build, and
browser-test instructions. Never include secrets in review output.
