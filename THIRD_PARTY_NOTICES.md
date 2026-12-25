# Third-party notices

## A Dark Room

Locally vendored source in client/public/games/adarkroom, from https://github.com/doublespeakgames/adarkroom, commit **1fada4620b6c66bd07bf15a3f1eb8223df8bc1d7**, retrieved2026-11-10.

A Dark Room by Michael Townsend, doublespeak games, and contributors. Mozilla Public License2.0; full license is retained at client/public/games/adarkroom/LICENSE.md. Included libraries and content retain their upstream notices. Source is shipped unminified alongside the local game and remains available at /games/adarkroom/. See its README, contributing guide, and upstream repository for original authorship.

Integration changes: index.html uses bundled jQuery instead of the Google CDN; Google Analytics removed; added afterhours.css/afterhours.js bridge for the shared visual theme/mobile presentation and reduced-motion-aware control/notification animation. Preserve MPL obligations for covered modified files. Original game rules and progression source were not replaced.

## Original implementations

The new drawing games, Snake, Minesweeper, shared theme, and media player use original code. Reference game names describe the requested gameplay references; no affiliation is claimed. Card data is separately licensed below. No proprietary reference art or instrument stems are included. The separate private-media starter recordings are owner-authorized copies, not claimed to be open-source; see private-media/README.md.

## OpenFront fork (separate application)

`openfront/` is the fork contributed on main in PR #2, based on OpenFrontIO commit `5bc2925873d94b12484cf7b6e8d2b4f8b4fe237b`. Code is AGPL-3.0 with its additional attribution terms; open resources are CC BY-SA 4.0. Preserve `openfront/LICENSE`, `LICENSE-ASSETS`, `LICENSING.md`, `CREDITS.md`, visible upstream notices and the footer's corresponding-source download. Restricted proprietary assets are excluded. The separate build script archives the fork's source; keep it available to network users. This application is not bundled into the hub build and does not relabel the independently written Frontier as OpenFront. See README for separate runtime/setup and remaining integration limits.

## Cards Against Humanity card content

Cards Against Humanity LLC is the author of the card text. The official historic printable is adapted from https://s3.amazonaws.com/cah/CAH_MainGame.pdf under its embedded CC BY-NC-SA 2.0 license, https://creativecommons.org/licenses/by-nc-sa/2.0/. server/data/cah-classic.json records its SHA256 and modifications (whitespace/blank normalization and rule metadata).

Pretend You’re Xyzzy’s card database by Andy Janata, based on Cards Against Humanity, is explicitly licensed CC BY-NC-SA 3.0 in cah_cards.sql and WebContent/license.html. Source: https://github.com/ajanata/PretendYoureXyzzy/tree/10525012c69c76d902148828ff946545563faf80 . server/data/pyx-packs.json converts all 42 active published packs, preserving wording, pack membership and Pick/Draw metadata; HTML italics are plain text and entities/line breaks decoded. Source hash, revision, credits, modification notes and license URL are retained in every pack. Data adaptations retain the respective noncommercial/share-alike terms; recipients retain those licensed permissions. See server/data/README.md. No Xyzzy game code is copied. No CAH logos or affiliation are claimed. This is a historic database, not a claim to every current retail or user-generated card.

## Traffic Jam original implementation

Traffic rules engine,12 puzzle layouts, search-based generator, server modes and CSS vehicle art are original work. https://playdaily.org/play/traffic-jam was inspected for reference mechanics; no upstream code, images or puzzle layouts copied. Shared seed races and cooperative rooms are extensions requested by the owner. No affiliation claimed.

## Air Hockey original implementation

Sliding-puck rules,12 maze layouts, breadth-first search generator, CSS ice/puck/key art, and game integration use original code/content. https://playdaily.org/play/air-hockey was inspected for mechanics; no source, assets or level layouts copied. No affiliation claimed. The independently written staged lifecycle/room/timer components are shared with Traffic Jam.


