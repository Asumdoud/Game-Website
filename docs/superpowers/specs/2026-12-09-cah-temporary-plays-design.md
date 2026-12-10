# Cards Against Humanity Temporary Plays

**Status:** Approved by owner on 2026-12-09.

## Goal

Let players in a classic Cards Against Humanity match submit temporary, player-authored answer plays for the current round using a point wager. The room host opts in once at the start of the match. Temporary answer text is never saved to a reusable deck.

## Non-goals

- No permanent custom cards or shared **Custom Cards** pack.
- No join-time submission prompt, host approval queue, or custom-card removal UI.
- No persistent storage or database for player-authored cards.
- No temporary plays in solo Practice, which has no judging or score pool.
- No change to existing CAH rules, ordinary hand plays, or the optional second-play wager except that a temporary play cannot be combined with that second-play wager.

## Match and round flow

1. The host starts a classic match. The first prompt is shown, but answer submissions wait until the host explicitly chooses **Allow temporary plays** or **Use normal hands only**.
2. The server records this choice for the match. It cannot be changed during that match; a new match starts with a new decision. If the host has not chosen, regular and temporary submissions are both rejected. If the host disconnects before choosing, the current host may decide using the existing host-transfer behavior.
3. If enabled, temporary plays are available in every round. The player may submit one temporary play instead of their normal hand-based play. It contains exactly as many answer-card texts as the current prompt's Pick count (1, 2, or 3), and uses one wager for the complete play, not one wager per answer.
4. The temporary play enters the existing anonymous submission and judging flow. The host does not approve it. Its author and wager remain server-side until scoring; player identity remains hidden during judging as it is for ordinary plays.
5. Temporary answer text exists only in the current match's in-memory game state. It is not dealt into hands, added to draw/discard piles, or reused in later rounds. It remains available for the result view, then is discarded when the next round begins; it is also cleared if the match/room is canceled or ended.
6. A player can submit only one primary play per round. A temporary play cannot be combined with the existing optional wagered second hand-play. Ordinary hand plays and their existing second-play wager remain unchanged.

## Wager and scoring

`roundsPlayed` is the number of rounds already resolved with a winner before the current round. Canceled rounds do not increment this count. The count resets for each new match.

The temporary-play wager is:

```text
max(1, ceil(roundsPlayed / 3 - 1))
```

The cost is fixed for the round. Examples:

- Before the first resolved round, `roundsPlayed = 0`, so the minimum wager is 1.
- After 10 resolved rounds, the wager is `ceil(10 / 3 - 1) = 3`.

The player must have at least the wager amount in their score. The server deducts it when accepting the temporary play. Match scores reset to zero, so no player can afford the minimum wager in round one; the feature first becomes usable after a player earns a point.

If the temporary play wins, its author is awarded the wager plus 1 point total (the stake returned plus the normal round-winning point). If it loses, the wager is forfeited and is not added to another player's pot. The existing pot from ordinary second-play wagers remains separate and continues to be awarded under the existing rules; it never includes a temporary-play wager. If a submitted temporary play is invalidated before judging because its round is canceled or the submitter leaves, its unresolved wager is refunded.

## Server and client responsibilities

- `server/games/cards-game.js` owns the rounds-played count, the match-wide host decision, wager calculation, temporary-play validation, anonymity, wager settlement, and cleanup. Temporary plays should be marked distinctly from cards drawn from the normal answer deck so round cleanup never places them in a reusable discard pile.
- `server/index.js` routes the host's one-time decision and player temporary-play actions through the existing authenticated Socket.IO action path. The server rejects decisions from non-hosts, submissions before the decision, submissions when disabled, non-Classic use, incorrect Pick counts, empty/oversized text, insufficient scores, duplicate primary submissions, and submissions outside the normal submit phase.
- `client/src/games/CardGame.jsx` presents the first-round host choice, waiting state for other players, and a temporary-play form with one text input per required Pick. It shows the current wager and explains insufficient score. The choice is shown as fixed for the rest of the match; the form is shown only during submission phases and when temporary plays are enabled.
- Each answer text is trimmed, must be non-empty, and is limited to 500 characters; the server enforces the same bound. React renders card text as text, not HTML.
- No new storage, service, dependency, or deployment configuration is introduced. Existing access/session and Socket.IO origin protections remain in force.

## Verification

### Rules and server integration

- Wager boundaries: 0, 1, 6, 7, and 10 completed rounds; minimum wager; round count reset per match; canceled rounds do not count.
- Host-only decision, explicit decision required before submissions, decision fixed across all rounds, and reset for a new match.
- Classic-only behavior; Practice remains unchanged.
- Exact Pick 1/2/3 text count, empty/oversized input rejection, insufficient-score rejection, one primary submission, submit-phase enforcement, and rejection when disabled.
- Temporary plays remain anonymous during judging; author receives wager plus 1 only if that play wins; losing stake is forfeited; temporary stakes never enter the ordinary pot; canceled/unresolved plays refund their stakes.
- Temporary text remains visible on the result screen but is not dealt or reshuffled into a later round; ordinary hands, scoring, and the existing second-play wager still pass their existing tests.

### UI and project checks

- Verify first-round host choice, waiting state, fixed match setting, Pick-sized input, wager display, and submit/reveal states in Safari at the 390px mobile CSS size. The owner has waived local Safari desktop checks project-wide; do not make them a completion gate.
- Run the applicable CAH rule and real-client integration tests, then `npm test`, `npm run lint`, `npm run build`, and `git diff --check`.
- Update `README.md`, `IMPLEMENTATION_PROGRESS.md`, and `RESUME.md` with the implemented behavior and exact verification evidence. Do not claim untested browser or hosted behavior.
