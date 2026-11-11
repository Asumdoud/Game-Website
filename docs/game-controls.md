# Game controls and current modes

These are implemented games/modes in this checkpoint, not a claim that the entire requested collection or all reference variants are complete.

| Game | Controls and rules | Settings / saving / current limits |
| --- | --- | --- |
| Wild Cards (original) | Create/join 3–10-player room. Everyone except rotating Card Czar chooses a hand card. Judge picks winner, host advances. Server scores. | Original sample packs, 7-card hand, single-pick prompts. Official CAH content, 10-card/multi-pick rules and match goals remain open. |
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
