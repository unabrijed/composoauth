# UI direction

## Confirmed preferences

- Product name: **composioauth** (lowercase).

- Use saturated cobalt glass artwork, neutral reading surfaces, and the existing headline.
- Hero-only homepage with a centered composer that docks when conversation begins; no extra marketing sections.
- Refine the main live experience, including hero, typography, buttons, conversation continuity, and guide presentation.
- All typing belongs in one persistent composer. Choice buttons and app cards remain in the thread.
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

## Logo exploration — December 7, 2026

Implemented an original SVG mark: an open blue “c” loop with an inward connector and a light-blue endpoint. Used in both headers, assistant avatars, and the favicon, paired with a lowercase wordmark. The mark is available at `public/composioauth-mark.svg`. The name is confirmed; the logo is a first proposal implemented for review, not user-approved artwork. Existing browser storage keys are retained so saved conversations and checklists survive the rename.

## Cobalt glass implementation — December 7, 2026

Two original transparent glass assets were generated with the built-in imagegen tool and optimized as WebP at 640px and 1200px under `public/glass-{arc,fold}-{640,1200}.webp`. Prompts requested an isolated saturated cobalt optical-glass sweeping C arc and a complementary folded loop, with realistic studio refraction, cyan edges, white highlights, and no text or UI. Desktop artwork totals approximately 222 KB.

The same textarea remains mounted across centered and docked layouts. Pointer submission uses a 380ms transform transition; keyboard submission and reduced-motion use immediate positioning. Restored history is withheld from view until ready. Artwork drift pauses during typing, conversation, and hidden-tab states. Neutral/cobalt tokens extend through guides and global styling.

Validation: production build, 74 unit tests, 32 existing browser cases, and two new responsive/persistent-composer cases passed. Desktop hero screenshot reviewed. Physical keyboard behavior, frame-by-frame docking, exhaustive contrast measurements, and full mobile screenshot review remain unverified. No deployment or visual approval is implied.

## Conversation continuity — December 7, 2026

Completed setup prompts now persist as assistant messages, including the confirmed provider card. Answer receipts remain separate. This applies to newly traversed live and saved-demo steps; old chats are not backfilled with invented questions. Scroll follows explicit selections and active-question changes, positioning new content beneath the header; users reading earlier messages retain their position and receive a new-response control. Glass artwork is positioned further inside the viewport with a more visible 14–18 second floating motion, including chats; typing, reduced motion, and tab visibility still govern motion.

Verification: 36 desktop/mobile browser cases passed, including persistence after reload and next-question visibility above the composer.
