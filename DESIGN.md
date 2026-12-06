# UI direction

## Confirmed preferences

- Keep the light-blue, flowing, immersive direction and existing headline.
- Hero-only homepage with a bottom composer; no extra marketing sections.
- Refine the main live experience, including hero, typography, buttons, conversation continuity, and guide presentation.
- All typing belongs in one bottom composer. Choice buttons and app cards remain in the thread.
- Guide essentials appear first, with every numbered step visible and instructions expandable in place. Requirements should explain the confirmed use case.
- The top-bar Demo is a click-through saved version of the same experience, using no application API calls.
- Use Emil Kowalski's guidance in `skills/emil-design-eng/SKILL.md`.

## Implemented in the working tree — December 5, 2026

One broad blue ribbon, a quieter reading center, local Geist Sans, stronger text contrast, consistent button treatments, and a viewport-aware composer. Previous text remains visible; confirmed choices leave immutable readable records. Guides use a numbered path with requirements/evidence inside steps. Saved demo progression appends messages and preserves older conversations on restart.

The original hero-only review in `docs/hero-design-review.md` is historical. The implemented scope and verification are recorded in `docs/ui-refinement.md`.

## Review discipline

Implementation does not establish deployment or visual approval. Builds and unit tests pass. GitHub CI passed 32 desktop/mobile browser cases; 4 live-flow cases skipped without generation credentials. Local browser execution remains blocked by server permissions. Review rendered layout and physical-device keyboard behavior separately; automated checks are not visual approval. Keep the composer responsive once history restoration completes, distinguish saved progress from live research, and never treat a checklist tick as provider approval. See `docs/validation.md` for the CI evidence.

## Implemented in the working tree — December 6, 2026

Applied the requested beUI loading-state direction with local CSS versions of Thinking Shimmer and the nine-cell Agent Progress activity glyph. Conversation and standalone research use the same component. Live elapsed time measures time since request creation, never estimated completion; saved demos have no timer. Connection errors stop animation and show a reconnect label. Reduced motion and forced colors retain readable status text.

Refined hero scale and ribbon presence, question-card depth, responsive answer choices, touch press feedback, and draft-while-working guidance. Added an App / Setup / Guide position indicator and accessible current-conversation state in history. Existing headline, blue direction, bottom composer, and saved-demo behavior are preserved.

Validation: TypeScript and production build passed; 74 unit tests and 14 desktop/mobile conversation browser checks passed locally. Inspected desktop home/setup and mobile setup/guide screenshots. Live provider research and physical-device keyboards were not exercised. This records local implementation, not deployment or user visual approval.

Reference: https://beui.dev/components/agents/loading-states. These are local implementations of the documented visual patterns, not an installed beUI package.
