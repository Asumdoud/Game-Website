# Fermi estimation game design

**Status:** Approved for implementation planning
**Date:** 2026-12-17
**Reference:** https://playdaily.org/fermi

## Goal and scope

Add a complete, original Fermi estimation game to the existing game website:

- Untimed solo runs with saved current and best streaks.
- Private synchronous competitive and cooperative room modes.
- Safe parsing of numeric guesses and arithmetic expressions.
- Original, source-backed questions with answer derivations and citations.

Do not copy the reference site's code, artwork, or question corpus. Do not deploy,
push, or merge this work. Preserve unrelated workspace changes.

## Reference behavior

Safari inspection and play confirmed:

- Each question asks for a number and states its unit.
- Players may enter formatted numbers, suffixes, scientific notation, or sums.
- A calculator and a separate scratchpad are available.
- A guess is revealed with the answer, multiplicative error, and source trail.
- A guess within a factor of 10 survives; within 2 is “Close”; within 1.1 is
  “Bullseye.” Score is the number of questions survived in a row.
- Solo play has no time limit. The first 3 questions are easiest, the next 5
  harder, and later questions use the hardest tier.
- A failed guess ends the run and exposes a run summary, best score, and a way
  to play again.

## Approved architecture

Use one shared implementation of arithmetic parsing and score classification so
solo and multiplayer cannot drift:

- `shared/fermi-rules.mjs`: safe expression parsing, ratio scoring, tier
  selection, and seeded question ordering.
- `shared/fermi-questions.mjs`: original question records with stable IDs,
  prompt, unit, tier, answer, worked derivation, and source citations.
- `client/src/games/Fermi.jsx` (and small focused components as appropriate):
  solo and room presentation, local persistence, calculator, scratchpad, and
  run/match results.
- `server/games/fermi.js`: authoritative private-room lifecycle, accepted
  submissions, reveal barriers, scoring, and match completion.
- Integrate with the established catalog, app routing, room event handling,
  icon, and styles.

The question bank is shared with the client for local solo play. Room scoring
and accepted submissions remain server-authoritative, but the bundled bank is
inspectable by a determined player. Private rooms are casual, not cheat-proof.

## Solo loop

1. Start or resume a locally saved run.
2. Present one question, category/context when available, and its requested
   unit.
3. Accept a positive finite numeric estimate or supported arithmetic
   expression. No question timer.
4. Reveal the submitted estimate, answer, factor error, verdict, derivation,
   and source links.
5. If the estimate is within 10×, increment the streak and allow the next
   question. Otherwise, end the run, update the best streak if appropriate,
   and show the run summary and restart action.

Use the reference tier schedule: questions 1–3 easy, 4–8 medium, and 9 onward
hard. Do not repeat a question within a tier while unused questions in that
tier remain. Persist current run and best streak locally with a versioned,
validated storage shape. Resume an in-progress run for up to 12 hours.

## Private room modes

Both modes are synchronous and untimed, in private rooms of 2–10 players.
Each match uses a server-seeded 12-question sequence: 3 easy, 5 medium, and 4
hard. Every active participant submits one guess for the current question.
Keep submissions hidden until all active participants have submitted. The
server then reveals all guesses, verdicts, answer, derivation, and sources
together.

### Competitive

- Every participant is scored independently against the same answer.
- A miss beyond 10× ends that participant's run; they may observe the remaining
  match but cannot submit further guesses.
- Complete after 12 questions or when no active competitor remains.
- Rank by consecutive questions survived; a tie is allowed.

### Cooperative

- Every active participant submits an estimate for the shared team answer.
- Compute the team's estimate as the geometric mean of the positive individual
  estimates. This is appropriate for multiplicative error and is evaluated
  with the same factor-of-10 rule.
- Show each contribution and the team verdict after the reveal barrier.
- The team shares one streak and ends on a failed estimate or after 12
  questions.

Use existing private-room ownership, disconnect/rejoin, retirement, and cleanup
semantics. A departed or retired seat must not block the reveal barrier.
Reject duplicate, stale-round, malformed, and unauthorized submissions.

## Safe arithmetic input

Implement a bounded tokenizer and parser; never use `eval`, `Function`, or
equivalent dynamic code execution. Support:

- Plain decimals, valid thousands grouping, and scientific notation such as
  `6e9`.
- `k`, `m`, `b`, and `t` suffixes, plus the corresponding thousand/million/
  billion/trillion words.
- `+`, `-`, `*`, `/`, `×`, `÷`, unary signs, and parentheses, with standard
  arithmetic precedence.

Reject malformed grouping, unknown tokens, overlong/over-complex expressions,
division by zero, non-finite intermediate results, and final values that are
not positive and finite. Keep invalid input in the UI with a clear error and do
not submit it. The calculator must use the same parser; scratchpad notes are
local and are not synchronized to other players.

For positive estimates, compare answers by multiplicative error. Use numerically
stable calculations for extreme values. Boundaries are inclusive: factor 1.1
is Bullseye, factor 2 is Close, and factor 10 survives.

## Original question data

Author a curated v1 bank of 30 original questions, 10 per difficulty tier.
Every record must contain enough information to audit its answer:

- Original prompt and unit.
- Difficulty tier and category.
- Correct numeric answer and a transparent calculation/derivation.
- Source title, publisher, URL, and relevant date or edition for each
  published input.

Check each calculation against its source data. Use original wording; do not
copy the reference's question text or answer bank. The bank is intentionally a
curated original set, not a claim to match the reference's corpus size.

## Failure handling and privacy

- Parser failures are recoverable input errors and do not consume a turn.
- The server validates room identity, match/round revision, player eligibility,
  duplicate status, parser result, and mode-specific submission rules.
- Do not broadcast competitive or cooperative guesses before the round barrier
  resolves.
- Preserve the prior valid room state if an action is rejected.
- Treat local-storage data as untrusted and validate it before resume.
- The shared question bank is public client data; do not represent it as secret.

## Verification

Add focused tests for:

- Parser precedence, suffixes, grouping, scientific notation, Unicode
  operators, parentheses, and all rejected-input boundaries.
- Inclusive 1.1×, 2×, and 10× verdict boundaries, high/low symmetry, and
  numerically extreme values.
- Unique IDs, tier counts, source metadata, and question derivations.
- Solo progression, no-repeat selection, current-run recovery, and best-score
  updates.
- Competitive and cooperative seeded sequences, hidden-until-ready reveals,
  elimination, geometric-mean aggregation, duplicate/stale/invalid submissions,
  departures, and 12-question completion.
- Real-client multiplayer integration following existing game patterns.

Run applicable rule and integration tests, `npm run lint`, and `npm run build`.
Use Safari for gameplay checks, including 390px CSS width where applicable.
Record any gameplay or physical-device checks that remain untested; a passing
build does not prove gameplay.
