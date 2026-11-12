# Card content attribution

cah-classic.json contains the official17-page Cards Against Humanity printable classic (500white and80black cards), published by Cards Against Humanity LLC at https://s3.amazonaws.com/cah/CAH_MainGame.pdf. The source's final page explicitly licenses this edition under **CC BY-NC-SA2.0**, https://creativecommons.org/licenses/by-nc-sa/2.0/. It is not the current retail edition and does not include paid expansions.

The conversion normalizes whitespace/blank runs and adds pick/draw metadata. These card-data adaptations retain CC BY-NC-SA2.0. Credit the original author, keep use noncommercial and preserve share-alike terms. Recipients retain the permissions granted by that license. The source hash is in the JSON; scripts/import-cah-printable.py reproduces the conversion from the original PDF using pdfplumber. Card text is separate from independently written game code. No CAH logos or affiliation are claimed.

The current CAH website separately links CC BY-NC-SA4.0 for its current downloads. Do not relabel this specific older PDF as4.0: its embedded license is2.0. Before adding any other edition or expansion, check that edition's actual permission.

## Pretend You’re Xyzzy 2017 archive

`pyx-packs.json` imports all **42 active packs** in the upstream `cah_cards.sql`, pinned to revision `10525012c69c76d902148828ff946545563faf80`:
https://github.com/ajanata/PretendYoureXyzzy/blob/10525012c69c76d902148828ff946545563faf80/cah_cards.sql

Its first lines explicitly license “Pretend You're Xyzzy cards by Andy Janata” under **CC BY-NC-SA 3.0**, based on Cards Against Humanity. The SQL describes official cards through Q3 2017 imported from a CAH-provided spreadsheet. The separate card-database section of upstream WebContent/license.html and https://pyx-1.pretendyoure.xyz/zy/license.html confirms those terms. This permission is for this published dataset; it is not an assumption that the BSD software license covers every external deck.

Credits: card text by Cards Against Humanity LLC; database by Andy Janata. License: https://creativecommons.org/licenses/by-nc-sa/3.0/ . SHA256: `a4719cb1c11fd8f445fb3a2975f05812e028bcb4865eec9d046ae93e87a3e37a`.

Modifications: converted COPY data to JSON without executing SQL, decoded HTML entities and line breaks, converted italics to plain text. Original card wording, numeric identities, pack membership and Pick/Draw metadata retained. Card-data adaptations retain CC BY-NC-SA 3.0; noncommercial/share-alike and attribution apply. Source/license/modification metadata accompany every downloadable pack. We do not copy PYX server/client code, claim affiliation, or use CAH logos.

Reproduce: clone the upstream repo at the pinned revision, then run `python3 scripts/import-pyx-cards.py /path/to/PretendYoureXyzzy/cah_cards.sql`. Python standard library only; input SHA is checked. There are **541 unique black cards and 2,039 unique white cards** across these packs. Regional editions and expansion collections share identities; the original records keep those IDs; the game now deduplicates matching wording across sources, retaining distinct Pick/Draw variants. This archive alone plays with 538 black/2,038 white unique wordings. Counts below are source pack memberships, not numbers to sum. Current retail additions and arbitrary user-created Cardcast decks are outside this snapshot.

| Xyzzy pack | Black | White |
| --- | ---: | ---: |
| Base Game (US) | 100 | 500 |
| Base Game (Canada) | 100 | 500 |
| Base Game (UK) | 100 | 500 |
| Base Game (Australia) | 100 | 500 |
| Base Game (International) | 90 | 510 |
| Red Box Expansion | 70 | 230 |
| Blue Box Expansion | 70 | 220 |
| Green Box Expansion | 55 | 245 |
| 90s Nostalgia Pack | 7 | 23 |
| Holiday Pack 2012 | 7 | 1 |
| Vote for Hillary Pack | 3 | 12 |
| Vote for Trump Pack | 3 | 12 |
| House of Cards Pack | 8 | 16 |
| College Pack | 6 | 24 |
| Holiday Pack 2013 | 9 | 43 |
| Fantasy Pack | 6 | 26 |
| Mass Effect Pack | 4 | 10 |
| Holiday Pack 2014 | 6 | 24 |
| NASA Pack | 2 | 8 |
| Food Pack | 6 | 24 |
| PAX East 2013 Pack A | 2 | 8 |
| Season's Greetings Pack | 7 | 23 |
| PAX East 2013 Pack B | 2 | 8 |
| PAX East 2013 Pack C | 2 | 8 |
| Geek Pack | 6 | 24 |
| PAX East 2014 Pack | 5 | 0 |
| Jew Pack | 5 | 25 |
| PAX Prime 2013 Pack | 7 | 37 |
| Period Pack | 6 | 24 |
| Post-Trump Pack | 3 | 22 |
| Reject Pack | 8 | 16 |
| Retail Pack | 2 | 3 |
| Sci-Fi Pack | 7 | 22 |
| Reject Pack 2 | 10 | 24 |
| Science Pack | 7 | 23 |
| Weed Pack | 5 | 25 |
| Retail Product Pack | 1 | 19 |
| Tabletop Pack | 3 | 12 |
| World Wide Web Pack | 9 | 21 |
| Box Expansion Pack | 0 | 20 |
| Hidden Compartment Pack | 0 | 15 |
| PAX Prime 2014 Pack | 0 | 22 |


