# Game controls and current modes

These are implemented games/modes in this checkpoint, not a claim that the entire requested collection or all reference variants are complete.

| Game | Controls and rules | Settings / saving / current limits |
| --- | --- | --- |
| Cards Against Humanity | Create/join a classic table with at least 3 seats; add 2+ computer players to play alone. Ten white cards, Pick 1/2/3 in reading order, rotating judge, anonymous judging and Awesome Points. Host advances. | 42 published Xyzzy packs plus historic official printable; optional club originals. No fixed goal by default, optional 1–30-point match. Practice workshop, Packing Heat, Meritocracy and point wagers. See details below. |
| Traffic Jam | Drag a vehicle along its axis or select it and use directional buttons/arrow keys. Clear the target car’s rightward exit. Complete three timed stages. | Offline solo saves/resumes locally; 2–10-player races or one cooperative board. Reset preserves total clock. 12 original puzzles, 64 seeded three-stage routes. |
| Frontier (original) | 2–10 players. Click your tile, set troop count, click adjacent tile. Leave one troop behind. Owned tiles grow each second; last surviving owner wins. | Preserved independent 20-tile game. Does not implement OpenFront. |
| Sketch & Guess | 2–10 players. Artist chooses one of three words, draws with pointer/touch; others type guesses. Exact matching ignores case/punctuation. Drawer gets 100 per correct guess; guesser gets 100–500 based on server time remaining. Turns finish when all connected guessers solve or timer expires. | Host sets 1–5 rounds and 15–180 seconds/drawing. 15s word selection auto-selects; 5s reveal; rotating artist; ties share win. Brush, ink, erase, undo, clear. English normal mode with 40 original word prompts. Advanced skribbl variants/custom dictionaries/moderation remain open. |
| Picture Telephone | 3–10 players. Write an opening sentence, draw the previous player's sentence, describe the next drawing, alternating until one contribution per original seat. Reveal every chain with authors. | 15–180s/step. One submission per step; all connected submissions advance. Missing entries are explicit blanks at deadline. Original normal chain mode; no competitive score. Gartic's extra modes/animated presentation remain open. |
| Daily Five (original) | Type five letters, submit; six attempts. Green correct position, gold elsewhere, gray absent. | New puzzle at midnight UTC; browser-local progress. Small original answer list, no comprehensive word dictionary. Not a Play Daily clone. |
| Snake | Arrow keys/WASD or four direction buttons. Space / Play button pauses. Eat food to grow; wall/body collision ends. | Best score saved on device. Pauses when tab hidden. Standard grid mode; Google's additional settings/variants remain open. |
| Minesweeper | Click/tap to reveal; right-click or Flag mode to flag. Click a revealed number to chord when flagged-neighbor count matches. Reveal every nonmine to win. | 9×9/10 or16×16/40. First click and its neighbors safe. Easy progress saves locally; medium progress does not. Timer, loss/reveal, restart. Exact Google's size presets/variants not complete. |
| A Dark Room | Click light/stoke fire, then use unlocked gathering/building/exploration/combat controls. Full upstream game source is served locally. | Upstream local saves/export/import. Shared light/dark bridge. Opening fire/save verified; complete long-run progression and mobile endgame not yet played through. MPL2.0; see THIRD_PARTY_NOTICES.md. |

Rooms are still in one server process's memory. Disconnect grace is60s; reconnect with same tab/session token. Host transfers to a connected player immediately. Departed players are removed at expiry; too few players reset the new drawing games to lobby. Host can end/restart in lobby. New seats normally join before start; Songless accepts mid-game joins with a10second scored-eligibility cutoff. Songless supports50players; other current rooms retain10. Further reference-specific modes remain open.

# Shared theme and radio

Header light/dark toggle applies to the hub and all current game shells and bridges into local A Dark Room. New games must use shared CSS tokens. Drawing-paper and playfield colors stay suited to gameplay.

Music opens the universal player. Add local files (never uploaded), choose queue entries, play/pause, seek, previous/next, shuffle, repeat track, volume, remove tracks. Close the panel to keep music playing; reopen to control it. Queue/position continue through in-app game navigation. Reloading discards the queue and local file handles.

Songless, Songless Multiplayer, Bandle/Layered and Rhythm Plus reserve audio: the player and Music button hide; background audio pauses. When leaving, the queue/position remain and player returns paused. Songless solo/live/co-op and Rhythm Plus core are implemented; Bandle/Layered remains open. Future audio-dependent games must declare exclusive audio in catalog metadata; see shared/media-rules.mjs and client/src/club/club-state.js.

