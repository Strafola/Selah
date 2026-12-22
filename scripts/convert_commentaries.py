#!/usr/bin/env python3
"""Convert four UniqueBible modules to indexed JSON. Python 3.9+, standard library.

Usage
    python convert_commentaries.py --download
    python convert_commentaries.py --archives ./zips --output ./final

Each <archive ID>.zip is the corresponding c<ID>.commentary.zip from the source
repository. Original filenames are also accepted. The downloader verifies each
archive against a pinned SHA-256 digest and refuses unexpected revisions.
"""
import argparse
import hashlib
from html import unescape
import json
from pathlib import Path
import re
import sqlite3
import tempfile
import urllib.request
import zipfile

REPO = "darrelwright/UniqueBible_Commentaries"
MODULES = [
    ("Morgan_G_Campbell", "morgan", "G. Campbell Morgan",
     "Exposition on the Whole Bible", "gcm/zechariah-10",
     "ddf137e9a78f96723cc319c5e56da876fc49eb96d64fb1fef008ec55c2a8c309"),
    ("Peake", "peake", "Arthur S. Peake",
     "Commentary on the Bible", "pfc/psalms-95",
     "55d8f86480a2a78455ffc26906db1921a8ad7477c815a74e0dc182c6c4bb798e"),
    ("Sutcliffe", "sutcliffe", "Joseph Sutcliffe",
     "A Commentary on the Old and New Testaments", "jsc/genesis-1",
     "01e52f74dda46596fa884fccd396e2a52c14309a352054091f5b49bcc51fe692"),
    ("WBEN", "burkitt", "William Burkitt",
     "Expository Notes on the New Testament", "wbc/hebrews-11",
     "cf80ac8d3547408244f64825ad0ead72af64248473ae6f9e64cc41076d708740"),
]
HEADER = re.compile(
    r'<ref onclick="bcv\((\d+),(\d+),(\d+)\)"><u><b>'
    r'(\d+):(\d+)(?:-(\d+))?</b></u></ref><br>'
)
VERSE = re.compile(r'<vid id="v\d+\.\d+\.(\d+)"></vid>')


def clean(source, module):
    """Strip source markup without loading images or following links."""
    source = re.sub(r'</?p(?: [^>]*)?/?>|<br/?>', '\n', source)
    source = unescape(re.sub(r'<[^>]+>', '', source))
    # Specific transcription artifacts in the source archives. Restrict
    # restorations to known strings so they cannot affect unrelated entries.
    if module == 'Peake':
        source = source.replace('Him.MK’s', 'Him. MK’s')
        source = source.replace('HYPERLINK "64.fi"', '')
        source = source.replace('HYPERLINK "file:///Vord"', 'Word')
        source = source.replace('\x91דṣ?â râ h', 'ʿăṣārâ')
        source = source.replace('kí ng shall pé rish from Gá za', 'kíng shall pérish from Gáza')
        source = source.replace('A\x9c hkelon shall (nי ver) be inhב bited',
                                'Áshkelon shall (néver) be inhábited')
        source = source.replace('bá stard-race shall be cú t', 'bástard-race shall be cút')
    if module == 'Morgan_G_Campbell':
        source = re.sub(r'(?<=[a-z]) +[,.:](?=[A-Za-z])', ' ', source)
    if module in ('Morgan_G_Campbell', 'WBEN'):
        source = re.sub(r"(?<=[a-z]);s\b", "'s", source)
        source = re.sub(r'(?<=[a-z])([,;:.])(?=[A-Za-z])', r'\1 ', source)
    paragraphs = []
    for line in source.splitlines():
        line = ' '.join(line.split())
        if not line:
            continue
        line = re.sub(r' +([,.;:!?\)\]”])', r'\1', line)
        line = re.sub(r'([\(\[“‘]) +', r'\1', line)
        line = re.sub(r'(?<=\w)’ (s|t|d|ll|re|ve)\b', r'’\1', line)
        line = re.sub(r'(?<=\w)æ (?=[a-z])', 'æ', line)
        paragraphs.append(line)
    return '\n\n'.join(paragraphs)


def read_rows(archive, module):
    with tempfile.TemporaryDirectory() as temp:
        db = Path(temp) / 'source.sqlite'
        with zipfile.ZipFile(archive) as z:
            db.write_bytes(z.read(f'c{module}.commentary'))
        conn = sqlite3.connect(db.resolve().as_uri() + '?mode=ro&immutable=1', uri=True)
        try:
            conn.execute('PRAGMA trusted_schema=OFF')
            yield from conn.execute(
                'SELECT Book,Chapter,Scripture FROM Commentary '
                'WHERE Book BETWEEN 1 AND 66 AND Chapter>0 ORDER BY Book,Chapter'
            )
        finally:
            conn.close()


