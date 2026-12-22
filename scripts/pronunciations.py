"""Refresh the Windows pronunciation index from the converter's 12 JSON Bibles.

Optional maintainer tool. Install espeakng-loader==0.2.4 and run
python scripts/pronunciations.py final/ > windows/pronunciations.tsv
Use UTF-8 when redirecting output. No eSpeak engine or data files ship with Selah.
"""
import ctypes as c
import json
from pathlib import Path
import re
import sys
import unicodedata
import espeakng_loader

root = Path(sys.argv[1])
words = set()
for edition in json.loads((root / 'catalog.json').read_text('utf-8')):
    bible = json.loads((root / (edition['id'] + '.json')).read_text('utf-8'))
    for book in bible:
        for chapter in book:
            text = unicodedata.normalize('NFD', ' '.join(chapter).lower())
            text = re.sub('[\u0300-\u036f]', '', text).replace('’', "'").replace('æ','ae').replace('œ','oe')
            words.update(re.findall(r"[a-z]+(?:'[a-z]+)*|[0-9]+(?:,[0-9]{3})*", text))

engine = espeakng_loader.load_library()
engine.espeak_Initialize(2, 0, espeakng_loader.get_data_path().encode(), 0)
if engine.espeak_SetVoiceByName(b'en-us') != 0:
    raise ValueError('Missing English voice')
engine.espeak_TextToPhonemes.restype = c.c_char_p

# Give common unstressed words a connected reading. Supply a few biblical names
# and historical spellings that a general English text reader often misreads.
overrides = {
    'a':'ə', 'an':'ən', 'and':'ænd', 'of':'əv', 'that':'ðæt', 'in':'ɪn',
    'his':'hɪz', 'him':'hɪm', 'them':'ðɛm', 'he':'hi', 'it':'ɪt', 'to':'tə',
    'my':'maɪ', 'have':'hæv', 'but':'bət', 'which':'wɪtʃ', 'be':'bi',
    'unto':'ˈʌntu', 'into':'ˈɪntu', 'were':'wɚ', 'her':'hɚ', 'word':'wˈɜɹd',
    'words':'wˈɜɹdz', 'world':'wˈɜɹld', 'earth':'ˈɜɹθ', 'first':'fˈɜɹst',
    'saith':'sˈɛθ', 'levi':'lˈiːvaɪ', 'selah':'sˈiːlə', 'amen':'ɑːmˈɛn',
    'isaac':'ˈaɪzək', 'jesus':'dʒˈiːzəs', 'christ':'kɹˈaɪst', 'israel':'ˈɪzɹiəl',
    'jesus\'s':'dʒˈiːzəsɪz', 'begotten':'bɪɡˈɑtən', 'yahweh':'jˈɑweɪ',
}
spelling = dict(zip('vnto vpon haue giue hee bee yeer iesus christes vnder vntill thoue sayde sonne goddes loue euery euer sayth sayeth vs doe shalt'.split(),
                    'unto upon have give he be year jesus christs under until thou said son gods love every ever saith saith us do shalt'.split(), strict=True))

def ipa(word):
    word = spelling.get(word, word)
    if word in overrides:
        return overrides[word]
    src = c.c_char_p(word.replace(',', '').encode())
    sounds = engine.espeak_TextToPhonemes(c.byref(src), 1, 2).decode()
    # Normalize the pronunciation for the Kokoro tokenizer.
    return sounds.translate(str.maketrans('ʲrxɬg', 'jɹklɡ', '̩‍')).strip()

sys.stdout.reconfigure(encoding='utf-8',newline='\n')
for word in sorted(words):
    sounds = ipa(word)
    if not sounds:
        raise ValueError(word)
    print(word, sounds, sep='\t')
