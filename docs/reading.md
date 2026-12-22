# Reading in Selah

[Download Selah for Windows](https://github.com/Strafola/Selah/releases/download/v4.0.0-preview.3/Selah.exe) · [Meet Jesus](guide.md) · [Project home](../README.md)

## Pick up where you left off

Choose **Meet Jesus**, **Read by book**, or **Bible reader** at the top of the window. The highlighted button shows where you are. **Back to reading** returns you to the study or short passage you left. Press **b** to move between that reading and the full Bible. The shortcut stays out of the way while you type a note.

**Meet Jesus** opens with John 1. Use the study list to change lessons or choose a reference to jump to it. The guide remembers how far you scrolled. Select **God’s promises** for more passages by topic. Choose a title to open the passage, then **+ Save** if you want to pray over it later.

## Mark your place

Click or tap the last word you read. It turns gold. Selah remembers that exact word, even if it appears more than once in the verse. You can close the app without finishing the chapter.

- Click a different word to move the marker. Click the gold word again or choose **×** next to **Resume** to remove it.
- Choose **Resume** at the bottom to return to the word. If it’s outside your current passage or in a different translation, Selah opens the right chapter and translation in **Bible reader**.
- You have one word marker across all three modes. It stays on this device. Your saved passages, verse colors, notes and bookmarks are separate.

## Read one chapter at a time

Choose **Read by book** and open a group on the left. For example, choose **Gospels** and then **Mark**. Each book remembers where you stopped. **One chapter** is the default. If you previously finished the first eight verses of Mark 1, Selah shows all 45 verses and takes you to verse 9. A word you marked in the chapter takes priority.

For a shorter reading, choose **30 seconds**, **1–2 minutes** or **5 minutes** under **Reading length**. These times are estimates. Select **A little more** or **A little less** to adjust the length, or **Set my own speed** to choose 60 to 600 words per minute. You can read at your own pace.

When upgrading from Preview 2, the former standard 1–2 minute setting changes to one chapter. If you prefer 1–2 minutes, select it again and Selah will remember your choice.

Choose **Mark as read** when you finish. This advances to the next reading and clears a word marker in the passage you finished. **Undo** restores both. After the last verse of a book, Selah moves to the next unfinished book in that group. Completing a study in Meet Jesus leaves your book positions alone.

**+ Save** adds a passage to **Saved passages**. You can read it again in a different translation or remove it from your list. Bible reader has separate bookmarks, notes and highlights for individual verses.

## Open the browser edition

Extract the [source ZIP](https://github.com/Strafola/Selah/archive/refs/heads/main.zip) and open `app/index.html` in a current desktop browser. On Windows, `Start-Selah.cmd` opens the same page. The browser must support gzip decompression. The standalone HTML build also works on its own.

## Between games

- **Alt+Tab** works by default. The app does not inspect processes, detect queues, inject overlays, suspend games or assume that it knows when a match ends.
- **Ctrl+Alt+S** is optional on Windows. Right-click Selah’s system tray icon to enable it for this session. It toggles between Selah and the previous window by restoring or minimizing Selah. If another application owns the shortcut, use Alt+Tab.
- **Reminders** are off at first. Pick 1–240 minutes and select **Turn on reminders**. Quiet mode updates the window title and in-app indicator. Enable desktop notifications separately for a silent system notification. Notifications can appear over other apps, so leave them off while gaming if you prefer. Selah never opens a window on a timer.
- **Pause**, **Resume**, **Turn off**, or **Snooze 5 min** to fit your day. Missing a reminder never marks a reading complete or queues more alerts. Marking a reading complete restarts the interval if the timer is running. The timer needs an open app or tab to notify you. Background throttling or system settings may delay or suppress alerts. If the timer elapsed while Selah was closed, the reading is ready on reopening.

On narrower windows, use **Books** to choose a book and **Options** for the guide, prayer, reminders and pace. Press the same control again to return.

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
| Switch between Bible reader and your last reading | b |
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
| Commands and help | Click Menu, Ctrl+P or ? |

Use quotes around a phrase like `"living water"`. Unquoted terms may appear in any order within one verse. Searches use the primary translation. Compare aligns verse numbers and marks gaps where the selected edition has no separate verse. On narrow screens the two translations are stacked per verse.

The Study pane shows the most specific matching passage or a labeled chapter overview. **Read more** puts that entry first, followed by other entries from the chapter. Morgan, Peake and Sutcliffe include both Testaments, with occasional gaps. Burkitt covers the New Testament. The commentaries are historical interpretations. For wording-sensitive study, check the source editions for transcription and numbering differences.

## Notes and privacy

Notes, colors and bookmarks belong to a reference across versions. The Windows and local browser editions include the same Bible texts. The reader uses browser storage for study entries, preferences and history. There is no account sync or analytics service in the app. **Listen** uses the browser's speech engine, prefers an installed English voice and depends on the voices available on your device. Some systems use a network-based voice.

Before switching browsers, moving a local HTML file or clearing browser data, open **Study**, then **Backup** and **Save study file**. In the other copy choose **Merge a study file**. It accepts earlier Selah study backups and keeps current values if both files have the same field. A backup includes all your verse notes, highlights and marks. Keep that JSON private unless you want to share those entries.

The Windows edition writes the offline reader to `%LOCALAPPDATA%\Selah\reader` and keeps its WebView2 profile in `%LOCALAPPDATA%\Selah\profile`. The browser edition has separate storage. A study backup only contains notes, bookmarks and highlights. Break progress, the word marker, saved passages and timer preferences remain local. Reading needs no login or network. Opening reference links, updating WebView2 or choosing a network speech voice can contact external services.

## About the texts

The bundled KJV uses some modern spellings. Compare your preferred print edition when exact wording matters. The [source notes](../SOURCES.txt) give the origins and terms for each edition, including details about distributing the KJV in the United Kingdom.
