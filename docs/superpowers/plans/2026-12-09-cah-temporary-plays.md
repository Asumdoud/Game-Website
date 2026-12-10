# CAH Temporary Wagered Plays Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add anonymous, match-scoped temporary answer plays to classic Cards Against Humanity, with a one-time host choice and a wager settled by the existing judge flow.

**Architecture:** Keep all temporary play data in the in-memory CAH game state and route actions through `cardAction` and the existing authenticated Socket.IO `action` event. The host makes a one-time first-round choice; temporary answers use the existing anonymous submission/reveal path but are marked so cleanup never returns their text to reusable deck piles. Track resolved rounds and temporary wagers separately from the existing second-play wager pot.

**Tech Stack:** Node.js ESM, Socket.IO, Node built-in test runner, React, CSS.

**Spec:** `docs/superpowers/specs/2026-12-09-cah-temporary-plays-design.md`

## Global Constraints

- Classic matches only; solo Practice is unchanged.
- The host chooses **Allow temporary plays** or **Use normal hands only** during the first round; no submissions are accepted before the choice, and the decision cannot change until a new match.
- A temporary submission replaces the player's primary hand play and contains exactly the current prompt's Pick count of answer texts; it cannot be combined with the optional second hand-play wager.
- Calculate the wager as `max(1, ceil(roundsPlayed / 3 - 1))`, where `roundsPlayed` counts only rounds already resolved with a winner in the current match.
- Deduct the wager on acceptance. A winning temporary play gets its stake back plus the normal round point; a losing stake is forfeited and never enters the ordinary wager pot. Refund unresolved stakes when the round or match is canceled before judging.
- Temporary text remains visible through results, then is discarded. It is never added to hands or reusable draw/discard piles and is never stored persistently.
- Each answer is trimmed, non-empty and at most 500 characters; the server enforces all three constraints.
- Add no database, persistent store, dependency, permanent cards, **Custom Cards** pack, approval queue, join-time prompt or card-removal UI. Do not deploy, push or merge; the implementation remains local.

## File Structure

- `server/games/cards-game.js` — owns match choice, wager calculation, resolved-round count, temporary play validation/scoring, and refunds/deck cleanup.
- `server/index.js` — keeps the existing authenticated card-action route and refunds unresolved wagers before the host returns a card match to the lobby.
- `server/cards-rules.test.js` — tests pure wager boundaries and server-authoritative card rules.
- `server/card-catalog.test.js` — explicitly chooses normal hands for its existing bot-driven classic match.
- `server/cards.integration.test.js` — exercises the new choice and temporary-play lifecycle through real Socket.IO clients.
- `server/game.test.js` — keeps its generic CAH Socket.IO flow aligned with the host's required first-round choice.
- `client/src/games/CardGame.jsx` and `client/src/index.css` — first-round host choice, waiting state, temporary answer form, wager explanation and result payout.
- `README.md`, `docs/requirements.md`, `IMPLEMENTATION_PROGRESS.md`, and `RESUME.md` — user-facing behavior, durable clarification, honest game matrix and exact continuation/verification checkpoint.

---

### Task 1: Add the match-wide choice and wager foundation

**Files:**
- Modify: `server/games/cards-game.js`
- Modify: `server/cards-rules.test.js`
- Modify: `server/card-catalog.test.js`
- Modify: `server/cards.integration.test.js`
- Modify: `server/game.test.js`

**Interfaces:**
- Produce `temporaryPlayWager(roundsPlayed)`, returning `max(1, Math.ceil(roundsPlayed / 3 - 1))`.
- Store `game.temporaryPlaysEnabled` as `null` until the host chooses, then as a boolean for the match; initialize `game.roundsPlayed` to `0` in `startCards`.
- Accept `{ type: 'temporary-choice', roundId, allow }` through `cardAction`. `allow` must be a boolean; only the current `room.hostId` may set it, once, in a classic match.
- Expose `temporaryPlaysEnabled`, `roundsPlayed`, and the current `temporaryWager` in `cardView` so all clients render the same authoritative state.

- [ ] **Step 1: Write failing rules tests for wager values and the first-round decision.** Import `temporaryPlayWager` in `cards-rules.test.js` and assert the exact boundary values. Add a host-choice test that starts a match, rejects a non-host choice and a normal submission before choice, rejects a non-boolean `allow`, accepts the host's `false` choice, rejects a second choice, and permits an ordinary hand play afterward. In a separate fresh match, transfer `room.hostId` to another connected player before any decision and assert that this current host—not a cached original host—can decide. With a bot match, assert `cardsTick` does not make bots submit before a choice and resumes after the host chooses.

