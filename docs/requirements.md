# Requirements and reference evidence

## Block Blast mechanics research and desktop adaptation — 2026-12-14

The owner requested renaming Tile Fit to **Block Blast**, improving feedback/placement/keyboard interaction, reducing oversized pieces, and researching a good tile-fit loop while keeping this game desktop-first (not designed as a mobile game). The owner prohibited Safari testing and CUA use.

**Primary high-level reference:** Apple’s official [Block Blast listing](https://apps.apple.com/us/app/block-blast/id1617391485) (Hungry Studio, App Store ID 1617391485) describes colorful blocks on an 8×8 board, completing rows or columns, combos, planning ahead and endless high-score play. It does not document exact scoring formula, tray refill cadence or piece-generation distribution.

**Secondary detail only:** [Block-Blast.gg’s how-to-play page](https://block-blast.gg/how-to-play) describes its own independent, from-scratch, unaffiliated version. Its guide discusses a three-piece tray, fixed orientations/no rotation, simultaneous row/column clearing without gravity, loss when none of the tray pieces fits, mouse/keyboard placement, and a three-piece refill/fair-deal scheme. Those details are informative design guidance, not authoritative evidence of Hungry Studio’s implementation.

**Adaptation implemented:** new runs use an 8×8 board and simultaneous row/column clears; no 3×3 boxes, rotation or timer. The existing single-piece immediate tray refill, score-per-block, group-squared combo/perfect-clear bonus, connected seeded shape generator and solo/private-race/shared-co-op modes remain from Tile Fit. Oversized pieces are now 6–10 connected cells, previewed and added every20 placements. Version-1 saves retain the old9×9/box-clear rules; Block Blast and legacy best-score records are separated. Mouse placement is cursor-centered without a lift; the last valid target remains placeable when the pointer moves to the button. Keyboard navigation is clamped at the board edge. Landing, clear and score/combo motion includes reduced-motion handling.

This is an original desktop adaptation inspired by the official high-level loop, not a claim of exact rule, distribution, scoring, animation-timing or art parity. No new browser/gameplay validation was done for this revision. See `docs/STAGE_10.md` and `RESUME.md` for exact test/build status and limitations.

Owner requirements: Google Doc https://docs.google.com/document/d/1aWIEJNXAGgOwUm4HhfWUpLrKloLKHezU31Fhx6IrTak/edit (native connector read 2026-11-10, tab t.0). Goal: one website to play the group's games. Implementations must preserve core reference rules/controls/multiplayer; external links and placeholders do not satisfy scope. Use original/permitted code/assets and attribution. No deployment. Keep progress across credit interruptions.

Document list: all Play Daily games (https://playdaily.org/), Cards Against Humanity, Open Front, A Dark Room, Google text console adventure, Gartic Phone, ev.io, skribbl.io, The Google Sketches (Snake, Halloween, Minesweeper, etc.). Only hyperlinks in Doc: Play Daily, ev.io, skribbl.io.

Owner clarified: console adventure is 2018 blue-G letter hunt; **every interactive Google Doodle plus Search games**; music from permitted recordings/stems, check Jellyfin on Umbrel. Do not ask those identity questions again.

## Play Daily inventory as of 2026-11-10
- https://playdaily.org/krillion — 25 seconds, first valid answer locks; rare-answer tiers 10/15/30/60/85/100, 7-prompt classic, endless 3 air tanks (100 restores one), live synchronized rooms and duel. Reference AI validates uncatalogued answers; we must design a permitted equivalent or document/ask before reducing accepted answers.
- https://playdaily.org/krillocity — 30s per prompt, multiple unique accepted answers; same rarity tiers, distance 10m per point; 7-prompt daily UTC once/day plus 2–16-player races, public late joins and private configurations.
- https://playdaily.org/noillirk — common-answer survey scoring: 100 for #1, next 3 64, next 5 32, then 16/8/4; 7×25s; daily, classic, endless 3 balloons and live rooms.
- https://playdaily.org/otto — date-seeded daily crowded animal scene, clue species/scarf/hat/top/carried object; pan/zoom; +10s miss; three narrowing hints +60s each; give up; elapsed time survives reload; UTC once/day. Original art required.
- https://playdaily.org/color-logo — 3 logos per round, recolor using HSB; CIEDE2000 perceptual difference, score /10 each; 6 decks, recent avoidance. Need licensed logos or original rendering consistent with reference, not unrelated memory game.
- https://playdaily.org/size-it-up — reference/target outlines, target resize by corner or ruler/arrow keys, paired zoom, lock/reveal; 5 rounds weighted 1,1,2,3,3; within 5% full /100, factor 2≈37, factor4 zero; original silhouettes.
- https://playdaily.org/fermi — numeric estimation with units, arithmetic/suffix input, calculator/scratchpad; factor-of-10 survival streak, sources/derivation after guess, local best/current run.
- https://playdaily.org/songless — clips .1–30s, search title/artist, wrong answer -500, skip zero, 5-song increasingly difficult run /50k; time unlocked costs score (0.1s=10000,1s=6417,3s=5093,30s=3500); genre/artist/year/clean filters.
- https://playdaily.org/songless/multiplayer — shared 20s rounds auto-advance, same track, clip-length scoring + up to2500 speed, wrong -500; private invite/public rooms, late join eligibility at least10s left.
- Owner's Songless hard-mode request (2026-12-16): include more distinct artists than the entire standard catalog, favor less familiar songs, and disable artist search in both setup and answer search. Applies to solo and multiplayer. The owner states that the existing music integration is permitted for this website and its expansion. Apple's [public iTunes Search API terms](https://performance-partners.apple.com/search-api) limit preview use to promotional purposes; independent confirmation of any separate permission was not performed.
- https://playdaily.org/bandle — Layered linked in site navigation but returns404 on direct retrieval. Need archive/rule evidence. Do not invent mechanics; separate instrument stems required.
- https://playdaily.org/play/air-hockey — site description: collect keys in order then slide through unlocked exit. Need interactive inspection; do not implement standard two-paddle hockey by assumption.
- https://playdaily.org/play/coin-maze — collect every coin while evading a chaser. Need interactive inspection.
- https://playdaily.org/play/tile-fit — place tray blocks, oversized pieces, clear rows/columns/boxes. Need interactive inspection.
- https://playdaily.org/play/traffic-jam — free target car through three timed traffic puzzles. Need interactive inspection.
- https://playdaily.org/play/word-hunt — 4×4 word paths, three same-letter shuffles. Need interactive inspection.

## Other references inspected
https://garticphone.com/ confirms write → draw → describe → reveal loop.
https://skribbl.io/ confirms choose secret word, draw, others guess, timed rounds/scores; variants/settings and moderation exceed stage-one normal-mode implementation.
https://ev.io/ confirms FPS, team play, private rooms, respawn/abilities; complete gameplay inspection still required.
https://github.com/openfrontio/OpenFrontIO README/license: full territory RTS with resources, structures, alliances; source licensed AGPL-3.0, resources CC BY-SA4.0, separate proprietary license. Original Frontier covers only a tiny independent subset.
https://github.com/doublespeakgames/adarkroom: full upstream source MPL2.0. Local vendored source is integration, not external embed.
https://s3.amazonaws.com/cah/CAH_MainGame.pdf: official free printable core deck uses CC BY-NC-SA2.0. Must retain attribution/noncommercial/sharealike if imported; no blanket permission for all expansions. Current original sample packs retained.

## Repository review
main 59c2286; merged PR1 “Add lightweight multiplayer and solo game hub,” copilot/build-game-hub 0 ahead/1 behind; no issues, no open PRs. PR explicitly says sample cards and simplified Frontier are not the originals. No Discussions tab surfaced. Current-author Agents filter empty, not evidence no other agent exists. Another local Codex chat was prompt preparation and did not edit source. Recheck remote before any push/rebase.

## Additional owner requests during stage 1
- Add a universal visual theme across every game and a universal media player.
- Player must **hide and pause** for audio-dependent games like Songless/Bandle; restore its playlist/position on exit, do not mix clue audio with background music. Apply to rhythm games too.
- Add **Rhythm Plus** as another playable reference game. Research official game/rules before implementation.
- Owner asked how to host; answer informationally, do not deploy. Current single-instance Socket.IO backend + static Vite frontend; private group and Jellyfin media should stay private. Hosting choices/costs need current primary-source verification.

## Later media-source and privacy decisions (resolved)
Owner explicitly requested copying media from Umbrel and uploading to GitHub instead of depending on live originals. Owner confirmed the whole library was cleared, then clarified a small selection is sufficient. Entire website is private for friends. Eight verified copies now total41.9MiB in private-media; originals remain unchanged. A SHA256 manifest and import script record provenance. Upload to the private feature branch is authorized; site deployment is not. Do not expose these through public raw-file or Pages URLs. Production app, API/audio and Socket.IO handshakes now share a required password/session gate. No actual hosting password or Jellyfin key committed. Mixed recordings are not stems.

## Rhythm Plus evidence and stage2 boundary
Official https://rhythm-plus.com/ and https://wiki.rhythm-plus.com/ inspected:4 lanes using D/F/J/K or touch, held notes released at tail, map creation by playing along. Original implementation now has those core controls, timing judgments/combo/results, calibration and recording/editor/import/export. Eight copied tracks have editable automatic onset-detected beginner charts. Exact upstream grading and full V2 feature parity (including community/discovery/accounts/multiplayer/variable scroll events) remain open; no claim of total parity. Safari recorded a hold+tap chart then replayed for3 Perfect judgments; copied-song chart/audio and radio isolation verified. Browser mobile/import-export checks still open.

## Latest mode/design/hosting decisions
Frontend host is Cloudflare Pages; backend host not chosen. Do not deploy. Need a private Pages entry plus portable WebSocket/Node service; earlier recommendation of hosting both on one Node origin is superseded as the preferred hosting layout.

Owner requires **single-player and multiplayer for every game**. Social games need computer players **plus** practice modes (explicitly confirmed). Originally solo games need suitable competitive and cooperative options (owner answered “all”). Every existing implementation needs a mode audit; do not claim both just because the hub includes a mixture. Maintain missing modes in the progress matrix.

Design: after suggesting Bruno Simon's technology, owner explicitly corrected **“Dont make it 3d, just make it look good.”** Final direction: polished2D, consistent theme, responsive layouts. No need to add Three.js/WebGL or an immersive driving hub. No3D dependencies were added.

## CAH clarification — 2026-11-11
Owner: “the cards against humanity should be a direct copy of the original” and “search up cards and use those, as well as the cards available on pretendt youre xyzzy.” Use actual permitted card text and original defining rules; do not present renamed sample packs as completion. Optional bots/practice/co-op are owner-requested extensions, not substitutes for classic play.

Inspected upstream https://github.com/ajanata/PretendYoureXyzzy at 10525012c69c76d902148828ff946545563faf80. cah_cards.sql explicitly licenses its card database CC BY-NC-SA 3.0, with 42 active published packs (541 unique black/2,039 unique white); all imported with source metadata, Pick/Draw values, IDs and attribution. The source describes cards through Q3 2017 from a CAH-provided spreadsheet. Live PYX card-database license also checked at https://pyx-1.pretendyoure.xyz/zy/license.html. This does not establish permission for arbitrary user decks or every current paid expansion. Official current CAH site lists PYX as an online option and separately says expansions are not free downloads; retain these edition boundaries rather than inventing blanket permission. Official historic PDF remains separately licensed CC BY-NC-SA 2.0. No actual license blocker for these specific imported sources.

## Traffic Jam reference inspection —2026-11-11
https://playdaily.org/play/traffic-jam opened and played in Safari. Initial board6×6; cars/trucks lengths2/3, movement constrained to orientation and grid-snapped, fixed light/blocker squares; target exits right on row3. Play starts elapsed timer. Tried blocked and free drags; Reset restored current initial layout while total timer continued. Three timed stages advertised by primary page. Full reference stage2/3 and result screen not manually completed. Implementation uses original generated layouts and CSS cars rather than copying source/art/puzzle data; core three-stage solo plus owner-requested race/co-op extensions implemented. Do not invent exact reference difficulty/results parity.

## Air Hockey reference inspection —2026-11-11
Opened https://playdaily.org/play/air-hockey in Safari. Completed first stage by arrow keys:13×13 wall/ice grid, puck continues until blocked, active key collects then next becomes active, three keys unlock exit. Exiting advanced to stage2 while total timer continued; Reset in stage2 preserved total time. Reference has three timed stages; stage3/full final presentation was not manually completed. Implementation uses original13×13 maze layouts/CSS art/code, preserving that defining loop and adding owner-requested private races/shared co-op. Future-key passability/order is explicitly tested in our rules; exact reference animation timings/difficulty/results are not claimed.


## Coin Maze evidence and latest fidelity priority —2026-11-11
https://playdaily.org/play/coin-maze played again in Safari:17×17 maze, full-direction slides, coins collected along the entire path, chaser after first valid movement, catch restores current stage/coins while total time continues, stage1 completed into stage2. Published client module was inspected read-only in /private/tmp to establish timing:250ms slide;3/2.5/2s initial spawn;500/450/400ms shortest-path chase steps. Last-coin completion precedes a path collision; delayed catch/reset and win are scheduled. Downloaded reference JS was not copied into the repository. Hidden-tab pursuit pauses in solo reference; server modes are owner-requested extensions and keep authoritative live pursuit active.

Reference visual comparison in Safari light/dark: centered Coin Maze heading/subtitle; compact stage/time with separator and uppercase labels; rounded framed blue brick maze/dark corridors; round highlighted gold coins; blue round runner face; pill Reset. Current original reconstruction follows these visual features. It does not copy reference source, sprites or level layouts.

Owner’s latest steering: “focus more on the complete and total copying of the games already mentioned” and “make sure it looks as close visually as possible.” Prioritize faithful full rules/modes/progression/controls/permitted content and visual presentation over extra hub polish or more partial prototypes. Existing listed games remain the scope; do not add unrelated games. Keep the universal hub/theme/radio around reference-specific game surfaces. Generic reskins, simplified substitutes and broad ‘complete’ claims are insufficient. Maintain exact remaining differences in docs/REFERENCE_FIDELITY.md and close them in concrete stages. This does not cancel the full original game/mode list or the original-code/licensed-material requirement.


## CAH live catalog steering — 2026-11-11

Owner requested returning to CAH, self-play/card inspection, searching card lists, and explicitly selecting all packs then opening View Cards. In Safari, all52 checkboxes in the live Xyzzy table were selected (0 unchecked), then View Cards opened. The public embedded catalog has718 black/2,695 white source identities. All memberships/content/Pick/Draw were imported under the live card-database CC BY-NC-SA3.0 notice; the42-pack older SQL snapshot remains an archive. Official free Family printable adds95 black/505 white under current official-download CC BY-NC-SA4.0 terms. Full sources/pins in server/data/README.md. Two actual rounds were played in our local app with two Rando bots, not completed on the reference server; rotating Czar/submissions/results/scoring were verified.

The local lobby now has Select all52 Xyzzy packs, Use US base only and View cards; the viewer also works during a game, with full-text search, black/white filters and pagination. Original source records are preserved; runtime wording dedup retains distinct Pick/Draw. This completes coverage of the inspected live52-pack catalog, not every retail/fan list on the web. Official current base PDFs have outlined glyphs and require validated OCR before import. JSON Against Humanity’s large mixed-source list was researched but not imported as though its aggregate license cleared every contributor’s content. Continue independent fidelity work without re-asking already resolved requirements.


## Word Hunt evidence and owner continuation steering —2026-11-11

Owner clarified this continuation does not need to focus on cards: work on any unfinished listed game. Word Hunt was selected. In Safari, https://playdaily.org/play/word-hunt shows4×4 letter tiles,120-second countdown, drag paths,3same-letter shuffles, found words, score/results, Play again and Look at the board. A full reference timeout/replay and one shuffle were inspected. Downloaded published client modules were inspected read-only to establish3letter100/4letter400/5letter800/6+2000 scoring, adjacent diagonals/no tile reuse/one-step backtracking, duplicate-word persistence across shuffles, Q as one letter, and wall-clock expiry; no source code or bundled reference dictionary was copied. Native automation drag attempts did not score on the reference; do not claim a scoring reference playthrough.

Implementation uses original seeded board/shuffle generation and UI plus the broad public-domain ENABLE2K lexicon, with attribution/release notice/hash-pinned importer. This adds solo saved runs, private competitive races and shared cooperative mode per the already clarified scope. Exact reference lexicon/board selection is not asserted identical. Other games, CAH fidelity, full Doodle/Search inventory and all missing modes remain in scope; resume can move to the next unfinished game, such as Tile Fit.


## Tile Fit reference evidence — stage10

Opened https://playdaily.org/play/tile-fit in Safari.9×9board with3×3sections, continuously refilled3-piece tray, no rotation, score/combo/elapsed time, next oversized preview and10-placement meter. Native drag placed5blocks→50points; placed a3×3square into a box→190more, total240/combos1. This establishes actual placement/box clearing in the reference; full reference game-over was not manually reached.

Published client module was inspected read-only to verify the complete rules:25normal fixed orientations grouped7/10/8 and selected with12%/48%/40% pool weights;10points per block; simultaneous row/column/3×3box clears;100×groups²×(1+0.5×(combo−1)), rounded; empty-board perfect clear adds1,000; combo resets after3consecutive non-clears. Used tray piece is removed and exactly one appended immediately. Every tenth placement generates the exact previewed oversized piece and advances the preview; oversized pieces contain10–16orthogonally connected cells and span4×4. Game over if none of the current3pieces fits after clearing. No daily lock/time limit. No reference source/art is copied into the build.

Original code/art/seeded generators now implement solo saved runs and owner-requested private competitive/shared co-op modes. Oversized generation uses connected growth rather than reference random-subset sampling, so exact seeded sequences/distribution and animation identity are not claimed. All other requested games/modes/fidelity remain open. Next unfinished game: inspect Play Daily /fermi numeric estimation and verify its current title/rules before implementation.


## Main integration evidence — 2026-11-12
Owner asked to merge with the main repository. Remote main96abf0b contains friend’s OpenFront fork PR #2, now preserved under openfront/ with its licenses/source archive and separate server. This updates the earlier “absent” research status, not the full required reference/mode completion: separate runtime/gameplay/private hosting/shared theme/media/rooms still require validation/integration. Original Frontier remains available. See README, RESUME.md and docs/MAIN_INTEGRATION.md. No deployment authorized.

## CAH temporary wagered plays — 2026-12-10
The owner-approved [temporary wagered plays spec](superpowers/specs/2026-12-09-cah-temporary-plays-design.md) applies to classic matches, not Practice. The host makes one fixed match-wide choice before submissions begin; a new match requires a new choice. Each temporary play must contain the prompt’s Pick count and wagers `max(1, ceil(roundsPlayed / 3 - 1))`, where `roundsPlayed` counts only rounds resolved with a winner. The accepted stake is deducted; a winning play receives its stake back plus the normal round point, a losing stake is forfeited outside the ordinary wager pot, and unresolved stakes are refunded if the submitter leaves or the round is canceled. Temporary answer text remains in current match memory only and never enters hands, draw/discard piles, or a reusable pack.

## Project-wide browser QA update — 2026-12-10
The owner waived all local Safari desktop checks project-wide; they are not required completion gates. Keep Safari mobile/390px CSS checks where applicable. This does not waive physical-device or hosted verification. Preserve all historical Safari desktop evidence as recorded. Safari remains the preferred browser for any browser checks that are still required.
