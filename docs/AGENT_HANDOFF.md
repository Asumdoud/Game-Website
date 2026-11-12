# Shared work with the owner's friend and their agent

The owner has a friend contributing to this same project, with a more available agent and higher usage limit. That agent is a useful partner for external setup and large tasks. Its identity, branch, and coordination channel have not been specified. Do not infer who it is or send it messages without the owner's instruction. No subagents were spawned for this task.

## Coordination contract
- Owner requested main integration on2026-11-12. Current continuation branch is now `main`; inspect RESUME.md/Git for the exact checkpoint. The original feature branch through64321f8 and friend’s main96abf0b histories remain intact; do not rewrite them or force-push.
- Before integration, fetch and compare origin/main and open branches/PRs. Initial main was 59c2286. Preserve concurrent work and verify conflicts against both implementations.
- Work can be shared through committed requirements, this handoff, game modules, and PRs if requested. Keep credentials out of Git. The owner authorized the small copied media set in this private branch; do not add other media without its recorded permission/provenance.
- Read RESUME.md for the latest actual state. IMPLEMENTATION_PROGRESS.md is the game checklist; docs/requirements.md has the clarified scope/reference evidence.

## Good independent areas for the friend's agent
These are **suggested handoff tasks**, not assignments that have been sent:
1. Inventory all official interactive Google Doodles and Google Search games into a finite dated manifest; inspect reference mechanics and license status. Do not replace that collection with three examples.
2. Inspect and integrate full OpenFront under its AGPL/source-offer and asset rules, on a separate branch. Current Frontier is deliberately independent and must remain available.
3. Identify actual permitted separate instrument stems for Layered/Bandle. Mixed-song copies are already bundled; a live Jellyfin API is optional rather than required. Do not modify originals, commit keys, or bulk-transfer the library.
4. Prepare hosting options (private Umbrel vs cloud Node/WebSocket host), account/domain setup and production media connectivity; no deployment until owner requests it.
5. Refine the eight automatic Rhythm Plus maps and compare remaining V2 reference behavior (official site/wiki). Core timing/holds/scoring/editor is implemented; broader parity remains open. Preserve exclusive audio behavior.

## Interfaces to avoid collisions
- Core integration: shared/catalog.mjs, client/src/App.jsx, client/src/club/, server/index.js are being changed in this branch. Coordinate merges deliberately.
- New independent game rules can live in shared/<game>-rules.mjs, server/games/<game>.js, client/src/games/<Game>.jsx with tests. Suggest integration patch rather than editing App.jsx simultaneously.
- Every new game uses the shared Afterhours theme. Audio-clue/rhythm games declare `audioFocus: 'exclusive'` and a canonical id; `useGameAudioFocus` hides/pauses the persistent player. No background music during Songless, Bandle/Layered, Rhythm Plus, or equivalent games.

## Updated concrete stage2 status
- Stage1 signed commit: a2b5ce5. Stage2 signed commit8e7f4d2 is pushed to private origin/codex/game-club-expansion and adds Rhythm Plus and eight copied recordings/draft charts. The owner explicitly authorized copying a small fun selection to the private GitHub repo; no need to transfer the whole library. Whole-library permission question was answered then narrowed in quantity.
- Production shared-password gate protects HTTP app/media and Socket.IO; npm start requires CLUB_PASSWORD. Local dev stays loopback. Hosting remains undone; private HTTPS service configuration is a useful external task.
- Media now lives in private-media/ and player uses /api/library. Keep originals/staging recoverable; no deletions. Avoid public raw/Pages media URLs. Exact GitHub push state is recorded in RESUME.md; inspect it rather than assuming.
- High-value follow-up: manually refine automatic song charts, add permitted stems for Layered/Bandle, implement remaining Play Daily games and full reference-specific modes.

## Latest local continuation —2026-11-11
Stage3 signed b176cc6 and stage4 CAH work are local; inspect RESUME.md/git log for exact current hash before integration. Stage4 adds original card rules, bots/practice, official printable and all42 published Xyzzy packs, 34passing tests and Safari390px QA. No Subframe edits (owner canceled it). Backend provider still undecided, frontend Cloudflare Pages. Preserve data-license attribution and distinguish historic decks from unverified current retail/custom decks. No new push/deploy/assignment sent.

