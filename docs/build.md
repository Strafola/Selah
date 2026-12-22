# Build from source

Run these commands from the repository root. Use Node.js 24 for the tests and browser bundles. There are no runtime npm dependencies.

```sh
npm test
npm run build
npm run standalone
```

The static reader is in `dist/` and the single-file edition is in `release/Selah-KJV.html`. To regenerate the reading divisions, run `npm run sections`. Check for drift with `node scripts/sections.mjs --check`.

For optional end-to-end tests, install Playwright for development with `npm install --no-save --package-lock=false playwright`, run `npx playwright install chromium`, then `node tests/browser.cjs`. Set `CHROMIUM_PATH` to use an existing browser executable. The tests open both the source and standalone editions, navigate all twelve studies, check reading progress, exercise the timer and verify that the app makes no HTTP requests in these flows.

For Windows, install the .NET 10 SDK version in `global.json`. The first restore needs NuGet access. Run the following from the project root.

```sh
npm run windows
```

This writes `release/windows/Selah.exe`. The build embeds the standalone reader in a single compressed Windows x64 executable. The [Windows workflow](../.github/workflows/windows.yml) runs the tests, builds from the locked packages and smoke-tests startup, the extracted HTML and single-instance behavior on a fresh runner. Its artifact includes a SHA-256 checksum. Check focus, Alt-Tab, the optional shortcut, reminders, notes and backup dialogs on a Windows desktop before marking a release stable.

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

To rebuild offline, place `akjv.txt`, `asv.txt`, `erv.txt` and the original Bible archives in `raw/` and commentary archives in `zips/` with their original filenames, then omit both `--download` flags. The converters use the Python standard library. The resulting JSON is indexed by canonical book, chapter and verse numbers. See `SOURCES.txt` for module filenames, rights references, formatting changes and cross-reference attribution.
