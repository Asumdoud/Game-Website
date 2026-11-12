#!/usr/bin/env python3
"""Reproduce the public-domain ENABLE2K word-game lexicon from pinned upstream data."""
import gzip
import hashlib
import json
from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REV = 'af52415c13af809bd8757a40f17f46e79d09583c'
BASE = f'https://raw.githubusercontent.com/BartMassey/wordlists/{REV}/'
raw = urllib.request.urlopen(BASE + 'enable2k.txt.gz').read()
notice = urllib.request.urlopen(BASE + 'README-enable2k.txt').read()
assert hashlib.sha256(raw).hexdigest() == '2c1093669cd16439bdb0a693a0058626c9c9f82e59244c9b0bde89515d44d3ad'
assert hashlib.sha256(notice).hexdigest() == 'ce998d561ba84df4aea9840a8e729218fa61cf5de5d8480e3efc9965a9a22751'
words = sorted({w.upper() for w in gzip.decompress(raw).decode().splitlines() if w.isascii() and w.isalpha() and 3 <= len(w) <= 16})
assert len(words) == 171108
output = (json.dumps(words, separators=(',', ':')) + '\n').encode()
assert hashlib.sha256(output).hexdigest() == 'e3657067aa33174f65967d1ed7c26fca2f61a971d5ddbc4812cf4e9b6b1a3be7'
(ROOT / 'shared/data/enable2k.json').write_bytes(output)
(ROOT / 'shared/data/ENABLE-NOTICE.txt').write_bytes(notice)
print(f'Imported {len(words):,} playable ENABLE2K entries; source notices preserved.')