Optional Jellyfin library uses backend-only JELLYFIN_URL and JELLYFIN_API_KEY. Client receives sanitized metadata and streams through the backend. No key is sent to the browser. Without configuration, local files still work. Live authenticated Jellyfin playback not yet verified. The music library is never modified by this app.

`client/qa/audio-focus.html` is a developer-only Vite fixture for testing the real player against audio-policy switches; it is not a game implementation and isn't linked/built into the production hub.

# Rhythm Plus checkpoint

Choose original practice audio, one of the eight copied club recordings, or a local file with its matching chart. D/F/J/K or the four touch pads activate lanes. Press as a note head reaches the white line; for holds, keep the lane down and release at the tail. Space pauses; leaving focus pauses. Restart resets the run. Audio offset is ±300ms; approach speed and upscroll change note presentation.

Current original scoring: Perfect≤45ms=1000; Great≤90ms=700; Good≤135ms=400; otherwise miss. Hold head and release are separate judgments. Wrong extra presses break combo and count against accuracy. Results show score, best combo, accuracy, counts and mean timing; a chart-specific best is stored locally. These windows/score are explicitly documented implementation choices, not verified exact upstream V2 scoring parity.

Record new chart starts the selected audio from zero. Each key press/release records a tap or hold (longer than180ms). Stop saves the notes; editor can change title, add/remove timed notes and export JSON. Import validates time/lane/hold ranges and prevents overlapping notes on one lane. Club/local-recording charts save on the device keyed to that recording. Practice-chart edits can be exported. Sharing JSON does not embed the audio; friends need the matching recording.

Eight starter charts are energy-onset automatic drafts. They give playable sessions but require musical/manual refinement before expert-chart quality. Current scope lacks full upstream discovery/community/accounts/multiplayer features, variable scroll-event editing and exact score compatibility. No standalone promise that every V2 feature is complete.

The **Club library** now uses copied recordings served through the private backend, replacing the earlier default Jellyfin tab. Authenticated production access is required for those files. The optional old Jellyfin proxy is still present for future use, not active player sourcing.

# Songless solo, competitive and cooperative

Solo: choose filters, start5songs, Play clip for0.1s, unlock a longer window with the logarithmic slider, presets or+1s. Unlocking never reverses. Search title/artist, choose a recording, then Submit. Wrong guesses cost500from that song's remaining points; duplicate wrong guesses are rejected. Skip reveals for zero. Continue through five reveals/results. Current run and best save locally; reload/reopen Songless to recover. No daily limit. Narrow pools may repeat tracks.

Scoring matches the published anchor values:0.1s10,000;0.5s7,388;1s6,417;3s5,093;10s4,006;30s3,500. Between anchors the implementation uses log interpolation; the hidden upstream curve is not claimed exact. Solo song scores floor at zero.

Live: enter a nickname in music-room setup, choose filters and competitive or co-op, optionally list for signed-in club members, and create. Matching listed settings/mode merge into one room; private rooms require a code/link. Rounds start automatically after3s, guess for20s, reveal for6s, then continue. Join with at least10s remaining to score; otherwise listen to a warm-up. Correct live guesses add a linear speed bonus up to2,500 (full within first second); wrong guesses deduct500immediately and totals can be negative. Server time/unlocks control scores. Each guess includes the round identity; stale guesses cannot score the next song.

Competitive: each player controls their own unlocks/attempts and score. Their correct/skipped answer is revealed only to them until the shared reveal. Co-op: everyone shares one listening window, tried answers and team result. A wrong guess costs the team500; any eligible player may solve or skip for the whole team. Individual crew scores show contributions; a solved team answer cannot score twice, including for late joiners.

Play once to enable audio. Subsequent live rounds/reveals can play automatically; hidden tabs stop audio. Background radio pauses/hides. Chat/reactions and display-name changes are available in the live footer; a basic filter rejects listed abusive words and exact title spoilers, not a comprehensive moderation system. Host may restart/reset scores; leaving transfers control.

Content: eight approved copied recordings with30sPCM excerpts. Year/genre metadata is catalog-matched; familiarity/hits are curated, not invented stream rankings. Local clean edits are unverified, so Clean only currently yields no matching tracks. Full reference catalog, exact intermediate/speed curve parity and advanced moderation remain open.

# Cards Against Humanity — original rules and optional extensions

The default US base deck is from Pretend You’re Xyzzy’s published Q3 2017 database. All 42 packs are searchable/selectable. Shared card IDs are deduplicated across overlapping Xyzzy packs. The older official printable remains a separate selectable edition; avoid mixing base editions if you do not want overlapping wording. Black-only or white-only bonus packs must be combined with enough other content to provide both colors. Tiny packs use explicitly labeled extra copies to fill the table; the full base deck uses one physical copy. See server/data/README.md for pinned sources, author credits, licenses and import commands.

