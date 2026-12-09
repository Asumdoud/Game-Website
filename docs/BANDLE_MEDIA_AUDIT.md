# Bandle media audit and runbook

Audit completed 2026-12-08 from the user-provided `Stems.zip`. The original ZIP was read only. Validated files are staged outside the repository at:

the private staging directory containing the supplied stems archive

## Archive results

| Measure | Result |
| --- | ---: |
| ZIP entries | 16,438 |
| Directories | 1,034 |
| Apple metadata entries skipped | 8,225 |
| Media files staged and decoded | 7,179 |
| Uncompressed payload | 53,241,814,877 bytes (about 50 GiB) |
| Song folders audited | 1,033 |
| Bandle-ready sets | 945 |
| Folders moved under `Missing parts/` | 88 |
| Valid MP3/WAV/Opus originals | 990 |
| Unique archive originals after deduplication | 981 |

The ZIP also contained 43 AAC `.m4a` originals. FFmpeg can decode them, but the requested catalog formats are MP3, WAV, and Opus, so those originals are excluded from Songless and lobby radio and their folders were moved under `Missing parts/`. No stems are eligible for Bandle unless the folder also has one supported original and all six readable stems.

All 945 eligible stem groups report a shared 44.1 kHz stereo timeline with 0.000 s start-time spread and 0.000 s duration spread; the audit tolerance is 0.030 s. Natural silence was not trimmed. No duplicate, ambiguous, or unreadable stem roles were found among excluded stem sets; missing roles and unsupported original filenames follow.

### `Missing parts/` contents

Every listed folder remains intact in the private staging area and is excluded from `bandle-manifest.json`. Role names are missing; `.m4a` filenames are unsupported originals.

