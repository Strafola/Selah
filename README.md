# Selah

Keep Scripture close while you play, study or work. When a match ends, Alt-Tab to a passage that’s ready to read. If the queue pops early, leave the page where it is and return when you have time.

Selah is a Christian Bible reader with a simple purpose. Come closer to God through his Word and prayer. Read at your pace, revisit a passage, or stay with one verse for as long as you need.

![Selah opening on the first study in Meet Jesus](docs/meet-jesus.png)

## Start here

- **Windows x64** — Open `Selah.exe` from a trusted build. The preview is unsigned. The executable includes .NET and the texts. It uses the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/), which must be installed. The program opens as a regular window. Minimize it to keep it running. Closing it exits the application.
- **Any current desktop browser** — Extract the source ZIP, then open `app/index.html`. Windows also has `Start-Selah.cmd` for the browser edition. The optional standalone HTML works by itself. Use a current browser with gzip decompression support.
- **Choosing a translation** — The King James Version opens first. Choose a translation you understand from the menu beside the reading. Try BSB for contemporary English or use Compare in the full reader.

## What to read

| Mode | How it works |
| --- | --- |
| Meet Jesus | Twelve extended Bible studies beginning in John 1, with multiple complete passages per study. Return to the approximate scroll position when you need to leave. The guide has its own saved place. |
| Short readings | Choose a section and book. Try 30 seconds, 1–2 minutes, 5 minutes, or the rest of a chapter. Adjust words per minute to fit your pace. Estimates are approximate. |
| Bible reader | Browse the full text, compare editions, study references, search and take notes. Press **b** to return to breaks. |
| Learn to pray | Read the Lord’s Prayer in Matthew 6, then speak to your Heavenly Father in your own words. Explore Jesus’ teaching on prayer, the Spirit’s help and asking for wisdom. |
| Read again | Choose **+ Keep** beside any passage. Return to the saved range for prayer or a second reading in a different translation. |

**Mark as read** saves the next passage. You can undo that choice, keep reading immediately, or leave and come back. Each book has an independent place. After the last verse, Selah continues to the next unfinished book in that section. Reading a study in Meet Jesus leaves those book positions alone.

The guide traces Christ’s identity, incarnation, sinless life, sacrifice, burial, resurrection, victory over death and invitation to come to the Father. Study notes are separate from Scripture. Where readers differ on the interpretation of 1 Peter 3–4 or John 3, compare the texts and ask God for wisdom. See [the guide](docs/guide.md) for all passages.

## Between games

- **Alt+Tab** works by default. The app does not inspect processes, detect queues, inject overlays, suspend games or assume that it knows when a match ends.
- **Ctrl+Alt+S** is optional on Windows. Right-click Selah’s system tray icon to enable it for this session. It toggles between Selah and the previous window by restoring or minimizing Selah. If another application owns the shortcut, use Alt+Tab.
- **Reminders** are off at first. Pick 1–240 minutes and start the timer. Quiet mode updates the window title and in-app indicator. Enable desktop notifications separately for a silent system notification. Notifications can appear over other apps, so leave them off while gaming if you prefer. Selah never opens a window on a timer.
- **Pause**, **Resume**, **Stop**, or **Snooze 5 min** to fit your day. Missing a reminder never marks a reading complete or queues more alerts. Marking a reading complete restarts the interval if the timer is running. The timer needs an open app or tab to notify you. Background throttling or system settings may delay or suppress alerts. If the timer elapsed while Selah was closed, the reading is ready on reopening.

On narrower windows, use **Sections** for books and **Settings** for the guide, prayer, reminders and pace. Press the same control again to return.

## How the books are grouped