Classic: each seat receives ten white cards. The Card Czar reads the black card; everyone else selects exactly its Pick count, ordered as they should be read. Tap selected cards to deselect; use reading-order arrows before submitting. Draw 2 prompts grant two extra cards first. Once everyone submits, plays are shuffled anonymously. The Czar reads each combination and selects the favorite, worth one Awesome Point. The host deals the next round, rotating the Czar and replenishing hands to at least ten. Played cards go to a discard pile and reshuffle only when the draw pile empties. No fixed goal is the default; an optional goal ends the match automatically. The app chooses the host as first Czar instead of evaluating the physical rules’ personal-history convention.

A player with an Awesome Point may wager one to submit a second complete combination using different cards. The winner gets the round point plus the wager pot, including their own returned stake if they wagered. Optional Packing Heat grants an extra white card on Pick 2. Optional Meritocracy makes the winner the next Czar. Other house-rule variants are not all implemented.

Computer seats are Rando-style random players: they submit random cards and judge randomly when their turn comes. They are labeled Computer player and do not understand humor. They cannot host; the last human leaving deletes the room. Reconnect preserves hands/submissions within the normal 60-second grace. A removed Czar voids the round and refunds pending wagers; fewer than three seats returns a classic table to the lobby.

Solo practice is an explicit extension: no opponents or score, selectable black prompt, ordered preview, another prompt/redeal, and up to 40 locally saved combinations. Reloading the same tab recovers the workshop via the room token; saved combinations persist on the device. Practice refuses additional players. Cooperative scoring/extensions remain pending.

Verified: rule tests, real three-human clients, bots, match completion, token reconnect, host/leave cleanup and practice isolation. Safari completed a bot match and Pick 3 ordering/preview/favorite/reload. A real 390px embedded Safari viewport checked the hand layout; physical touch-device play remains untested.

# Traffic Jam — solo, race and cooperative

Choose Traffic Jam · Solo to play without a server. Play starts the clock and a three-stage route, one puzzle from each difficulty tier. Slide vehicles only along their orientation; fixed striped blocks cannot move and cars cannot jump over occupied squares. Drag to a grid position, or select a car and use its arrow buttons. Keyboard arrows on a focused vehicle also move it along its axis. Drag the target through the right edge or use Free target once the exit lane is clear. Clearing a stage automatically starts the next. Reset this stage restores its original board while the total clock continues. There is no daily lock/reset; another route can be played at any time.

Local progress saves as a validated move/reset history. Reopen the solo game after reload to resume; wall-clock time includes time away. Completed runs show stage splits, move counts and total time; a device best persists. Route difficulty varies, so times from different routes are not perfectly comparable. Abandon run explicitly replaces the current route. 12 original generated puzzles make 64 three-stage route combinations; scripts/generate-traffic-puzzles.py reproduces the layouts, and tests execute every stored solution. No Play Daily art, code or puzzle layouts are copied.

For multiplayer, enter a nickname and create Traffic Jam, choose Race or Co-op in the lobby, share the invite, and start with 2–10 friends. Race gives everyone the same three puzzles with separate private boards. All begin on the server clock; fastest total server time wins, including ties. Other players see stage progress and final times, not your board or moves. Finishing early does not end anyone else’s run.

Co-op gives everyone the same live board and timer. The server serializes actions using match ID and board revision; an old simultaneous move is rejected with feedback so the player can choose again. Crew move totals preserve departed players’ contributions. Disconnected seats may reconnect within 60 seconds using the same tab token. The host transfers immediately; shared progress survives a player leaving, even if one teammate remains. A new seat joins before start; reconnects can reclaim an active seat. Host can return to the lobby to restart/change modes. Server restarts erase multiplayer rooms; solo progress is independent.

Verification: all 12 puzzle solutions, collision/path validation, solo replay/save/reset/finish, three-stage races, private state, co-op stale actions, host/rejoin/leave and restart tested. Real Socket.IO clients completed races and co-op runs. Safari completed a solo run in 2:25.59 (41 button/drag moves), restored stage2 after reload, dragged a car at390px, and completed stage3 at that width. Two Safari tabs contributed moves to one shared stage, advanced to stage2, then host left and remaining player retained progress/control. Physical touch devices and keyboard-focus navigation have not been separately tested; full reference stage2/3 difficulty/results presentation parity is not claimed.
