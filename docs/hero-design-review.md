> Historical proposal. The subsequent accepted scope and working-tree implementation are recorded in [UI refinement](ui-refinement.md). This file is not a browser validation record.

# Hero refinement — December 5, 2026

Status: proposed visual direction. Application UI and deployment are unchanged by this review.

The user selected the hero, background, and typography as the priority, and wants to preserve the light-blue immersive direction, hero-only composition, bottom composer, and saved Demo. This review applies [Emil Kowalski's design engineering skill](../skills/emil-design-eng/SKILL.md). Findings are grounded in the current source; visual proportions and motion have not been verified in a new browser session.

## Recommendation

Keep the current headline, “Know what it takes / to connect.” Build the composition around a strong navy headline, a clearer blue accent, a quiet white reading area, and one broad ribbon of blue light at the edges. Give the background a recognizable silhouette. Keep the bottom composer as the main interaction and visually relate the headline to the space above it.

The design should communicate calm confidence. The background supplies atmosphere, the headline supplies identity, and the composer makes the next action obvious.

## Before / after review

| Before | After — proposed | Why |
| --- | --- | --- |
| The background combines a gradient, moving halo, blurred pointer glow, moving ribbon, two fine lines, and grain (`src/components/conversation.tsx:19`; `src/components/conversation.module.css:11`). | One broad S-shaped blue light ribbon with soft edges and one restrained halo. Keep the central text area mostly white. Remove duplicate contour lines before adding more effects. | A clearer shape can make the visual more distinctive while preserving its flowing character. This is a design hypothesis to compare in-browser. |
| The display face depends on the OS; the headline uses weight 500, `-.055em` tracking, and a pale second line (`conversation.module.css:5`, `:30`). | Evaluate locally hosted Geist Sans, slightly stronger headline weight, less compressed tracking, navy first line, and a more saturated blue second line. | A consistent font makes line breaks and visual weight more predictable. Stronger contrast separates the headline from the atmosphere. |
| Hero position is driven by viewport-relative top padding while the composer is fixed independently (`conversation.module.css:27`, `:35`). | Lay out the hero within the available height between header and composer, slightly above the midpoint. Let short viewports scroll normally. | The headline and input should feel composed together across screen heights. The exact amount of whitespace needs visual validation. |
| An 84px frosted header, uppercase eyebrow, support paragraph, decorative helper line, starter chips, and footer helper all frame the headline (`conversation.tsx:144`). | Reduce the header's visual weight on the empty screen. Keep one short eyebrow, readable support copy, and useful starter prompts; remove the decorative helper line if it competes with the prompts. | Makes the first glance resolve into headline, explanation, then input. Demo and navigation remain easy to find. |
| The hero enters over 700ms; ambient layers run separately and pointer position updates inherited variables on the whole shell (`conversation.module.css:12`, `:27`; `conversation.tsx:142`). | A brief first-load entrance; the composer stays available immediately. Restrict subtle background drift to the idle hero, stop it while typing or reading, and apply pointer movement directly to the decorative layer. | Keeps the visual responsive and reduces unnecessary style recalculation across the transcript. This is a performance risk from code, not a measured frame-rate failure. |

## Initial visual values to test

- **Type:** Geist Sans, locally hosted with its license and a metric-adjusted fallback. [Official font source](https://vercel.com/font). Keep the existing system font until the asset can be obtained and checked; never add a network font dependency that makes builds fail.
- **Headline:** start at 64px on desktop, scale within 56–72px; start at 40px on mobile, scale within 38–44px. Weight 550 if supported, line height about 1.06, tracking around `-.04em`. These are starting points for optical adjustment.
- **Colors:** background `#F8FBFF`, headline `#182C4C`, blue emphasis `#316AC5`, body `#536881`. Compare against the rendered gradients and check contrast before shipping.
- **Supporting copy:** 16px, line height around 1.65, approximately 42–46 characters per line on desktop. Keep the explanation of OAuth setup and approvals.
- **Spacing:** use a consistent small spacing scale for the eyebrow, headline, and description; calculate the hero's available space from the header and measured composer instead of independent top offsets. Keep the initial composition near the composer's 780px desktop axis.
- **Motion:** start with one grouped 220ms opacity/6px entrance using `cubic-bezier(0.23, 1, 0.32, 1)`. No child stagger or repeat animation on keyboard-driven actions. Limit pointer travel to a few pixels on a fine pointer. Preserve the flowing ambient effect only while the hero is idle; reduced-motion removes spatial motion. Treat every duration as subject to browser review.

## Implementation sequence

1. Capture the current homepage at desktop and mobile widths with the same content. Use the public saved Demo for all comparison work; no live requests are needed.
2. Adjust typography and static composition first. Compare with the baseline before touching motion.
3. Replace the layered background with one clear light ribbon and tune its crop for mobile. Keep the text area clear at both sizes.
4. Add only the motion that supports the chosen composition. Check the first load, typing, switching to Demo, returning to a new conversation, and transition into the first card.
5. Check 360px, 390px, 768px, and 1440px widths, short viewports, 200% zoom, reduced motion, keyboard navigation, and the mobile keyboard. Preserve wrapping, safe-area spacing, textarea growth, and the composer position.
6. Run the existing relevant checks and review screenshots before calling the visual pass complete. A screenshot can establish composition; a recording or direct interaction is needed to judge motion.

## Decision boundary

Retain the bottom composer, app confirmation flow, evidence presentation, saved Demo, and API behavior during this pass. Do not replace the page with a different product layout or add new homepage sections. A brighter full-screen background is an alternative, but it would increase competition with the headline and reading content. The proposed direction keeps the user's chosen atmosphere and concentrates contrast where it helps orientation.

A serif display face, a radically asymmetric layout, or a new brand name are separate choices; none has been requested or accepted. If visual review shows the simpler ribbon loses the character the user likes, retain more of the existing form and reduce only the competing layers.
