# Selah

Read Scripture, listen to a chapter, or learn to pray. Selah works offline on Windows and remembers the exact word where you stopped.

> **Bible reader is inspired by [bible-tui](https://github.com/codysechelski/bible-tui) by [Cody Sechelski](https://github.com/codysechelski).** All code used or adapted from bible-tui is credited to Cody Sechelski © 2026 under the [MIT license](app/bible-tui-LICENSE.txt). [Full credits](#credits-and-licenses)

## [Download Selah.exe for Windows](https://github.com/Strafola/Selah/releases/download/v4.0.0-preview.20/Selah.exe)

**Windows x64** · **4.0.0 Preview 20** · [Release notes](https://github.com/Strafola/Selah/releases/tag/v4.0.0-preview.20) · [SHA-256 checksum](https://github.com/Strafola/Selah/releases/download/v4.0.0-preview.20/Selah.exe.sha256)

Double-click **Selah.exe** to start. All 12 translations and the reading voice are included. No account is needed. This preview is unsigned, so Windows may show a warning.

[Reading guide](docs/reading.md) · [Keyboard shortcuts](#keyboard-shortcuts) · [Use Selah in a browser](docs/reading.md#open-the-browser-edition)

![Psalm 23 in Bible reader with “shepherd” marked in gold and Resume at the bottom.](docs/bible-reader.png)

## Where to start

| Open this tab | What you can do |
| --- | --- |
| **What Jesus promises** | Start with a question. Click a Bible reference to read the passage, then choose **← What Jesus promises** to return. |
| **Bible reader** | Press **g**, type `Psalm 23` and press **Enter**. Read the **Whole Chapter** or choose **One section** for a shorter passage. |
| **Bookshelf** | Choose **In progress** and select a book to open its first unread verse. |

<details>
<summary>See the opening page, What Jesus promises</summary>

![The opening question and John 3:16, with a list of questions on the left.](docs/what-jesus-promises.png)

Choose [Learn to pray](docs/guide.md#learn-to-pray) to begin with the Lord’s Prayer in Matthew 6, or [God’s promises](docs/guide.md#where-god-promises-to-be-with-us) to find passages by topic.

</details>

<details>
<summary>See how Bookshelf tracks your reading</summary>

![Books grouped by Testament, with progress bars and chapter counts.](docs/bible-shelf.png)

Here, **3 / 16** beside Mark means you’ve finished three chapters. Select Mark to continue at chapter 4, verse 1.

</details>

## Save your place

- **Pause mid-verse.** Click a word to mark it in gold. Choose **Resume** or reopen Selah to return to that word in the same translation.
- **Finish a passage.** Choose **Mark as read** to update Bookshelf. Read chapters in any order. Use **Undo** if you marked one by mistake.
- **Keep a passage for later.** Choose **+ Save**. Open **Saved** to find your passages, bookmarks, highlights and notes.

## Keyboard shortcuts

In **Bible reader**, point at a verse without clicking, or move to it with **↑** or **↓**.

| Press | What happens |
| --- | --- |
| **c** | [Highlight the verse](docs/reading.md#highlight-a-verse). Press again to clear it. |
| **m** | Add or remove a bookmark. |
| **i** | Write a note on the verse. |
| **yy** | Tap **y** twice to copy the verse and its reference. |

![Highlight, Bookmark, Note and Copy verse in the shortcut bar.](docs/keyboard-shortcuts.png)

Press **g** to go to a passage or **/** to search for words. **PgUp** and **PgDn** take you to the previous or next reading.

Choose **Help → Show shortcuts** to see the keys as you read. [More shortcuts and examples](docs/reading.md#reading-and-comparing)

## Reading options

- Select **AKJV** at the top right to change translations, or choose **Compare** to read two side by side.
- Select a verse and choose **Listen** to start there. Use the slider to adjust the volume.
- Open **Reminders**, choose an interval and select **Turn on reminders**. Leave Selah open.

## Help

**Moving to another computer?** Your notes and progress stay on this device. Open **Bible reader → Study → Backup → Save study file**. On the new computer, choose **Merge a study file**. [What’s included in a backup](docs/reading.md#notes-and-privacy)

**Missing WebView2?** Install Microsoft’s [Evergreen Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) and reopen Selah.

## Credits and licenses

Thank you to [Cody Sechelski](https://github.com/codysechelski) for [bible-tui](https://github.com/codysechelski/bible-tui). Its book, chapter and verse layout, keyboard navigation, passage shortcuts, side-by-side reading and handling of bookmarks and highlights across translations shaped Selah’s reader. [Contribute to bible-tui](https://github.com/codysechelski/bible-tui/blob/main/CONTRIBUTING.md)

Selah’s original code and guides use the [MIT license](LICENSE). The [Bible texts and commentaries](SOURCES.txt), [Kokoro Heart voice](app/voice-licenses.txt) and [font](app/OFL.txt) have their own terms.

[Build from source](docs/build.md) · [How the books are grouped](docs/reading.md#how-the-books-are-grouped) · [Third-party notices](app/NOTICES.txt)
