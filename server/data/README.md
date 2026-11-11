# Card content attribution

cah-classic.json contains the official17-page Cards Against Humanity printable classic (500white and80black cards), published by Cards Against Humanity LLC at https://s3.amazonaws.com/cah/CAH_MainGame.pdf. The source's final page explicitly licenses this edition under **CC BY-NC-SA2.0**, https://creativecommons.org/licenses/by-nc-sa/2.0/. It is not the current retail edition and does not include paid expansions.

The conversion normalizes whitespace/blank runs and adds pick/draw metadata. These card-data adaptations retain CC BY-NC-SA2.0. Credit the original author, keep use noncommercial and preserve share-alike terms. Recipients retain the permissions granted by that license. The source hash is in the JSON; scripts/import-cah-printable.py reproduces the conversion from the original PDF using pdfplumber. Card text is separate from independently written game code. No CAH logos or affiliation are claimed.

The current CAH website separately links CC BY-NC-SA4.0 for its current downloads. Do not relabel this specific older PDF as4.0: its embedded license is2.0. Before adding any other edition or expansion, check that edition's actual permission.

## Pretend You’re Xyzzy published decks

`pyx-packs.json` imports all **42 active packs** in the upstream `cah_cards.sql`, pinned to revision `10525012c69c76d902148828ff946545563faf80`:
https://github.com/ajanata/PretendYoureXyzzy/blob/10525012c69c76d902148828ff946545563faf80/cah_cards.sql

Its first lines explicitly license “Pretend You're Xyzzy cards by Andy Janata” under **CC BY-NC-SA 3.0**, based on Cards Against Humanity. The SQL describes official cards through Q3 2017 imported from a CAH-provided spreadsheet. The separate card-database section of upstream WebContent/license.html and https://pyx-1.pretendyoure.xyz/zy/license.html confirms those terms. This permission is for this published dataset; it is not an assumption that the BSD software license covers every external deck.

Credits: card text by Cards Against Humanity LLC; database by Andy Janata. License: https://creativecommons.org/licenses/by-nc-sa/3.0/ . SHA256: `a4719cb1c11fd8f445fb3a2975f05812e028bcb4865eec9d046ae93e87a3e37a`.

Modifications: converted COPY data to JSON without executing SQL, decoded HTML entities and line breaks, converted italics to plain text. Original card wording, numeric identities, pack membership and Pick/Draw metadata retained. Card-data adaptations retain CC BY-NC-SA 3.0; noncommercial/share-alike and attribution apply. Source/license/modification metadata accompany every downloadable pack. We do not copy PYX server/client code, claim affiliation, or use CAH logos.

Reproduce: clone the upstream repo at the pinned revision, then run `python3 scripts/import-pyx-cards.py /path/to/PretendYoureXyzzy/cah_cards.sql`. Python standard library only; input SHA is checked. There are **541 unique black cards and 2,039 unique white cards** across these packs. Regional editions and expansion collections share identities; the game deduplicates those IDs when packs overlap. Counts below are source pack memberships, not numbers to sum. Current retail additions and arbitrary user-created Cardcast decks are outside this snapshot.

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
