# Rules for working on Selah

Selah is an offline Bible reader for Windows. Its three tabs are What Jesus promises,
Bible reader and Bookshelf.

## Language
- Keep the reader in plain JavaScript, HTML and CSS. Keep the Windows window in C#.
- Do not rewrite the app in another language. Do not add a framework, npm runtime
  dependency or build step.

## Never open these files. They are generated and huge
- app/data/ (25 MB of compressed Bibles and commentaries)
- app/XREF.js, app/sections.js, app/catalog.js
- release/, dist/, app/NOTICES.txt
If you need to know a file's format, read scripts/pack.mjs or app/modules.js.
Exclude these paths from every search.

## Where things are
- app/index.html    page layout for all three tabs
- app/breaks.js     navigation, prayer, promises and reminders. Styles: breaks.css
- app/terminal.js   Bible reader, keyboard shortcuts, dialogs. Styles: terminal.css
- app/plan.js       reading progress and backup rules
- app/progress.js   saves reading progress and loads older saves
- app/place.js      the gold word
- app/core.js       verse lookup and search
- app/promises.js   What Jesus promises, its notes and links to Bible reader
- app/references.js passages for God’s promises, grouped by topic
- windows/          the Windows window and tray icon

## Working style
- Search for the function you need. Do not read whole files first.
- Change only what the task asks for. No renaming or reformatting along the way.
- Never lose saved notes, highlights, bookmarks, saved passages, progress or the
  gold word. If saved data changes shape, convert the old data and test that.
- The app must work offline and make no network requests.
- Every control must work with the keyboard and show a visible focus outline.

## Writing in the app
- Write like you are telling a friend what a button does. Short, everyday words.
- Say what happens when they click it. Use a real example.
- Do not use: seamless, powerful, effortless, unlock, elevate, enhance, dive in,
  journey, explore, robust, or "whether you're X or Y".
- Keep the app's own notes separate from the words of Scripture.

## Before you say you are done
- Run: npm test, npm run standalone, node tests/browser.cjs
- Add a test for each bug you fix.
- Keep the final report short: what changed, test results, anything unfinished.