Selah follows the ten groups in [Lifeway’s Explore the Bible bookshelf, page 33](https://explorethebible.lifeway.com/wp-content/uploads/2023/03/Explore_the_Bible_Kids_Summer23_Print_Extras.pdf#page=33). [Cru’s Effective Bible Study](https://www.cru.org/us/en/train-and-grow/spiritual-growth/transferable-concept-11-how-to-study-the-bible-effectively.html) gives the same ranges. These groups fit the reader’s 66-book Protestant canon. They are one way of organizing a library that includes many forms of writing.

| Old Testament | Books | New Testament | Books |
| --- | --- | --- | --- |
| The Law | Genesis through Deuteronomy | Gospels | Matthew through John |
| History | Joshua through Esther | History | Acts |
| Poetry & Wisdom | Job through Song of Solomon | Paul’s Letters | Romans through Philemon |
| Major Prophets | Isaiah through Daniel | General Letters | Hebrews through Jude |
| Minor Prophets | Hosea through Malachi | Prophecy | Revelation |

Short readings use [OpenBible.info’s section data](https://www.openbible.info/labs/bible-section-sankeys/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Our generator balances where editors of 20 translations placed headings, punctuation and passage length. Standard and brief readings each cover all 31,102 KJV verses once. The app keeps each break within one chapter. Long sentences or a change of pace may split a thought. Open the chapter to read around it.

## Reading and comparing

| Task | Control |
| --- | --- |
| Jump to a reference such as `Ps 23` or `1 John 4:8` | `:` or Ctrl+G |
| Move between books, chapters and verses | h / l or Tab, then j / k and Enter |
| First or last item | gg / G |
| Previous or next chapter | [ / ] |
| Open the version list | t or the version button in the upper right |
| Compare with a second version | x or **Compare** |
| Change the primary translation while comparing | **Swap** |
| Return to one translation | **Single** |
| Search all books, a Testament or the current book | / or Ctrl+S |
| Find in the current chapter and repeat | Ctrl+F, then n / N |
| Open the verse number grid | v |
| Open or hide Study | u |
| Read commentary and switch authors | r or **Read more** |
| Follow a cross-reference | 1 through 6 |
| Toggle a bookmark or list bookmarks | m / Shift+M |
| Highlight a verse or list highlights | c / Shift+C |
| Edit a note or list notes | i / Shift+I |
| Show recent passages | Shift+H |
| Share a passage or copy the primary verse | s / yy |
| Start or stop reading aloud | p |
| Focus on the text | f |
| Increase or decrease text size | + / − |
| Commands and help | Click Selah, Ctrl+P or ? |

Use quotes around a phrase like `"living water"`. Unquoted terms may appear in any order within one verse. Searches use the primary translation. Compare aligns verse numbers and marks gaps where the selected edition has no separate verse. On narrow screens the two translations are stacked per verse.

The Study pane shows the most specific matching passage or a labeled chapter overview. **Read more** puts that entry first, followed by other entries from the chapter. Morgan, Peake and Sutcliffe include both Testaments, with occasional gaps. Burkitt covers the New Testament. The commentaries are historical interpretations. For wording-sensitive study, check the source editions for transcription and numbering differences.

## Notes and privacy

Notes, colors and bookmarks belong to a reference across versions. The hosted reader loads compressed modules as needed from its own site. The local editions contain the same texts. The reader uses browser storage for study entries, preferences and history. There is no account sync or analytics service in the app. **Listen** uses the browser's speech engine, prefers an installed English voice and depends on the voices available on your device. Some systems use a network-based voice.

Before switching browsers, moving a local HTML file or clearing browser data, open **Study**, then **Backup** and **Save study file**. In the other copy choose **Merge a study file**. It accepts earlier Selah study backups and keeps current values if both files have the same field. A backup includes all your verse notes, highlights and marks. Keep that JSON private unless you want to share those entries.

The Windows edition writes the offline reader to `%LOCALAPPDATA%\Selah\reader` and keeps its WebView2 profile in `%LOCALAPPDATA%\Selah\profile`. The browser edition has separate storage. A study backup only contains notes, bookmarks and highlights. Break progress, kept ranges and timer preferences remain local. Reading needs no login or network. Opening reference links, updating WebView2 or choosing a network speech voice can contact external services.

## Build from source

Use Node.js 24 for the tests and browser bundles. There are no runtime npm dependencies.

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

This writes `release/windows/Selah.exe`. The build embeds the standalone reader in a single compressed Windows x64 executable. The [Windows workflow](.github/workflows/windows.yml) runs the tests, builds from the locked packages and smoke-tests startup, the extracted HTML and single-instance behavior on a fresh runner. Its artifact includes a SHA-256 checksum. Check focus, Alt-Tab, the optional shortcut, reminders, notes and backup dialogs on a Windows desktop before marking a release stable.

## Licensing

Selah’s original code, prompts and guides are available under the [MIT license](LICENSE). Scripture modules, historical commentaries, cross-references, font and third-party components retain their own terms. See [source details](SOURCES.txt), [runtime notices](app/NOTICES.txt) and [font license](app/OFL.txt). Check local publication requirements before redistributing, particularly for the KJV in the United Kingdom. The KJV module includes occasional modernized spellings. Compare your preferred print edition for precise wording.

### Optional module rebuild

This step is needed only to regenerate the packaged data. Use Python 3.11 or newer with SQLite deserialization and run the following from the project root. Downloading contacts the two repositories listed in `SOURCES.txt`. Each converter checks its input against the archive digests used in this release. If an upstream archive changes, inspect that revision before accepting new digests.

```sh
python scripts/convert_bibles.py --download
python scripts/convert_commentaries.py --download --output notes-final
node scripts/pack.mjs final notes-final
npm run sections
npm test
npm run build
npm run standalone
```

To rebuild offline, place the original Bible archives in `raw/` and commentary archives in `zips/` with their original filenames, then omit both `--download` flags. The converters use the Python standard library. The resulting JSON is indexed by canonical book, chapter and verse numbers. See `SOURCES.txt` for module filenames, rights references, formatting changes and cross-reference attribution.