## Coin Maze original implementation

The maze generator,12 layouts/solutions, pursuit/collection rules, game integration and CSS/vector art are independently written. https://playdaily.org/play/coin-maze was played and its public client timing inspected as reference evidence; no downloaded client source, sprites or level layouts are included. The blue brick/round coin/runner presentation reconstructs the observed general visual design using original CSS and vector drawings. No affiliation is claimed. Shared staged-room and clock utilities also serve the other route games.


## Live Xyzzy and Family printable card additions

`server/data/pyx-live-packs.json` imports all 52 published packs from the live View Cards catalog inspected 2026-11-11: https://pyx-1.pretendyoure.xyz/zy/viewcards.jsp . Its card-database notice at https://pyx-1.pretendyoure.xyz/zy/license.html explicitly uses CC BY-NC-SA 3.0, https://creativecommons.org/licenses/by-nc-sa/3.0/ . Card text: Cards Against Humanity LLC; database: Andy Janata. Public data only, with original card identities, wording, memberships and Pick/Draw; HTML italics become plain text and entities/line breaks are decoded. Raw data snapshot, pinned hashes and reproducible importer are retained. The 42-pack older database is preserved as an archive.

`server/data/cah-family.json` adapts all 600 cards in the official free Family printable linked from https://www.cardsagainsthumanity.com/#steal under its linked CC BY-NC-SA 4.0 terms, https://creativecommons.org/licenses/by-nc-sa/4.0/ . Author: Cards Against Humanity LLC. PDF source: https://cdn.sanity.io/files/vc07edlh/production/e3f1de78a0a6f355f269ecf7f5ee1b7517f4085c.pdf . Whitespace/blank lengths normalized; source-page identities and Pick/Draw metadata added; wording retained. This is the early-2020 free printable, not later retail additions.

Each data adaptation retains its respective noncommercial/share-alike license. Do not relabel historic classic data from 2.0 or Xyzzy data from 3.0 as 4.0. Downloadable packs contain credit, source/hash/license/modification information. Runtime deduplication combines equivalent wording but leaves source files intact and preserves different Pick/Draw variants. See server/data/README.md for provenance and reproduction. No affiliation is claimed, and the catalog is not asserted to contain every current retail/custom card.


## Word Hunt and Daily Five / ENABLE2K

Word Hunt gameplay code, seeded board/shuffle generator and CSS/vector presentation are original. https://playdaily.org/play/word-hunt was played/inspected for mechanics, timing, scoring and visual layout. Daily Five is independently implemented. No Play Daily reference code, word-list bundle, images or board layouts are part of this build; the ENABLE2K list is the separately documented public-domain source.

The ENABLE2K master word list by M. Cooper and Alan Beale was expressly released into the public domain. The complete original release/credit notice is preserved at shared/data/ENABLE-NOTICE.txt. Source mirror: https://github.com/BartMassey/wordlists/tree/af52415c13af809bd8757a40f17f46e79d09583c . shared/data/enable2k.json uppercases/deduplicates/sorts ASCII alphabetic3–16-character entries (171,108 playable words); other entries remain available in the original source. Word Hunt uses the playable list; Daily Five uses its normalized five-letter subset, separate from its curated answer list. No restrictions on the public-domain word list are asserted. See shared/data/README.md for hashes/reproduction. No reference affiliation or exact-vocabulary parity is claimed.


## Tile Fit original implementation

Tile Fit rules, seeded normal/oversized generators, save replay, server modes, UI and CSS/vector block art are independently implemented. https://playdaily.org/play/tile-fit was inspected/played for its9×9 board, placement/scoring/clear/combo/tray/oversized/game-over rules and presentation. Published client code was inspected read-only in /private/tmp; no downloaded source, graphics or generated board/piece sequence is included in the repository. Fixed polyomino orientations are independently encoded geometric mechanics. The connected-growth oversized generator is original and has different sampling from the reference. No affiliation is claimed.
