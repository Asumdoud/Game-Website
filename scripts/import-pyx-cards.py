#!/usr/bin/env python3
"""Convert PYX's explicitly licensed PostgreSQL COPY data without executing SQL.

Usage: python3 scripts/import-pyx-cards.py /path/to/PretendYoureXyzzy/cah_cards.sql
Source revision and digest are pinned; no arbitrary Cardcast decks are imported.
"""
import hashlib
import html
import json
from pathlib import Path
import re
import sys

REVISION = '10525012c69c76d902148828ff946545563faf80'
SOURCE_SHA256 = 'a4719cb1c11fd8f445fb3a2975f05812e028bcb4865eec9d046ae93e87a3e37a'
source = Path(sys.argv[1])
raw = source.read_bytes()
assert hashlib.sha256(raw).hexdigest() == SOURCE_SHA256, 'Source changed: review provenance/license before updating the pin.'
sql = raw.decode('utf-8')
assert sql.startswith("-- Pretend You're Xyzzy cards by Andy Janata is licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 3.0 Unported License.")
tables = {}
for match in re.finditer(r'^COPY (\w+) \(([^)]+)\) FROM stdin;\n(.*?)\n\\\.', sql, re.M | re.S):
    columns = match[2].split(', ')
    tables[match[1]] = [dict(zip(columns, row.split('\t'))) for row in match[3].splitlines()]
assert len(tables['card_set']) == 42

def text(value):
    # This pinned export has no COPY escapes in card fields. Fail rather than silently corrupt.
    assert '\\' not in value
    value = re.sub(r'<br\s*/?>', '\n', value, flags=re.I)
    value = re.sub(r'</?i>', '', value)
    assert not re.search(r'<[^>]+>', value)
    return html.unescape(value)

black = {r['id']: r for r in tables['black_cards']}
white = {r['id']: r for r in tables['white_cards']}
packs = {}
for deck in tables['card_set']:
    if deck['active'] != 't':
        continue
    prompts, answers = [], []
    for link in tables['card_set_black_card']:
        if link['card_set_id'] == deck['id']:
            card = black[link['black_card_id']]
            prompts.append(dict(sourceId='pyx-black-' + card['id'], text=text(card['text']), pick=int(card['pick']), draw=int(card['draw'])))
    for link in tables['card_set_white_card']:
        if link['card_set_id'] == deck['id']:
            card = white[link['white_card_id']]
            answers.append(dict(sourceId='pyx-white-' + card['id'], text=text(card['text'])))
    packs['pyx-' + deck['id']] = dict(
        name=deck['name'] + ' · Xyzzy',
        author='Cards Against Humanity LLC; database by Andy Janata',
        license='CC BY-NC-SA3.0',
        licenseUrl='https://creativecommons.org/licenses/by-nc-sa/3.0/',
        source=f'https://github.com/ajanata/PretendYoureXyzzy/blob/{REVISION}/cah_cards.sql',
        sourceSha256=hashlib.sha256(raw).hexdigest(),
        edition='PYX published Q3 2017 card database',
        modifications='Converted to JSON; HTML italics made plain text, line breaks/entities decoded; original wording, membership, card identities and draw/pick values retained.',
        prompts=prompts, answers=answers,
    )
output = Path(__file__).resolve().parents[1] / 'server/data/pyx-packs.json'
output.write_text(json.dumps(packs, ensure_ascii=False, indent=2) + '\n')
print(f'Imported {len(packs)} packs, {len(black)} unique black and {len(white)} unique white cards.')
