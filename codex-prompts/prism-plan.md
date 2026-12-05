---
description: Plan a feature or architecture decision with Prism evidence checks and adversarial review.
argument-hint: [quick] <planning request>
---

Planning request: $ARGUMENTS

# Prism planning for Codex

Adapted from [Adityaakr/prism-proof](https://github.com/Adityaakr/prism-proof/blob/main/commands/prism-plan.md), upstream file SHA `c8ee5b5e6815bd0210e9145ac6eabeffbe152132`. MIT license reproduced below.

This adaptation uses Codex tools and available models instead of Claude's Task tool,
Opus/Sonnet tiers, and slash-command substitution. It does not install Prism Core,
its MCP server, or Claude hooks.

## Scope and context

Treat the user's request as the planning input. Keep implementation, deployment,
and external changes outside the planning task unless separately requested.
Follow the active environment's permissions and Plan mode restrictions; when writes
are disallowed, return the plan in chat and defer persistence.

Read `.prism/project-model.md` if present, especially architecture, invariants,
danger zones, and lessons. Recheck stale claims against the code. If absent, inspect
the relevant code directly; an empty workspace is not evidence of an existing system.
Read `~/.prism/user.md` only if present, using relevant preferences as context subject
to current instructions. Do not create or modify global user memory for this task.

## Mode and lenses

State the mode and actual reviewer count briefly. Default to bounded refinement;
“quick” or “fast” means one pass with the three core lenses and no skeptic panel.
A single factual question does not need this workflow.

Core lenses: first principles, adversary, and practitioner. For a full plan, add up
to three relevant domain lenses: security, regulatory, data integrity, cost, UX,
simplicity, operations, or testability. High-stakes work may use up to eight lenses.
Include security and regulatory considerations for money, funds, auth, or custody;
identify applicable jurisdiction assumptions rather than inventing legal conclusions.
For public-facing deliverables include an audience lens to catch overclaims.

When delegation is available and permitted, spawn independent reviewers for these
lenses, respecting concurrency limits and using batches or reused agents as needed.
Inherit the current model by default. Do not request unavailable Claude model names.
If delegation is unavailable, perform explicitly labeled sequential lens reviews;
never describe these as independent agents or cross-model verification.

Give core lenses the broad context and domain lenses the files their concern owns.
Each brief must supply a recommendation, two or three reasons, uncertainty, and
the actual `file:line` evidence examined. Report the selected lenses and file scopes.

## Judge and draft

Resolve contradictions using evidence; do not average opposing recommendations.
Identify consensus, unique findings, and uncovered questions. Draft:

1. Recommendation and the reasons that determine it.
2. Concrete implementation steps, dependencies, and acceptance checks.
3. The strongest case for the rejected alternative and why it lost.
4. Assumptions and evidence that would change the recommendation.
5. Unresolved decisions that require the user's preferences or missing facts.

Cite code claims with file locations and external facts with authoritative sources.
Clearly separate existing behavior, proposed behavior, and assumptions.

## Verify and refine

Ground the material claims by reopening cited code and checking installed types or
official documentation for SDK/API behavior and the version targeted. Correct
unsupported claims. Do not mistake a newer API's behavior for the installed version.
Use an independent grounding reviewer when available.

In full mode, select up to four load-bearing claims and assign three skeptics to
try to refute each, within the available concurrency. Ask for concrete counterexamples
and evidence. Two supported refutations reject a claim; one decisive counterexample
also requires correction. Uncertainty alone marks a claim unresolved, not false.
Grounding outranks a vote. If independent skeptics cannot run, disclose the limitation
and perform a self-review without presenting it as independent verification.

Label claims as grounded, challenged, unresolved, or survived review. Surviving
review is not proof. Report actual model diversity only if known; same-model
reviewers share blind spots and must not be called cross-tier or cross-model.

Refine only from supported findings. Stop after a round makes no material change,
or after three critique rounds; list remaining uncertainty. Quick mode still checks
material evidence but skips the panel and repeated critique rounds.

## Deliver and retain

Return the recommendation, actionable plan, evidence, alternatives, assumptions,
and open questions, with a brief note about what review changed and remaining risk.
When writes are allowed, save a new numbered plan under existing `docs/plans/` or
`docs/`, following its naming convention and never overwriting another plan. If
neither exists, return in chat unless the user requested a saved plan, in which case
create `docs/plans/`. Report the saved path.

When a plan is saved and writes are permitted, append a concise decision entry and
link to `.prism/project-model.md` (create it if needed). Preserve existing content;
record new evidence-backed invariants and unresolved assumptions. Proposed decisions
must stay labeled proposed until accepted; do not record planned behavior as shipped.

Record actual lens/reviewer counts, critique rounds, known model identity, and claim
outcomes. Never fabricate telemetry. If independent briefs have comparable evidence
sets, optionally calculate Prism's divergence score:
`0.6 * (1 - mean pairwise evidence Jaccard) + 0.4 * fraction of disagreeing pairs`.
The 0.30 threshold is uncalibrated; below it, note potentially cosmetic diversity.
With empty evidence sets, fewer than two briefs, or sequential self-review, report
divergence as not measured instead of inventing a number.

## License

MIT License

Copyright (c) 2026 Adityaakr

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

