#!/usr/bin/env python3
"""Write Viskoe French translations into src/locale/locales/fr/messages.po."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PO = os.path.join(ROOT, 'src/locale/locales/fr/messages.po')
tr = json.load(open(os.path.join(ROOT, 'scripts/viskoe-art/fr_translations.json')))
tr['“{0}” feed by @{1} on Viskoe'] = 'Fil « {0} » par @{1} sur Viskoe'
tr['You must be at least 18 years old to use Viskoe. Read our <0>Terms of Service</0> for more information.'] = \
    'Vous devez avoir au moins 18 ans pour utiliser Viskoe. Lisez nos <0>conditions d’utilisation</0> pour en savoir plus.'

def q(s):
    return json.dumps(s, ensure_ascii=False)

text = open(PO).read()
blocks = text.split('\n\n')
seen, done = set(), 0
for i, b in enumerate(blocks):
    m = re.search(r'^msgid ((?:".*"\n?)+)msgstr ((?:".*"\n?)*)', b, re.M)
    if not m: continue
    mid = ''.join(json.loads(x) for x in re.findall(r'".*"', m.group(1)))
    seen.add(mid)
    if mid in tr:
        cur = ''.join(json.loads(x) for x in re.findall(r'".*"', m.group(2)))
        if not cur:
            blocks[i] = b[:m.start(2)] + q(tr[mid]) + b[m.end(2):].lstrip('\n')
            if b[m.end(2):].startswith('\n') or m.group(2).endswith('\n'):
                blocks[i] = blocks[i] if blocks[i].endswith('\n') or i == len(blocks) - 1 else blocks[i]
            done += 1
added = 0
for mid, s in tr.items():
    if mid not in seen and mid:
        blocks.append(f'msgid {q(mid)}\nmsgstr {q(s)}')
        added += 1
out = '\n\n'.join(blocks)
if not out.endswith('\n'): out += '\n'
open(PO, 'w').write(out)
print(f'filled {done}, added {added}')