def convert(archive, module):
    sections = {}
    for book, chapter, markup in read_rows(archive, module):
        blocks = markup.split('<hr>')[1:]
        last_verse = max(map(int, VERSE.findall(markup)))
        headers = [HEADER.search(block) for block in blocks]
        if not blocks or not all(headers):
            raise ValueError(f'Unexpected heading in {module} {book}:{chapter}')
        for index, (block, header) in enumerate(zip(blocks, headers)):
            b, c, v, printed_ch, start, end = [int(s or 0) for s in header.groups()]
            if (b, c, v, printed_ch) != (book, chapter, start, chapter):
                raise ValueError(f'Inconsistent reference {header.group(0)}')
            if module == 'WBEN':
                # Burkitt has only verse starts. The embedded verse anchors
                # advance until the next section or the end of the chapter.
                if index+1 < len(headers):
                    end = int(headers[index+1].group(5))-1
                    if end < start:
                        # Luke 24:13 has one stray fragment before the full entry.
                        if (book,chapter,start) != (42,24,13):
                            raise ValueError(f'Unexpected repeated heading {book}:{chapter}:{start}')
                        continue
                else:
                    end = last_verse
            if module in ('Sutcliffe','Morgan_G_Campbell') and len(blocks) == 1:
                # These two are chapter expositions. Single-chapter books
                # sometimes carry the label 1:1 for the entire book.
                start = end = 0
            if start == 0:
                label = '0'
            elif end > start:
                label = f'{start}-{end}'
            else:
                label = str(start)
            passage = f'{book}:{chapter}:{label}'
            body = clean(block[header.end():], module)
            if not body:
                continue
            parts = sections.setdefault(passage, [])
            if body not in parts:
                parts.append(body)
    return {key: '\n\n'.join(parts) for key, parts in sections.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archives', type=Path, default=Path('zips'))
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--output', type=Path, default=Path('final'))
    args = parser.parse_args()
    args.archives.mkdir(exist_ok=True, parents=True)
    args.output.mkdir(exist_ok=True, parents=True)
    catalog = []
    sources = [
        'Commentaries',
        '',
        f'Text source  https://github.com/{REPO}',
        'Each entry below links to its source module and to a StudyLight.org',
        'page that identifies the corresponding work as public domain.',
        'StudyLight.org was used for bibliographic checks only.',
        '',
        'This edition contains chapter and passage entries for the 66 books',
        'of the Protestant canon. Book introductions, markup and embedded',
        'images are omitted. Repeated sections at the same reference are',
        'combined. Burkitt’s verse ranges follow the source’s verse anchors.',
        'A few malformed links, corrupted characters and punctuation spacing',
        'errors have been repaired. The converter records those changes.',
        'The source modules have some gaps, spelling and transcription errors.',
        'These notes are historical interpretations separate from Bible text.',
        ''
    ]
    for module, name_id, author, title, rights, digest in MODULES:
        filename = f'c{module}.commentary.zip'
        archive = args.archives / filename
        if not archive.exists():
            archive = args.archives / f'{module}.zip'
        if not archive.exists() and args.download:
            url = f'https://raw.githubusercontent.com/{REPO}/master/{filename}'
            with urllib.request.urlopen(url, timeout=90) as response:
                data = response.read()
            if hashlib.sha256(data).hexdigest() != digest:
                raise ValueError(f'Unexpected archive digest from {url}')
            archive.write_bytes(data)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Archive integrity check failed for {archive}')
        notes = convert(archive, module)
        path = args.output / f'{name_id}.json'
        path.write_text(json.dumps(notes, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        count = len(notes)
        chapters = len({key.rsplit(':',1)[0] for key in notes})
        print(f'{author}: {count:,} entries, {chapters:,} chapters')
        catalog.append(dict(id=name_id, name=author, description=title))
        sources.extend([
            f'{author} — {title}',
            f'{module} ({count:,} entries, {chapters:,} chapters)',
            f'https://github.com/{REPO}/blob/master/{filename}',
            f'https://www.studylight.org/commentaries/eng/{rights}.html',
            ''
        ])
    (args.output/'catalog.json').write_text(json.dumps(catalog, indent=2)+'\n', encoding='utf-8')
    (args.output/'sources.txt').write_text('\n'.join(sources), encoding='utf-8')


if __name__ == '__main__':
    main()