```js
test('temporary wager uses resolved rounds and never falls below one', () => {
  assert.deepEqual(
    [0, 1, 6, 7, 10].map(temporaryPlayWager),
    [1, 1, 1, 2, 3],
  )
})
```

- [ ] **Step 2: Run the focused rules test and confirm the missing behavior fails.**

Run: `npm run test --workspace server -- cards-rules.test.js`
Expected: the new import/action test fails because the helper and match-choice behavior do not exist yet.

- [ ] **Step 3: Implement the helper and match state.** Initialize `roundsPlayed` and `temporaryPlaysEnabled` in `startCards`; calculate the exposed wager from the resolved-round count. In `cardAction`, handle `temporary-choice` only when the round ID matches, the game is classic, `allow` is boolean, the sender is the current host and no decision has been recorded. Reject `submit` while the choice is `null`. Make `cardsTick` defer Rando submissions until a classic match has a decision, so bots cannot bypass the gate.

- [ ] **Step 4: Make existing classic tests opt into normal hands explicitly.** Add a test helper in `cards-rules.test.js` that calls `startCards` and then has `room.players.find((p) => p.id === room.hostId)` send `{ type: 'temporary-choice', roundId: room.game.roundId, allow: false }`. Use it in rules tests that exercise classic submissions. In `card-catalog.test.js`, make its human host choose `allow: false` before the bot-driven rounds. Update the existing Socket.IO flows in `cards.integration.test.js` and `game.test.js` to make the same explicit host decision before submitting. Leave Practice tests without a choice.

- [ ] **Step 5: Re-run the rules, catalog and integration tests.**

Run: `npm run test --workspace server -- cards-rules.test.js card-catalog.test.js cards.integration.test.js game.test.js`
Expected: all four files pass; Practice remains unchanged, and the existing classic flows cannot submit until the host chooses.

- [ ] **Step 6: Commit the isolated server-rule foundation.**

```bash
git add server/games/cards-game.js server/cards-rules.test.js server/card-catalog.test.js server/cards.integration.test.js server/game.test.js
GIT_EDITOR=true git commit -m "feat(cards): require a match-wide temporary play choice"
```

### Task 2: Implement temporary submissions, scoring and deck isolation

**Files:**
- Modify: `server/games/cards-game.js`
- Modify: `server/cards-rules.test.js`

**Interfaces:**
- Accept `{ type: 'temporary-submit', roundId, texts }` only in an enabled classic match's `submit` phase, from a non-Czar without an existing play.
- Store a temporary submission with the same `cards` text shape consumed by existing reveal code plus `temporary: true`, `temporaryWager`, and `temporaryWagerResolved: false`. Do not create physical card IDs or modify the player's hand.
- Add `temporaryWager` to the winner result only after reveal. Keep temporary markers, author and wager out of judging submissions; preserve existing author reveal behavior after judging.
- Increment `roundsPlayed` exactly once in `chooseWinner`; do not increment it in `beginCardRound` or cancellation paths.
- Export `refundTemporaryWagers(room, departingPlayer = null)`. With no second argument, refund unresolved temporary submissions belonging to current room players; with a departing player, refund only that player's unresolved stake to the supplied player object. Mark each refunded stake resolved so later cleanup cannot refund it twice.

- [ ] **Step 1: Add failing rule tests for Pick-sized anonymous temporary plays and invalid input.** For Pick 1, 2 and 3 prompts, submit arrays of respectively one, two and three temporary answer texts. Check that the play enters the ordinary judge phase anonymously, that stored text is trimmed, and that it does not remove cards from the player's hand. Add rejection cases for disabled temporary plays, an unset host decision, Practice mode, a Czar submission, a non-submit phase, the wrong number of texts, non-string/empty/whitespace-only text, 501-character text, insufficient score, a second primary play, and `extraCardIds` supplied with a temporary submission. Confirm a 500-character answer is accepted.

