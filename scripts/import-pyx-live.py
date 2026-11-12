#!/usr/bin/env python3
"""Import the public View Cards data, never page scripts or player/session data.

All 52 sets were selected and View Cards inspected in Safari on 2026-11-11.
Input is the preserved data-only JSON snapshot; no browser automation or SQL execution.
"""
import hashlib
import html
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'server/data/sources/pyx-live-2026-11-11.json'
raw = source.read_bytes()
assert hashlib.sha256(raw).hexdigest() == 'f2337a6525373f15588436f38f71acca959d6d841cfb0312658013045387c8ad', 'Source changed; review the live catalog and license before updating this pin.'
data = json.loads(raw)
assert len(data['cardSets']) == 52 and len(data['blackCards']) == 718 and len(data['whiteCards']) == 2695

def text(value):
    value = re.sub(r'<br\s*/?>', '\n', value, flags=re.I)
    value = re.sub(r'</?i>', '', value)
    assert not re.search(r'<[^>]+>', value), 'Review an unfamiliar source markup before importing.'
    return html.unescape(value)

packs = {}
for deck in data['cardSets'].values():
    prompts, answers = [], []
    for card_id in deck['blackCards']:
        card = data['blackCards'][str(card_id)]
        assert card['pick'] in [1, 2, 3] and card['draw'] in [0, 1, 2, 3]
        prompts.append(dict(sourceId=f'pyx-live-black-{card_id}', text=text(card['text']), pick=card['pick'], draw=card['draw']))
    for card_id in deck['whiteCards']:
        answers.append(dict(sourceId=f'pyx-live-white-{card_id}', text=text(data['whiteCards'][str(card_id)]['text'])))
    packs[f'pyx-live-{deck["id"]}'] = dict(
        name=deck['name'] + ' · Xyzzy live', collection='xyzzy-live',
        author='Cards Against Humanity LLC; database by Andy Janata',
        license='CC BY-NC-SA3.0', licenseUrl='https://creativecommons.org/licenses/by-nc-sa/3.0/',
        source='https://pyx-1.pretendyoure.xyz/zy/viewcards.jsp',
        sourceSha256=hashlib.sha256(raw).hexdigest(),
        sourcePageSha256='e9c86fa3636c7324f27a0a8698167ba5de74bc7083e1cfda4e032e14ada0917f',
        licenseSource='https://pyx-1.pretendyoure.xyz/zy/license.html',
        edition='Live PYX View Cards snapshot, 2026-11-11; ' + deck['description'],
        modifications='Extracted public card data only; converted HTML italics to plain text and decoded line breaks/entities. Wording, pack membership, source identities and Pick/Draw retained.',
        prompts=prompts, answers=answers,
    )
(ROOT / 'server/data/pyx-live-packs.json').write_text(json.dumps(packs, ensure_ascii=False, indent=2) + '\n')
print(f'Imported {len(packs)} live Xyzzy packs: 718 black and 2695 white source identities.')