| Folder | Missing roles or invalid original |
| --- | --- |
| `(I Just) Died in Your Arms - Cutting Crew` | unsupported original: `06 - (I Just) Died in Your Arms.m4a` |
| `Album - Welcome To The Circus - 001 - Welcome To The Circus - Five Finger Death Punch` | missing roles: vocals |
| `All of Me - John Legend` | unsupported original: `06 - All of Me.m4a` |
| `American Pie - Don Mclean` | missing roles: drums, bass, other, vocals |
| `Another Love - Tom Odell` | missing roles: vocals |
| `Atlantis - Seafret` | missing roles: vocals |
| `Baby One More Time - Britney Spears` | unsupported original: `01 - ...Baby One More Time.m4a` |
| `Back Seat - Atlas Genius` | missing roles: vocals |
| `Bad at Love - Halsey` | missing roles: vocals |
| `Beautiful People (feat. Khalid) - Ed Sheeran` | missing roles: vocals |
| `Closing Time - Semisonic` | missing roles: vocals |
| `Clubstep - dj-Nate` | missing roles: vocals |
| `Cold As Ice - Foreigner` | missing roles: vocals |
| `Cups (Pitch Perfect╬ôC╠ºO╠ês ╬ôC╠º┬úWhen I╬ôC╠ºO╠êm Gone╬ôC╠º┬Ñ) [Pop Version] - Anna Kendrick` | missing roles: vocals |
| `Dance with the Devil - Immortal Technique` | missing roles: vocals |
| `Dancing In the Dark - Bruce Springsteen` | unsupported original: `11 - Dancing In the Dark.m4a` |
| `Dancing Queen - ABBA` | unsupported original: `02 - Dancing Queen.m4a` |
| `Dangerous (feat. Sam Martin) - David Guetta` | missing roles: vocals |
| `Diamonds - Rihanna` | missing roles: vocals |
| `Die With A Smile - Lady Gaga & Bruno Mars` | missing roles: vocals |
| `Disturbia - Rihanna` | missing roles: vocals |
| `Doom - Main Theme - Jade Arcade` | unsupported original: `02 - Doom - Main Theme.m4a` |
| `Dreams - The Cranberries` | missing roles: vocals |
| `drivers license - Olivia Rodrigo` | missing roles: vocals |
| `Duality - Slipknot` | missing roles: vocals |
| `Easier to Run (live LPU Tour 2003) - Linkin Park` | missing roles: vocals |
| `Electric Feel - MGMT` | unsupported original: `04 - Electric Feel.m4a` |
| `Everlong - Foo Fighters` | missing roles: vocals |
| `Everything You Want - Vertical Horizon` | missing roles: drums, bass, guitar, piano, other |
| `Eye of the Tiger - Survivor` | missing roles: vocals |
| `Get Lucky - Daft Punk, Pharrell Williams & Nile Rodgers` | unsupported original: `08 - Get Lucky.m4a` |
| `Gone, Gone, Gone - Phillip Phillips` | unsupported original: `03 - Gone, Gone, Gone.m4a` |
| `Heartbreaker - Pat Benatar` | unsupported original: `01 - Heartbreaker.m4a` |
| `Hero - Weezer` | unsupported original: `03 - Hero.m4a` |
| `Hips Don't Lie (feat. Wyclef Jean) - Shakira` | unsupported original: `03 - Hips Don't Lie (feat. Wyclef Jean).m4a` |
| `Hit Me With Your Best Shot - Pat Benatar` | unsupported original: `04 - Hit Me With Your Best Shot.m4a` |
| `Hit the Road Jack - Ray Charles` | unsupported original: `01-08 - Hit the Road Jack.m4a` |
| `Home - Three Days Grace` | unsupported original: `04 - Home.m4a` |
| `I'm Still Standing - Elton John` | unsupported original: `02 - I'm Still Standing.m4a` |
| `In the Dark - 3 Doors Down` | unsupported original: `02 - In the Dark.m4a` |
| `It's My Life - Bon Jovi` | unsupported original: `01 - It's My Life.m4a` |
| `Just Like Fire (From Alice Through the Looking Glass) - P!nk` | missing roles: bass |
| `Just Like You - Three Days Grace` | unsupported original: `02 - Just Like You.m4a` |
| `Kingdom - Downstait` | unsupported original: `01 - Kingdom.m4a` |
| `Learn to Fly - Foo Fighters` | unsupported original: `03 - Learn to Fly.m4a` |
| `Livin' la Vida Loca - Ricky Martin` | unsupported original: `01 - Livin' la Vida Loca.m4a` |
| `Loser - Beck` | unsupported original: `01 - Loser.m4a` |
| `Mission Impossible Theme - Michael G` | unsupported original: `01 - Mission Impossible Theme.m4a` |
| `My Own Worst Enemy - Lit` | missing roles: vocals |
| `Neighbour - Mother Mother` | unsupported original: `09 - Neighbour.m4a` |
| `No Love (feat. Lil Wayne) - Eminem` | unsupported original: `02-13 - No Love (feat. Lil Wayne).m4a` |
| `Nookie - Limp Bizkit` | unsupported original: `03 - Nookie.m4a` |
| `Nothin' On You (feat. Bruno Mars) - B.o.B` | missing roles: vocals |
| `Paradise - Coldplay` | missing roles: vocals |
| `Piece of Your Heart - Mayday Parade` | unsupported original: `03 - Piece of Your Heart.m4a` |
| `Plush - Stone Temple Pilots` | unsupported original: `01-09 - Plush.m4a` |
| `Pour Some Sugar On Me - Def Leppard` | unsupported original: `05 - Pour Some Sugar On Me.m4a` |
| `Rearrange - Miles Kane` | unsupported original: `02 - Rearrange.m4a` |
| `Roots Radical - Rancid` | unsupported original: `03 - Roots Radical.m4a` |
| `Seether - Veruca Salt` | unsupported original: `03 - Seether.m4a` |
| `Should I Stay or Should I Go - The Clash` | unsupported original: `03 - Should I Stay or Should I Go.m4a` |
| `Soy Yo - Bomba EsteΓòáu╠êreo` | unsupported original: `04 - Soy Yo.m4a` |
| `Start Me Up - The Rolling Stones` | unsupported original: `01 - Start Me Up.m4a` |
| `Stay Frosty Royal Milk Tea - Fall Out Boy` | unsupported original: `01 - Stay Frosty Royal Milk Tea.m4a` |
| `Stereo Hearts (feat. Adam Levine) - Gym Class Heroes` | missing roles: vocals |
| `Story of My Life - One Direction` | missing roles: vocals |
| `Stronger - TheFatRat, Slaydit & Anjulie` | missing roles: vocals |
| `Succession (Main Title Theme) - Nicholas Britell` | missing roles: vocals |
| `Sugar - Maroon 5` | missing roles: vocals |
| `Superheroes - The Script` | missing roles: vocals |
| `Sweet Caroline (Single Version) - Neil Diamond` | missing roles: vocals |
| `The Door - Teddy Swims` | missing roles: vocals |
| `The Great Escape - BOYS LIKE GIRLS` | missing roles: vocals |
| `The Only Exception - Paramore` | missing roles: vocals |
| `The Phoenix - Fall Out Boy` | unsupported original: `01 - The Phoenix.m4a` |
| `The Saint Cecilia - Pretender (OFFICIAL VIDEO) - The Saint Cecilia` | missing roles: vocals |
| `The Sharpest Lives - My Chemical Romance` | missing roles: vocals |
| `This Is Gospel - Panic! At the Disco` | unsupported original: `01 - This Is Gospel.m4a` |
| `TiK ToK - Kesha` | missing roles: vocals |
| `Titanium (feat. Sia) [David Guetta & MORTEN Future Rave Remix] - David Guetta` | missing roles: vocals |
| `Toxicity - System Of A Down` | missing roles: vocals |
| `Uptown Girl - Billy Joel` | unsupported original: `06 - Uptown Girl.m4a` |
| `Verbatim - Mother Mother` | unsupported original: `08 - Verbatim.m4a` |
| `Want You Bad - The Offspring` | missing roles: vocals |
| `What Lovers Do (feat. SZA) - Maroon 5` | missing roles: vocals |
| `You Give Love a Bad Name - Bon Jovi` | unsupported original: `02 - You Give Love a Bad Name.m4a` |
| `Young Folks - Peter Bjorn and John` | missing roles: vocals |
| `Zero (Remastered 2012) - The Smashing Pumpkins` | unsupported original: `01-04 - Zero (Remastered 2012).m4a` |

