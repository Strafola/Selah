"""Build the plain-text, 66-book reading dataset from the modules in sources.txt.

Requires Python 3.11+ with sqlite3.deserialize. Place each unmodified archive in
raw/ under its original source name, or rename it to the catalog ID with .zip.
For the three OpenBible texts put akjv.txt, asv.txt and erv.txt in raw/.
Run python3 scripts/convert_bibles.py from the project root. Pass IDs to rebuild only those.
"""
from pathlib import Path
import hashlib
import urllib.request
import html
import json
import re
import sqlite3
import sys
import zipfile

catalog = {
    'AKJV': ('American King James Version', 'King James wording with updated spelling and vocabulary.', 'akjv.txt'),
    'ASV': ('American Standard Version', 'The American revision published in 1901.', 'asv.txt'),
    'ERV': ('English Revised Version', 'The English revision of the King James Bible published in 1885.', 'erv.txt'),
    'KJV': ('King James Version', 'Traditional English with the familiar phrasing of the 1611 translation.', 'KJV'),
    'BSB': ('Berean Study Bible', 'Contemporary English for reading aloud and studying Scripture.', 'BSB'),
    'YLT': ('Young’s Literal Translation', 'Robert Young’s close rendering of Hebrew and Greek word order.', 'YLT'),
    'DARBY': ('Darby Bible', 'John Nelson Darby’s translation from the original languages.', 'Darby'),
    'BBE': ('Bible in Basic English', 'A translation that uses a limited vocabulary of common English words.', 'BBE'),
    'RV': ('Revised Version', 'A British revision of the King James Version, from the 1895 edition.', 'RV1895'),
    'NHEB': ('New Heart English Bible', 'A modern English translation with contemporary vocabulary.', 'NHEB'),
    'GENEVA': ('Geneva Bible', 'An early English Bible with the historical spelling of the 1560 translation.', 'Geneva'),
    'COV': ('Coverdale Bible', 'Miles Coverdale’s English translation, first published in 1535.', 'Coverdale'),
}

digests = {
    'KJV': 'd43fac0c28ab9cbef153a01d76c738667fd2bbcebb0ef72e4a150de52d3bda4d',
    'AKJV': '3678696ed111c20f3347f303ce0cffcd9bcb209cc6ea2394ccff67cbc504018c',
    'ASV': 'aecff150eb9cadb2b178bc1a9bc67690c5d726401531d8d6a113ba82db7108cc',
    'ERV': 'ea90f0b6caf99686cab456f297989be2a7f383a011b45f2521fd80c4adc0feac',
    'BSB': '0e353fc87df86de2bb175274ad8df5d485d449213802957e08a73e74e44ec3b1',
    'YLT': '775b004486827a42666c79e54d178af33a0de9c8ede7b69cb657fbb589739a16',
    'DARBY': 'c5a2fc74c4d48656496c4d123551807f89979fd86b14a4192a11e1216cf57eeb',
    'BBE': 'cb181e4f2d6dc08dfcd5b433e3fd6d031810ab68210a2ce54a5eabd1c84d3793',
    'RV': '5615ff7eace59fd3b0633390140041456b59e35294c8d43f629b32818818db15',
    'NHEB': '1b5b61effe15e57da2e91b1b79369db50868202820cd1b641eae0dd4bb9e876c',
    'GENEVA': '86686883aa19b0d90850e7d04b0f1fa214ff4540f62e91a6f107b832057ed93f',
    'COV': '4b82a614a48f810f5a3abb445d6620d5a3b3bd5f44e57751d832db39a682d1bf',
}

def verified(id, file, url):
    if not file.exists() and '--download' in sys.argv:
        with urllib.request.urlopen(url, timeout=90) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != digests[id]:
            raise ValueError(f'Unexpected source digest from {url}')
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(data)
    data = file.read_bytes()
    if hashlib.sha256(data).hexdigest() != digests[id]:
        raise ValueError(f'Integrity check failed for {file}')
    return data


def openbible(id, base):
    name, _, source = catalog[id]
    data = verified(id, Path('raw', source), 'https://openbible.com/textfiles/' + source)
    lines = iter(data.decode('utf-8-sig').splitlines())
    if next(lines) != id or next(lines) != name:
        raise ValueError(f'Unexpected heading in {source}')
    # These files have a row for each KJV address, including blank verses.
    books_js = (Path(__file__).resolve().parents[1] / 'app/BOOKS.js').read_text(encoding='utf-8')
    books = json.loads(books_js.split('=', 1)[1].split(';', 1)[0])
    result = []
    for b, chapters in enumerate(base):
        book = []
        for c, verses in enumerate(chapters, 1):
            chapter = []
            for v in range(1, len(verses) + 1):
                address, text = next(lines).split('\t')
                title = 'Psalm' if books[b] == 'Psalms' else books[b]
                if address != f'{title} {c}:{v}':
                    raise ValueError(f'Unexpected address in {source}: {address}')
                chapter.append(text)
            book.append(chapter)
        result.append(book)
    if next(lines, None) is not None:
        raise ValueError(f'Unexpected extra lines in {source}')
    return result


