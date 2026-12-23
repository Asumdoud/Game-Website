# ENABLE2K word lexicon

`enable2k.json` is the public-domain ENABLE2K master list by M. Cooper and Alan Beale. Full original originator/release notice is preserved in `ENABLE-NOTICE.txt`. The source expressly allows game designers to incorporate the list, requests source/author credit, and keeps the list itself public-domain even when distributed inside other software.

Source mirror: https://github.com/BartMassey/wordlists at revision `af52415c13af809bd8757a40f17f46e79d09583c`, files `enable2k.txt.gz` and `README-enable2k.txt`. The master source has173,528 entries. Conversion uppercases, deduplicates/sorts and keeps only ASCII alphabetic3–16-character words, the playable path lengths on a16-tile board. No other word-class filters. Output171,108 entries. These are vocabulary words, not definitions copied from a dictionary.

Word Hunt uses the full playable list. Daily Five derives a separate set containing only ASCII alphabetic five-letter entries for guess validation; its curated 220-answer bank stays separate, with 200 niche additions verified against this set. The expanded answer cycle starts on 2026-12-23 UTC so the previous day’s answer and saved progress remain unchanged.

Compressed source SHA256: `2c1093669cd16439bdb0a693a0058626c9c9f82e59244c9b0bde89515d44d3ad`; original notice SHA256: `ce998d561ba84df4aea9840a8e729218fa61cf5de5d8480e3efc9965a9a22751`; generated JSON SHA256: `e3657067aa33174f65967d1ed7c26fca2f61a971d5ddbc4812cf4e9b6b1a3be7`.

Reproduce with Python standard library only: `python3 scripts/import-word-hunt-lexicon.py`. This reads pinned public files, verifies both hashes and output count/hash, then replaces only these generated data/notice files. No browser credentials or executable third-party code involved.

Word Hunt code, generation, scoring and UI are independently implemented. Its2-minute/4×4/adjacency/no-reuse/length-score/three same-letter shuffle mechanics were inspected at https://playdaily.org/play/word-hunt . Daily Five independently implements its daily puzzle flow. No Play Daily reference source, word-list bundle or artwork is vendored; ENABLE2K is the separately documented public-domain word source. Exact Word Hunt vocabulary and layout selection are not asserted identical to the reference.