### Deduplicated originals

Nine archive originals were omitted: seven matched an existing track by normalized title and artist, retaining the private recording; two repeated an archive SHA-256. Existing recordings were not changed or deleted.

| Archive title | Artist | Kept record | Reason |
| --- | --- | --- | --- |
| Billie Jean | Michael Jackson | michael-jackson-billie-jean | matching title and artist; existing recording retained |
| Bohemian Rhapsody | Queen | queen-bohemian-rhapsody | matching title and artist; existing recording retained |
| Don't Stop Me Now | Queen | queen-dont-stop-me-now | matching title and artist; existing recording retained |
| I Don't Care | Fall Out Boy (2) | arc-2e38810ce9d9b4d9b49aee10 | duplicate archive sha256 |
| In the End | Linkin Park | linkin-park-in-the-end | matching title and artist; existing recording retained |
| Lose Yourself | Eminem | eminem-lose-yourself | matching title and artist; existing recording retained |
| My Own Summer (Shove It) | Deftones | arc-882c65641d3f5fdd1f50f55d | duplicate archive sha256 |
| Smells Like Teen Spirit | Nirvana | nirvana-smells-like-teen-spirit | matching title and artist; existing recording retained |
| Yellow | Coldplay | coldplay-yellow | matching title and artist; existing recording retained |

## Private manifests and catalog flow

`archive-manifest.json` contains 981 deduplicated full originals. Rows include ID, title, artist, stage-relative original-file path, duration, byte size, SHA-256, codec, content type, and available stream metadata. Unknown year and genres stay null/empty; archive tracks are not marked clean-verified or hits. Songless includes unknown-year/unknown-genre tracks by default; clean-only and hit-only filters exclude archive tracks until verified.

`bandle-manifest.json` contains 945 rows with ID/title/artist, original-file path, six role paths (`drums`, `bass`, `guitar`, `piano`, `other`, `vocals`), each role’s codec/sample rate/channel count/start time/duration, and a shared timeline summary. Both manifests are generated in the private stage root. The server joins archive originals to the existing private catalog by SHA-256 and normalized title/artist. The eight existing private recordings remain intact; only unique archive sources are added.