def read_db(id):
    file = Path('raw', id + '.zip')
    if not file.is_file():
        file = Path('raw', catalog[id][2] + '.bible.zip')
    verified(id, file, 'https://raw.githubusercontent.com/otseng/UniqueBible_Bibles/main/' + file.name)
    with zipfile.ZipFile(file) as archive:
        db = sqlite3.connect(':memory:')
        db.deserialize(archive.read(next(x for x in archive.namelist() if x.endswith('.bible'))))
        db.execute('PRAGMA trusted_schema = OFF')
        db.execute('PRAGMA query_only = ON')
        return db

# These headings are attached to verses in the unformatted BSB module.
bsb_headers = {
    (4, 4, 20): 'The Duties of the Gershonites (Numbers 3:21-26; Numbers 4:38-41; 1 Chronicles 23:7-11)',
    (4, 30, 1): 'Laws Concerning Vows (Matthew 5:33-37)',
    (19, 1, 1): 'The Two Paths (Matthew 5:3-12; Luke 6:20-23)',
    (19, 42, 1): 'As the Deer Pants for the Water',
    (19, 73, 1): 'Surely God is Good to Israel',
    (19, 90, 1): 'The Lord Our Dwelling Place',
    (19, 107, 1): 'Let the Redeemed of the LORD Say So',
}

# Keep punctuation edits local to confirmed duplicate marks in specific modules.
punctuation_repairs = {
    ('COV', 2, 33, 9): ('..', '.'),
    ('COV', 11, 1, 20): ('.,', ','),
    ('COV', 21, 8, 15): ('.+', '.'),
    ('COV', 40, 9, 4): ('?.', '?'),
    ('COV', 47, 1, 17): ('.?', '?'),
    ('KJV', 66, 6, 8): ('.?', '.'),
    ('NHEB', 11, 7, 6): ('.;', ';'),
    ('NHEB', 27, 5, 17): (';.', '.'),
    ('RV', 7, 20, 39): ('.:', '.'),
    ('RV', 12, 6, 32): ('.?', '?'),
    ('RV', 28, 14, 4): ('..', '.'),
}

def clean(s, id, reference):
    s = html.unescape(s or '').strip()
    if s in ('', '[]', '***', '...', '- - -', '(Omitted Text)'):
        return ''
    if (id, *reference) in punctuation_repairs:
        before, after = punctuation_repairs[id, *reference]
        assert before in s
        s = s.replace(before, after, 1)
    if id == 'BSB' and reference in bsb_headers:
        s = s.replace(bsb_headers[reference], '')
    if id == 'KJV':
        s = s.replace('[', '').replace(']', '')
    if id == 'DARBY':
        s = s.replace('*', '').replace('+', '')
    if id == 'BBE':
        s = s.replace('***', '')
    s = s.replace(',,', ',').replace(': :', ':').replace(',:', ':').replace('?,', '?').replace(';?', '?')
    s = re.sub(r'(?<=[A-Za-z][,.:;!?])(?=[A-Za-z])', ' ', s)
    s = ' '.join(s.split())
    assert not re.search(r'[<>\ufffd]|\b[GH]\d+\b', s), (id, reference)
    return s

def write_json(name, value):
    out = Path('final', name + '.json')
    temp = out.with_suffix('.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    temp.replace(out)

def convert(id):
    db = read_db(id)
    bible = [[] for _ in range(66)]
    query = """SELECT Book, Chapter, Verse, Scripture FROM Verses
               WHERE Book BETWEEN 1 AND 66 AND Chapter >= 1 AND Verse >= 1
               ORDER BY Book, Chapter, Verse"""
    for b, c, v, s in db.execute(query):
        book = bible[b-1]
        while len(book) < c:
            book.append([])
        chapter = book[c-1]
        assert len(chapter) < v, (id, b, c, v)
        chapter.extend([''] * (v-1-len(chapter)))
        chapter.append(clean(s, id, (b, c, v)))
    db.close()
    count = sum(bool(v) for book in bible for chap in book for v in chap)
    chapters = sum(len(book) for book in bible)
    print(id, len(bible), chapters, count)
    assert all(book and all(any(chapter) for chapter in book) for book in bible)
    assert chapters == 1189 and count > 31000
    return bible

if __name__ == '__main__':
    Path('final').mkdir(exist_ok=True)
    base = convert('KJV')
    for id in ([arg for arg in sys.argv[1:] if arg != '--download'] or catalog):
        if catalog[id][2].endswith('.txt'):
            data = openbible(id, base)
        else:
            data = base if id == 'KJV' else convert(id)
        assert len(base) == len(data)
        for base_book, book in zip(base, data):
            assert len(base_book) == len(book)
            for base_chap, chap in zip(base_book, book):
                assert len(chap) <= len(base_chap)
                chap.extend([''] * (len(base_chap) - len(chap)))
        write_json(id, data)
    write_json('catalog', [
        dict(id=id, name=name, description=desc)
        for id, (name, desc, source) in catalog.items() if Path('final', id+'.json').exists()
    ])
