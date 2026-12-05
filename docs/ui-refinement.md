# Conversation and guide refinement — December 5, 2026

Implemented in the working tree using the project's Emil Kowalski reference. This record does not claim deployment or visual approval.

| Before | After | Why |
| --- | --- | --- |
| Completion hid earlier messages; audience/question choices had no persistent display record | Original messages stay in order; each confirmed choice adds frozen labels and values | The result can be traced back to what the user actually asked and selected |
| Task fields appeared in multiple setup cards | One bottom composer with explicit task/question modes and separate drafts | Clear text entry without paying for local task submission or losing an unsent question |
| The entire guide appeared as many independent sections | Launch summary, next move, visible numbered steps, expandable instructions and contextual requirements | The primary result is a path someone can follow |
| Demo stage jumps replaced its transcript | Click-through saved assumptions, explicit skip shortcut, and restart into a new conversation | Demo behaves like the live UI and does not erase the path the user followed |
| Layered decorative effects, platform-dependent type and varied buttons | One blue ribbon, self-hosted Geist, consistent controls and stronger text contrast | A shared visual language across the hero, conversation and guide |

## State and evidence boundaries

- No API or Neon schema migration. Local message metadata is optional; existing v1 conversations still parse. Older task-card text moves into the composer without overwriting an unsent question. Missing historical answer records are not fabricated.
- Task submission is local. Asking a question still uses the existing live turn endpoint. Discovery, context, research, and replies retain their original operation identity and recovery behavior.
- Setup proposals carry their originating context, provider, and selection. Stale, already-applied, or unverifiable older proposals cannot mutate the current setup.
- Guides use the finalized data unchanged. Required and unknown gates remain accessible, even without a corresponding step. Unknown critical requirements take priority over opening a supported instruction.
- `ready` means supported/applicable instruction, not completed prerequisite work. Manual checks neither approve an app nor promote conditional/withheld steps.
- Curated `dependsOn` fields include editorial sequencing. The visible path preserves stored order without presenting it as a verified dependency graph.
- Demo question cards explicitly restate assumptions already present in each fixed task. They do not add answers to canonical guide snapshots. Local demo and real checklist storage remain separate.
- Motion uses brief control feedback and an idle-only ribbon. Hover is gated to fine pointers, keyboard interactions do not animate, and reduced-motion removes spatial effects. The textarea cap responds to the visual viewport.
- Font asset provenance and the SIL OFL license are in `src/app/fonts/`.

## Verification

- 74 unit/integration tests pass. New coverage includes separate draft restoration, old conversation compatibility, immutable answer records, stale proposal protection, repeated terminal responses, saved walkthrough continuity, and evidence-preserving guide presentation.
- TypeScript and the webpack production build pass.
- 36 desktop/mobile Playwright cases are discoverable. Added/updated cases cover the single composer, live mocked setup/reconnection, saved demo with all application APIs blocked, chronological history, sharing, checklist isolation, disclosure anchoring, keyboard handling, short viewports, and CSS zoom.
- Local browser execution stopped before assertions because Next could not bind `127.0.0.1:3000` (`listen EPERM`); port 3100 failed similarly. [GitHub CI subsequently passed](https://github.com/unabrijed/composoauth/actions/runs/47558179161) 32 desktop/mobile browser cases, with 4 live-flow cases skipped without generation credentials. CI caught and verified a fix for typing before history restoration, plus corrected two ambiguous test selectors. No rendered screenshot approval or physical-device keyboard check is claimed.
- Computed solid-color contrast: primary ink/background 13.46:1; body text/background 5.52:1; white/primary button 5.25:1; user-message text/background 7.49:1. These calculations do not certify every rendered state or accessibility behavior.
- No paid application-model calls, database migrations, deployment, or credential changes were performed for this refinement.

Run `yarn build --webpack` and `yarn test:browser` in an environment that permits the local server and browser. Inspect the hero and every conversation stage at desktop/mobile sizes, with the keyboard open and reduced motion enabled. The browser fixtures intercept requests; live-source quality still needs a separate real research review.