Stage5 signed local b682c82 adds Traffic Jam solo (saved3stage routes), competitive race and shared co-op with original solver-verified puzzles.40tests pass, Safari solo390px/drag and2clientco-op/host-transfer verified. Next Air Hockey reference inspection, not paddle-hockey assumptions. No newpush/deployment. Read current RESUME.md before editing integration files.

Stage6 signed local12ad97c adds Air Hockey sliding-key solo/races/co-op,12 original BFS-verified13×13 mazes, and shared staged-run/room/timer components with Traffic Jam save compatibility.46tests pass; Safari full solo/keyboard/390px swipe,2clientco-op/host transfer and old Traffic result verified. No push/deployment. Next Coin Maze reference inspection; inspect actual chaser rules before coding. All remaining requirements still in matrix.


Stage7 Coin Maze core is implemented/verified locally; read RESUME.md/git log for the commit.54tests pass plus Safari full solo,390px visuals/swipe,2-client co-op/host/catch and legacy Air/Traffic results. Do not push/deploy. Latest owner priority is full reference copying and closest visual fidelity for the listed games; docs/REFERENCE_FIDELITY.md records exact gaps and next sequence. Close procedural/stage/clock/results differences before presenting Coin/Air/Traffic as complete copies. New route hash fixes variety while preserving version1 saves. No friend/subagent assignment sent.


Stage8 signed local33f972f refreshes CAH from the actual live52-pack Xyzzy View Cards catalog (718black/2,695white identities), preserving42 archived packs and adding600 official free Family printable cards. Select all52/View cards/search/type/pagination in lobby/live; private allowed-origin catalog API; equivalent-wording dedup keeps source records and Pick/Draw variants.59tests/lint/build passed, both importers reproduce; Safari two local bot rounds plus390px viewer verified. Reference all-packs/viewer inspected, not completed reference rounds. Read docs/STAGE_8.md/server/data/README.md and RESUME.md for exact commit. Remaining official outlined-glyph base PDFs need validated OCR; remaining CAH rules/visuals/co-op and full collection stay open. No new push/merge/deploy or friend-agent assignment.


Stage9 Word Hunt is verified and saved as signed local88434d7; read current RESUME.md/git log for commit. Owner now permits any unfinished listed game; next Tile Fit, not mandatory CAH-only continuation.120s adjacent/no-reuse word paths,3same-letter shuffles, length scores, public-domain171,108-word lexicon, saved solo and authoritative private race/shared co-op.67tests/lint/build pass; Safari full solo/race/co-op/390px/drag/keyboard/host/recovery/results.1s server clock samples correct background-tab display lag. Lazy dictionary chunk~479KBgzip triggers expected size advisory; hub remains separately bundled. No exact lexicon/generator or physical touch/hosted parity claim. Source notices in shared/data/, stage evidence in docs/STAGE_9.md. All remaining games/modes/fidelity work retained. No push/deployment or assignments sent.


Stage10 Tile Fit verified and saved as signed local18d77a3; current exact source hash in RESUME.md/git log.9×9 continuous tray, full clear/combo/perfect/oversized loop, solo save/best and authoritative same-sequence private races/shared co-op.76tests/lint/build pass, Safari full solo/co-op/390px/drag/keyboard/large-piece/recovery/host/results. Race Alice naturally finished3720/33; background Bob ended left/retired, so two natural browser finishes not claimed (real-client integration proves both). Existing60sreconnectgrace remains. Original code/art/generation, oversized connected-growth distribution differs from reference. Next unfinished game /fermi; inspect exact title/rules in Safari before full implementation with verified data/safe arithmetic parser. No push/deployment/agent assignment; all broader gaps retained. See docs/STAGE_10.md.


## Main integration supersedes historical branch status — 2026-11-12
Owner explicitly requested merge with main. Fetched and preserved friend’s OpenFront PR #2 (96abf0b/2cf6d8c) plus all stages through64321f8. OpenFront remains a separate application in openfront/, unmodified by conflict resolution; original Frontier is retained instead of being silently replaced. Shelf offers an explicit configurable separate-app launch. No configured URL means an explicitly labeled official-site link, which does not count as local reference completion. Runtime declared Node>=24.15<25/npm>=12.1<13; full fork gameplay/build and shared private/theme/media/room integration remain open. Root hub76tests/lint/build and Safari desktop/light/dark/390px shelf checked. Deployment still forbidden without request. No messages sent to friend, no assignments made. Continue /fermi after integration unless owner directs otherwise; full collection/mode/fidelity gaps remain. See docs/MAIN_INTEGRATION.md and RESUME.md.