```js
test('Pick 1/2/3 temporary plays use exactly the prompt count and stay anonymous', () => {
  for (const pick of [1, 2, 3]) {
    const r = table(3)
    startCards(r, 0, () => 0.5)
    cardAction(r, r.players[0], {
      type: 'temporary-choice', roundId: r.game.roundId, allow: true,
    })
    r.game.promptPile.push(packs.classic.prompts.find((p) => p.pick === pick))
    beginCardRound(r, 1)
    const submitter = r.players.find((p) => p.id !== r.game.czarId)
    submitter.score = 10
    const handBefore = submitter.hand.map((card) => card.id)
    cardAction(r, submitter, {
      type: 'temporary-submit', roundId: r.game.roundId,
      texts: Array.from({ length: pick }, (_, i) => `  temporary ${i + 1}  `),
    })
    const play = r.game.submissions.find((entry) => entry.playerId === submitter.id)
    assert.equal(play.cards.length, pick)
    assert.ok(play.cards.every((card, i) => card.text === `temporary ${i + 1}`))
    assert.deepEqual(submitter.hand.map((card) => card.id), handBefore)
    const other = r.players.find((p) => p.id !== r.game.czarId && p.id !== submitter.id)
    cardAction(r, other, {
      type: 'submit', roundId: r.game.roundId,
      cardIds: other.hand.slice(0, pick).map((card) => card.id),
    })
    assert.equal(r.phase, 'judge')
    assert.ok(cardView(r, submitter).submissions.every((entry) => entry.playerId === undefined))
  }
})
```

- [ ] **Step 2: Run the focused rules file and confirm these cases fail before implementation.**

Run: `npm run test --workspace server -- cards-rules.test.js`
Expected: the temporary action is rejected as unavailable and the new validation assertions fail.

- [ ] **Step 3: Implement temporary submission validation and stake deduction.** Validate the exact Pick-sized text array, trim each string, reject empty or over-500-character values, require enough score for `temporaryPlayWager(game.roundsPlayed)`, and deduct that amount only after every check passes. Reject a second primary play and do not accept `extraCardIds` on this action. Add one anonymous submission and pass it to the existing `readyToJudge` flow.

- [ ] **Step 4: Settle score without mixing wager types.** In `chooseWinner`, award the usual round point and existing ordinary `winnerPot` as before. If the chosen submission is temporary, add its own wager back to the winner; never include temporary stakes in `game.wagers` or `winnerPot`. Mark every temporary stake in the round resolved so losing stakes remain forfeited. Increment `roundsPlayed` only after a valid winner is selected; assert one increment after judging and no increment when starting the next round. Add a case where a temporary play wins while another player has an ordinary second-play wager, proving the temporary author gets their stake back plus the round point and the ordinary pot remains a separate award. Expose the winning temporary stake in the result view without identifying temporary submissions during judging.

- [ ] **Step 5: Keep temporary text out of the reusable deck and refund departures/cancellations.** In `beginCardRound`, discard only non-temporary submitted cards. Apply the same filter in `cardLeave`; refund a departing submitter's unresolved stake before removing their submission, and refund all remaining unresolved stakes when the Czar's departure voids a round or the table drops below three seats. Use the idempotent `refundTemporaryWagers` helper. Update the physical-deck test helper to count only non-temporary submissions. Add assertions that a temporary answer remains on the result view, is absent from the next round's prompt/hand/draw/discard data, and does not change the physical deck count. Verify the ordinary second-play wager remains separate. Test that submitter departure refunds once, canceled rounds do not increment `roundsPlayed`, and judged winning/losing stakes are never refunded.

- [ ] **Step 6: Run the CAH rules and catalog suites.**

Run: `npm run test --workspace server -- cards-rules.test.js card-catalog.test.js`
Expected: Pick 1/2/3, anonymity, stake/payout/loss, cleanup, departure/cancellation refunds, physical-deck conservation and ordinary wager assertions all pass.

- [ ] **Step 7: Commit the temporary play rules.**

```bash
git add server/games/cards-game.js server/cards-rules.test.js
GIT_EDITOR=true git commit -m "feat(cards): add anonymous temporary wagered plays"
```

### Task 3: Refund host-canceled wagers and verify the Socket.IO lifecycle

**Files:**
- Modify: `server/index.js`
- Modify: `server/cards.integration.test.js`

**Interfaces:**
- Consume Task 2's `refundTemporaryWagers(room)` helper before the host's `lobby` action clears `room.game`.
- Keep this on the existing authenticated card-action route; do not add a second or unauthenticated socket route.

- [ ] **Step 1: Add failing real-client coverage for host cancellation.** Use the existing spawned server and Socket.IO `request` helper in `cards.integration.test.js`. Start a three-client classic match, have the host allow temporary plays, ensure the submitter can afford the wager, submit an unresolved temporary play, then have the host return to the lobby. Assert that the submitter's stake is restored and that starting a fresh match resets `temporaryPlaysEnabled` to `null` and `roundsPlayed` to `0`.

- [ ] **Step 2: Run the focused integration file and confirm the lobby-refund test fails.**