## Live Xyzzy View Cards catalog — 2026-11-11

All **52** published packs were selected in Safari at https://pyx-1.pretendyoure.xyz/zy/ and View Cards was opened at https://pyx-1.pretendyoure.xyz/zy/viewcards.jsp. The complete public data object embedded in that page contains **718 black and 2,695 white source identities**, including membership in all 52 sets. No player/session data or executable page code is imported. The card-database notice at https://pyx-1.pretendyoure.xyz/zy/license.html explicitly uses **CC BY-NC-SA 3.0**. Credits: card text by Cards Against Humanity LLC, database by Andy Janata. Preserve noncommercial/share-alike terms and source attribution.

`pyx-live-packs.json` is generated from the preserved data-only snapshot `sources/pyx-live-2026-11-11.json`. Every pack retains source identities, membership, Pick/Draw values, source URL, author, license, modifications and hashes. Italics become plain text; entities and line breaks are decoded. Source JSON SHA256: `f2337a6525373f15588436f38f71acca959d6d841cfb0312658013045387c8ad`. Original View Cards HTML SHA256: `e9c86fa3636c7324f27a0a8698167ba5de74bc7083e1cfda4e032e14ada0917f`. The game defaults to live US base (`pyx-live-2`). Existing archive pack IDs are preserved.

New live sets beyond the earlier 42-pack archive (other sets also have updated membership):

| Pack | Black | White |
| --- | ---: | ---: |
| Absurd Box Expansion |45|254|
| 2000s Nostalgia Pack |5|25|
| AI Pack |0|30|
| Ass Pack |3|27|
| Dad Pack |5|25|
| Human Pack |2|28|
| Pride Pack |5|25|
| Saves America Pack |7|23|
| Theatre Pack |5|25|
| Amzn/Target Exclusive Packs |4|16|

Reproduce with the standard library: `python3 scripts/import-pyx-live.py`. A changed input hash requires reviewing both data and license before repinning. Raw source counts include repeated wording with different source identities. The all-52 live selection deduplicates to **618 black/2,545 white playable cards**, keeping distinct Pick/Draw variants. The old 42-pack archive remains separately selectable, including removed older cards. Selecting every licensed live/archive/printable pack yields **734 black/3,080 white** unique playable cards. First selected source supplies wording/provenance when equivalent cards overlap; the original downloadable data is unchanged.

## Official free Family Edition printable

`cah-family.json` contains **95 black/505 white cards** from the 33-page Family Edition low-ink PDF linked by the official free-download section at https://www.cardsagainsthumanity.com/#steal . Exact PDF: https://cdn.sanity.io/files/vc07edlh/production/e3f1de78a0a6f355f269ecf7f5ee1b7517f4085c.pdf . SHA256: `4a227e74b2678ecd8c45cabc49809fccfdd26f11802b2edf514d256628eed6bb`. Official current download terms link **CC BY-NC-SA 4.0**, https://creativecommons.org/licenses/by-nc-sa/4.0/ . Author: Cards Against Humanity LLC. This is the early-2020 free printable, not every later retail Family addition.

Reproduce: install pdfplumber in an isolated tooling environment, then `python scripts/import-cah-family.py /path/to/family-low-ink.pdf`. Extraction uses individual card rectangles, omits footers, normalizes whitespace/blank lengths, and adds source page/position and Pick/Draw metadata. Original wording is retained. Card adaptations retain the noncommercial/share-alike terms. Rendered source pages 3, 7, 8 and 33 were checked visually; all 600 entries checked for extraction artifacts/counts.

## Research limits

The official site also links US/UK/CA/AU/International current base PDFs. Their text is outlined glyphs rather than selectable text; they were downloaded/inspected but not imported without a validated OCR pass. Existing live Xyzzy and historic printable content are not claimed to exhaust those editions. JSON Against Humanity (https://jah.firer.at/ and https://github.com/FireRat666/Json-Against-Humanity) mixes official, fan and third-party commercial decks; its aggregate license claim was not treated as verified permission from every rights holder, and that corpus was not imported. Current retail additions and arbitrary custom decks remain unverified. No upstream Xyzzy game code or CAH logos are copied; no affiliation is claimed.