The 50 GiB stage stays outside Git, `client/public`, and the Vite build. GitHub blocks regular Git files above 100 MiB and recommends repositories below 1 GiB; Git LFS includes 10 GiB on Free/Pro and 250 GiB on Team/Enterprise. Cloudflare Pages limits each site asset to 25 MiB. These limits rule out putting the archive in the normal source/build path. [GitHub large-file limits](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github), [GitHub LFS quotas](https://docs.github.com/en/billing/concepts/product-billing/git-lfs), [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/).

## Run locally with the staged archive

Set the media root before starting the backend, from the repository root:

```sh
GAME_ARCHIVE_ROOT='/path/to/private/stems-stage' npm run dev:server
```

In a second terminal, run `npm run dev:client`. Normal dev origins are already allowed. The backend needs `ffmpeg` on `PATH` or `FFMPEG_PATH`; it renders excerpts on demand and caches at most 64 MiB of completed WAV clips in process memory. The archive root must be readable by the server account.

Before a future hosted run, put the archive under a private persistent volume and set `GAME_ARCHIVE_ROOT` to that mount. Render persistent disks require a paid service and only the mounted path persists; at the current listed $0.25/GB-month, 50 GiB is roughly $12.50/month before snapshots, bandwidth, and compute. The active service plan, disk capacity, region, and egress budget have not been checked or approved. [Render disk behavior](https://render.com/docs/disks), [Render pricing](https://render.com/pricing). No upload, purchase, or deployment was made.

## Bandle rules and synchronization

The six stages are drums, bass, guitar, piano, other, vocals. Each round selects one excerpt offset; every role is rendered from that same offset for a fixed 12 seconds. The server keeps the answer private and exposes opaque round-scoped clip paths for unlocked roles.

Scoring is deterministic and server-authoritative: `1,000 − 150 × highest stage reached beyond Drums − 100 × unique wrong guesses`, clamped at zero. A reveal, timeout, or no-solve scores zero; the breakdown still lists stem and wrong-guess deductions. Previous keeps the maximum stage reached, so rewinding cannot restore points. Competitive scores are individual; cooperative progress and score are shared and cumulative across songs. Pause, replay, seek, mode selection, and room setup do not add points.

FFmpeg renders each protected excerpt as mono 48 kHz PCM WAV. One browser `AudioContext` schedules stems against a shared clock; each layer gets gain 0.12 for headroom. A new layer joins at the current sample position. Pause, resume, seek, and replay re-anchor active stems together. One-instrument mode stops the current source before switching and plays only the selected role.

The synthetic impulse test confirmed matching marker times when adding layers during playback and after pause, resume, and seek. A real archive integration test rendered all six stems from `10,000 Hours — Dan Shay and Justin Bieber` at a shared 12.345 s offset. Each output was 12.000 s, mono, 48 kHz, 16-bit PCM with 1,152,000 audio bytes; source metadata reports zero start/duration spread. This checks metadata and server rendering, but not audible phase or device drift.

## Private access and limits

The existing `createAccessGate` middleware runs before Bandle, Songless, and library routes. Catalogs and audio responses are `private, no-store`; catalog JSON omits filesystem paths and hashes. Bandle grants use random per-session/round tokens. Media paths are normalized, resolved under the private root and checked after symlink resolution; byte ranges are validated (`206` valid, `416` invalid). Focused tests reject unauthenticated catalog/session/clip access, check traversal rejection, and exercise valid/invalid ranges.

Signed-in browser users can still record audio, inspect network traffic, or save decoded samples. This is access control, not DRM. The title catalog is available only to signed-in club members for guessing; answers are withheld from active round state until that player solves or the round ends.

## Verification and remaining device checks

- Archive audit unit tests: 12 passed.
- Focused Bandle/Songless tests: 9 passed; 1 archive-backed test skips without `GAME_ARCHIVE_ROOT`. With the staged archive, the real-stem render, Songless/radio catalog and two-client Bandle Socket.IO room integrations passed.
- `npm run lint` and `npm run build`: passed. Vite reports the existing oversized Word Hunt chunk warning.
- Full sparse-checkout `npm test`: 92 total, 86 passed, 4 failed, 2 skipped. The four failures reference files absent from this checkout: `private-media/audio/abba-dancing-queen.mp3`, `openfront/scripts/club-gateway.mjs`, `functions/_middleware.js` and `wake-worker/index.js`.
- `git diff --check`: clean after the implementation and documentation edits.
- Safari desktop checked the single-instrument controls. Responsive Design Mode was corrected to 1179×2556 at 3x, giving 392 CSS pixels; the Bandle setup and controls fit without horizontal overflow. A layered excerpt started, and adding Bass during playback kept the shared clock moving at about 3.9 seconds. This verifies the browser control flow, not physical-device sound alignment.
- Public Bandle.app menu and Past 7 Days were reviewed. The daily result was observed, a free past-day round was completed by reveal (`Killing In The Name`), and another round was progressed through its first three instrument stages. No purchase was made.

A physical iPhone/iPad Safari check is still needed for real touch targets, safe-area/keyboard layout, AudioContext startup, autoplay fallback, audible stem alignment, pause/seek/resume, and background/screen-lock behavior. Hosted private persistent media storage has not been set up or tested. No archive upload or deployment was made.

### Exact next step

Run the backend with the `GAME_ARCHIVE_ROOT` command above for local play. Before hosting, place the archive on an approved private persistent volume and verify access control, storage capacity and cost. On a physical iPhone/iPad, play both Bandle audio modes and check touch, keyboard, audio synchronization, pause/seek and background behavior. Keep the archive outside Git, `client/public` and build output.
