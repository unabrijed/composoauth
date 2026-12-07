<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## UI design

For UI design and visual refinement, read `skills/emil-design-eng/SKILL.md` and the preferences in `DESIGN.md`. The source and MIT license are recorded alongside the skill. Follow upstream references through the URLs in `SOURCE.md` when a related skill is needed.

Keep confirmed preferences separate from proposals. A design review or a proposed direction does not mean the UI change has shipped.

## Project and review entry points

- Read `README.md` for setup, architecture, and commands; `public/agent-guide.md` for the evaluator walkthrough.
- The live application is https://composoauth.vercel.app; `public/llms.txt` indexes public review material.
- Keep public review files factual and aligned with the implementation. Distinguish saved examples, synthetic test results, and observed live research.
- Use the saved Demo for credential-free review. Live discovery, preparation, research, and chat can consume credits; do not invoke them just to crawl the site.
- Never publish environment files, credentials, private conversation state, or database contents in discovery files or logs.
- Follow `docs/release.md` for production releases and preserve existing branch protections.