Run: `npm run test --workspace server -- cards.integration.test.js`
Expected: the socket lifecycle reproduces the unresolved stake remaining deducted after host cancellation.

- [ ] **Step 3: Refund before host lobby cancellation.** Import `refundTemporaryWagers` in `server/index.js` and call it in the existing host-only `data.type === 'lobby'` branch before setting `room.phase = 'lobby'` and `room.game = null`.

- [ ] **Step 4: Add real-client coverage for the full match lifecycle.** With three clients, assert that a non-host cannot choose, ordinary submission is rejected before the choice, and the host's `allow: true` decision appears in every client's state. After advancing rounds, assert the choice remains `true` and a second choice is rejected. Resolve rounds so a non-Czar earns a point, then submit a temporary Pick-sized play in a later round; assert it is anonymous during judging and its author receives the stake back plus one point if it wins. Cover the host lobby refund and new-match reset described above.

```js
const result = await request(playerSocket, 'action', {
  type: 'temporary-submit',
  roundId: playerSocket.state.game.roundId,
  texts: Array.from({ length: playerSocket.state.game.pick }, (_, i) => `temp ${i + 1}`),
})
assert.equal(result.error, undefined)
```

- [ ] **Step 5: Run all focused CAH tests.**

Run: `npm run test --workspace server -- cards-rules.test.js card-catalog.test.js cards.integration.test.js`
Expected: the socket-level choice, temporary win, lobby refund, match reset, Practice, and pre-existing CAH flows all pass.

- [ ] **Step 6: Commit server lifecycle and integration coverage.**

```bash
git add server/games/cards-game.js server/index.js server/cards-rules.test.js server/cards.integration.test.js
GIT_EDITOR=true git commit -m "test(cards): cover temporary play cancellation and socket flow"
```

### Task 4: Add the first-round decision and temporary-play interface

**Files:**
- Modify: `client/src/games/CardGame.jsx`
- Modify: `client/src/index.css`
- Add: `client/src/games/CardGame.test.js`

**Interfaces:**
- Read `game.temporaryPlaysEnabled`, `game.temporaryWager`, `game.roundsPlayed`, `game.pick`, and the existing `submitted` state from `cardView`.
- Send `{ type: 'temporary-choice', roundId, allow }` using the existing `action` callback.
- Send `{ type: 'temporary-submit', roundId, texts }` using the existing `action` callback.
- Keep temporary submissions inside the same anonymous `card-plays` judge UI; only the revealed winner's result may explain the returned temporary stake.

- [ ] **Step 1: Add dependency-free SSR regression tests.** Use Node's built-in test runner, the existing Vite SSR loader, and `react-dom/server` to test the host-only unresolved choice, the non-host waiting state, Practice exclusion, and a visible fixed-setting status after either host decision. Add no test dependency.

Run from the repository root: `node --test client/src/games/CardGame.test.js`
Expected: the new first-round choice assertion fails because the choice UI is not implemented yet.

- [ ] **Step 2: Render the unresolved host choice and waiting state, then keep the decision visible.** While a classic game has `temporaryPlaysEnabled === null`, show only the host two buttons, **Allow temporary plays** and **Use normal hands only**. Show non-host players a waiting notice. Hide all hand and temporary submission controls until the choice has been made. Once decided, show every player a non-interactive status that identifies either **Temporary plays enabled for this match** or **Normal hands only for this match** throughout the match; do not render a way to change it. Do not render the decision or status in Practice.

- [ ] **Step 3: Add a temporary-play selector and Pick-sized text inputs.** When the host allowed temporary plays, offer a mutually exclusive choice between using the normal hand and writing the temporary play. Render exactly `game.pick` labeled inputs; trim input before sending, enforce `maxLength={500}`, and reset temporary text and hand selection when `game.roundId` changes. Do not show the existing second-play wager option while temporary mode is selected.

- [ ] **Step 4: Show affordability and submit feedback.** Display the authoritative wager and current player score. Disable temporary submission when disconnected, any trimmed answer is empty, the input count differs from Pick, or the player's score is below the wager; explain the insufficient-score state without hiding the form. The server remains authoritative for validation.

- [ ] **Step 5: Explain the result without leaking judge information.** Keep temporary plays visually indistinguishable from normal submissions during judging. On reveal, distinguish the returned temporary stake from the ordinary wager pot and the normal round point. Preserve the existing text-only React rendering so player-authored content is never treated as HTML.

- [ ] **Step 6: Add restrained responsive styles, run SSR tests, and run client build/lint.** Add only the selectors needed for the decision, form, and wager notice, matching the current CAH card styles and mobile breakpoints.

