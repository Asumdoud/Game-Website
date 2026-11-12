#!/usr/bin/env python3
"""Read the official free Family Edition low-ink PDF; preserve page/position provenance.

This imports its card content into the classic engine, not a renamed custom deck.
Requires pdfplumber only in the tooling environment. Input is never changed.
"""
import hashlib
import json
from pathlib import Path
import re
import sys
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
assert hashlib.sha256(source.read_bytes()).hexdigest() == '4a227e74b2678ecd8c45cabc49809fccfdd26f11802b2edf514d256628eed6bb', 'Source changed; review the PDF and license before updating this pin.'
prompts, answers, positions = [], [], []
with pdfplumber.open(source) as pdf:
    assert len(pdf.pages) == 33
    assert 'Family Edition Rules' in pdf.pages[1].extract_text()
    for i, page in enumerate(pdf.pages[2:], 2):
        rectangles = sorted([r for r in page.rects if 140 < r['width'] < 146 and 140 < r['height'] < 147], key=lambda r: (round(r['top']), round(r['x0'])))
        for j, r in enumerate(rectangles):
            value = page.crop((r['x0'] + 5, r['top'] + 5, r['x1'] - 5, r['bottom'] - 17)).extract_text(x_tolerance=1, y_tolerance=3) or ''
            value = re.sub(r'_{3,}', '____', ' '.join(value.split()))
            if not value: continue
            card = dict(sourceId=f'cah-family-print-p{i+1}-{j+1}', text=value, sourcePage=i + 1)
            if i < 7:
                card.update(pick=max(1, value.count('____')), draw=0); prompts.append(card)
            else: answers.append(card)
            positions.append([i + 1, j + 1])
assert len(prompts) == 95 and len(answers) == 505, (len(prompts), len(answers))
assert all(p['pick'] in [1, 2] for p in prompts)
pack = dict(name='Family Edition · official free printable', collection='official-printable', author='Cards Against Humanity LLC',
    source='https://cdn.sanity.io/files/vc07edlh/production/e3f1de78a0a6f355f269ecf7f5ee1b7517f4085c.pdf',
    sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
    license='CC BY-NC-SA4.0', licenseUrl='https://creativecommons.org/licenses/by-nc-sa/4.0/', licenseSource='https://www.cardsagainsthumanity.com/#steal',
    edition='Official33-page Family Edition free printable currently linked by CAH; early2020 edition, not current retail additions',
    modifications='Extracted each card rectangle; whitespace and blank lengths normalized; Pick/Draw metadata and source-page identities added. Original wording retained.',
    prompts=prompts, answers=answers)
(ROOT / 'server/data/cah-family.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
print('Imported Family printable:', len(prompts), 'black,', len(answers), 'white cards.')
