# Build from source

Run these commands from the repository root. Use Node.js 24 for the tests and browser bundles. There are no runtime npm dependencies.

```sh
npm test
npm run build
npm run standalone
```

The static reader is in `dist/` and the single-file edition is in `release/Selah-KJV.html`. To regenerate the reading divisions, run `npm run sections`. Check for drift with `node scripts/sections.mjs --check`.

For optional end-to-end tests, install Playwright for development with `npm install --no-save --package-lock=false playwright`, run `npx playwright install chromium`, then `node tests/browser.cjs`. Set `CHROMIUM_PATH` to use an existing browser executable. The tests open both the source and standalone editions, follow links from What Jesus promises into Bible reader, check reading progress, exercise the timer and verify that the app makes no HTTP requests in these flows.

For Windows, install the .NET 10 SDK version in `global.json`. The first restore needs NuGet access. The first Windows build also needs access to Hugging Face for the two voice files. Run the following from the project root.

```sh
npm run windows
```

This writes `release/windows/Selah.exe`. The build embeds the standalone reader in a single compressed Windows x64 executable. The [Windows workflow](../.github/workflows/windows.yml) runs the tests, builds from the locked packages and smoke-tests startup, the extracted HTML and single-instance behavior on a fresh runner. It also checks alignment in the packaged window at its initial size and after resizing. Its artifact includes a SHA-256 checksum. Check focus, Alt-Tab, the optional shortcut, reminders, notes and backup dialogs on a Windows desktop before marking a release stable.

## Optional module rebuild

This step is needed only to regenerate the packaged data. Use Python 3.11 or newer with SQLite deserialization and run the following from the project root. Downloading contacts OpenBible.com and the two repositories listed in `SOURCES.txt`. Each converter checks its inputs against the digests used in this release. If a source file changes, inspect that revision before accepting new digests.

```sh
python scripts/convert_bibles.py --download
python scripts/convert_commentaries.py --download --output notes-final
node scripts/pack.mjs final notes-final
npm run sections
npm test
npm run build
npm run standalone
```

To rebuild offline, place `akjv.txt`, `asv.txt`, `erv.txt` and the original Bible archives in `raw/` and commentary archives in `zips/` with their original filenames, then omit both `--download` flags. The converters use the Python standard library. The resulting JSON is indexed by canonical book, chapter and verse numbers. See `SOURCES.txt` for module filenames, rights references and formatting changes.

## Offline speech on Windows

[Voice.targets](../windows/Voice.targets) downloads the quantized Kokoro model and Heart voice from [this pinned ONNX Community revision](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) on the build machine. To use a local cache, place `model_quantized.onnx` and `af_heart.bin` in `windows/obj/voice/`. The build checks both SHA-256 values before embedding the files. The executable includes the CPU runtime, tokenizer, voice, pronunciation list and [notices](../app/voice-licenses.txt). No download runs inside the reader.

The checked-in pronunciation index covers the twelve bundled editions. If you change the texts, use the converter’s JSON output and Python with `espeakng-loader==0.2.4` to regenerate the index. Run `python scripts/pronunciations.py final/ > windows/pronunciations.tsv` in a UTF-8 shell. Check the result for names and older spellings before committing. This tool is only for preparing data.

The Windows smoke test runs `Selah.exe --check-voice` to synthesize Psalm 23:1 in memory and check for a non-silent signal. An exit code of zero means it passed. Check **Listen**, **Stop** and the reminder chime with headphones or speakers before marking a release stable.