Run: `node --test client/src/games/CardGame.test.js && npm run lint && npm run build`
Expected: the UI render regressions pass, lint is clean, and the client production build completes without a new warning caused by this feature.

- [ ] **Step 7: Verify the real UI in Safari at 390px CSS width.** Local Safari desktop checks are waived project-wide by the owner and are not a completion gate. Use Safari through the JavaScript computer-use route required by `AGENTS.md`. Start a classic room with a host and two players; verify host-only choice and waiting state, a normal-hands-only decision, the fixed decision on later rounds, the temporary form with the correct Pick count after an earned point, anonymous judging, and the winner payout. Verify the responsive layout at 390px using `client/qa/responsive.html`. Record any view or gameplay behavior that could not be verified; do not substitute an Opera or third-party browser.

- [ ] **Step 8: Commit the UI.**

```bash
git add client/src/games/CardGame.jsx client/src/games/CardGame.test.js client/src/index.css
GIT_EDITOR=true git commit -m "feat(cards): add temporary play controls"
```

### Task 5: Update project records and run final verification

**Files:**
- Modify: `README.md`
- Modify: `docs/requirements.md`
- Modify: `IMPLEMENTATION_PROGRESS.md`
- Modify: `RESUME.md`

- [ ] **Step 1: Document the user-facing rule in the README.** Add to the Cards Against Humanity mode description that the host may enable match-wide temporary answer plays, each play wagers `max(1, ceil(roundsPlayed / 3 - 1))` based only on resolved rounds, a winning play returns its stake plus the round point, and unresolved wagers are refunded if the round is canceled. State that temporary text is not saved or added to a reusable pack.

- [ ] **Step 2: Record the clarification and matrix status.** Add a dated CAH clarification in `docs/requirements.md` pointing to the approved spec. Update the CAH row in `IMPLEMENTATION_PROGRESS.md` with the implemented choice, wager, payout/refund and ephemeral-text behavior, while leaving the broader catalog and game-mode gaps open.

- [ ] **Step 3: Write an exact continuation checkpoint in `RESUME.md`.** Add a dated section stating the files changed, the precise behavior, whether implementation is complete, the exact commands run and their outcomes, 390px Safari findings, the owner-waived local desktop check, any untested cases, and the next action. Do not claim hosted, physical-mobile or gameplay behavior that was not observed.

- [ ] **Step 4: Run the full verification set.**

Run these commands from the repository root:

```bash
npm test
node --test client/src/games/CardGame.test.js
npm run lint
npm run build
git diff --check
git --no-optional-locks status --short
```

Expected: all server tests and the UI SSR regression tests pass, project lint/build succeed, and `git diff --check` reports no whitespace errors. Review status and stage only the explicit CAH feature/documentation files; preserve all pre-existing untracked `openfront/* 2` files.

- [ ] **Step 5: Commit the documentation and verification checkpoint.**

```bash
git add README.md docs/requirements.md IMPLEMENTATION_PROGRESS.md RESUME.md
git commit -m "docs(cards): record temporary play rules and verification"
```

## Self-Review Against the Spec

- Match choice: covered in Tasks 1, 3 and 4, including host authorization, boolean validation, pre-choice gating, transfer to the current host, fixed decision, Practice exclusion and reset for a new match.
- Scope: classic-only handling and unchanged Practice are covered in Tasks 1–3; permanent/shared cards, approvals, persistence and removal UI are explicitly excluded.
- Submission: Pick 1/2/3, one primary play, trimming, 500-character bound, affordability, Practice/submit-phase/Czar/duplicate gating and no combination with the second-play wager are covered in Task 2.
- Privacy and cleanup: anonymous judging, result reveal, temporary text isolation from hands/deck piles, departure/canceled-round refunds and host lobby return are covered in Tasks 2–4.
- Economy: formula boundaries, stake deduction, winning stake return plus round point, forfeited losing stake, separate ordinary pot and resolved-round-only counting are covered in Tasks 1–3.
- Delivery: The UI SSR regressions, 390px Safari check, repository test/lint/build/diff commands, README updates, matrix honesty and continuation records are covered in Tasks 4–5. Local Safari desktop checks are waived project-wide by the owner.
- Interface names are consistent throughout: `temporaryPlayWager(roundsPlayed)`, `temporary-choice`, `temporary-submit`, `game.temporaryPlaysEnabled`, `game.roundsPlayed`, `game.temporaryWager`, and `refundTemporaryWagers(room, departingPlayer = null)`.
