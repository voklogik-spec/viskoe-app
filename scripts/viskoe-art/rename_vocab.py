#!/usr/bin/env python3
"""Rename user-facing words to Viskoe vocabulary in message strings only.
followers -> Viskers, follower -> Visker, posts -> Visks, post -> Visk."""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORDS = [(r'[Ff]ollowers', 'Viskers'), (r'[Ff]ollower', 'Visker'), (r'[Pp]osts', 'Visks'), (r'[Pp]ost', 'Visk')]
MSG_LINE = re.compile(r"(msg`|l`|<Trans|one=|other=|few=|many=|zero=|two=)")
JSX_TEXT = re.compile(r"^\s*[A-Za-z][^{}<>=;()`'\"]*$")   # plain text line inside <Trans>...</Trans>
def sub_outside_code(seg):
    # replace only outside ${...} and {...}
    out, depth, buf = [], 0, ''
    i = 0
    while i < len(seg):
        c = seg[i]
        if c == '{':
            if depth == 0: out.append(conv(buf)); buf = ''
            depth += 1; buf += c
        elif c == '}' and depth:
            depth -= 1; buf += c
            if depth == 0: out.append(buf); buf = ''
        else: buf += c
        i += 1
    out.append(conv(buf) if depth == 0 else buf)
    return ''.join(out)
def conv(t):
    for pat, rep in WORDS:
        t = re.sub(r"(?<![\w$./#@'\":-])" + pat + r"(?![\w'\":-])", rep, t)
    return t
dry = '--dry' in sys.argv
total, files = 0, 0
for root, dirs, fs in os.walk(os.path.join(ROOT, 'src')):
    if any(x in root for x in ('/locale', '__tests__', '__fixtures__', 'Storybook', '__mocks__')): continue
    for f in fs:
        if not f.endswith(('.ts', '.tsx')) or '.test.' in f: continue
        p = os.path.join(root, f); lines = open(p).read().split('\n'); n = 0
        in_trans = 0
        for i, l in enumerate(lines):
            opens, closes = l.count('<Trans'), l.count('</Trans>')
            target = MSG_LINE.search(l) or (in_trans and JSX_TEXT.match(l))
            if target and not l.strip().startswith(('import', '//', '*')) and 'comment=' not in l:
                # only touch the string part after the trigger
                m = MSG_LINE.search(l)
                start = m.start() if m else 0
                nl = l[:start] + sub_outside_code(l[start:])
                if nl != l:
                    lines[i] = nl; n += 1
            in_trans += opens - closes
            if in_trans < 0: in_trans = 0
        if n:
            files += 1; total += n
            if not dry: open(p, 'w').write('\n'.join(lines))
            else: print(os.path.relpath(p, ROOT), n)
print(f'{total} lines in {files} files' + (' (dry run)' if dry else ''))
