# Selah

An offline Bible reader for Windows. Read a chapter, listen to Scripture, or pick up at the exact word where you stopped. All 12 Bible translations and the reading voice are included. No account is needed.

> **Bible reader is inspired by [bible-tui](https://github.com/codysechelski/bible-tui) by [Cody Sechelski](https://github.com/codysechelski).** All code used or adapted from bible-tui is credited to Cody Sechelski © 2026 under the [MIT license](app/bible-tui-LICENSE.txt). [Full credits](#credits-and-licenses)

## [Download Selah.exe for Windows](https://github.com/Strafola/Selah/releases/download/v1.0/Selah.exe)

**Version 1.0 · Windows x64** &nbsp; [Release notes](https://github.com/Strafola/Selah/releases/tag/v1.0) · [SHA-256 checksum](https://github.com/Strafola/Selah/releases/download/v1.0/Selah.exe.sha256)

Save **Selah.exe** in a folder you’ll keep, then double-click it. There’s no installer. The executable is unsigned, so Windows may show a warning. If Selah asks for WebView2, install Microsoft’s [Evergreen Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) and open Selah again.

**Coming from a preview?** [Back up your study file and close the old copy first.](docs/reading.md#update-selah)

[First reading](#your-first-reading) · [Keyboard shortcuts](#keyboard-shortcuts) · [Reading guide](docs/reading.md) · [Browser edition](docs/reading.md#open-the-browser-edition)

![Psalm 23 in Bible reader. The word “shepherd” is marked in gold and Resume appears below the chapter.](docs/bible-reader.png)

## Your first reading

Selah opens to **What Jesus promises**. Pick a question, then select a Bible reference to read the passage. Choose **← What Jesus promises** to return. You can also open [Learn to pray](docs/guide.md#learn-to-pray) to start with the Lord’s Prayer.

To read on your own, choose **Bible reader**.

1. Click the reference at the top, type `Psalm 23` and press **Enter**. The reader starts with a **Whole Chapter**. Choose **One section** for a shorter reading.
2. **Click a word** when you stop. It turns gold. Choose **Resume** or reopen Selah to return to that word.
3. When you finish, choose **Mark as read**. Open **Bookshelf** and select a book to continue at its first unread verse.

<details>
<summary>See What Jesus promises and Bookshelf</summary>

![The opening question and John 3:16, with questions listed on the left.](docs/what-jesus-promises.png)

![Bookshelf showing completed chapters for each book, grouped by Testament.](docs/bible-shelf.png)

On Bookshelf, **3 / 16** beside Mark means three chapters are finished. Use **In progress** to find books you’ve started.

</details>

## Keyboard shortcuts

Point at a verse without clicking, or move to it with **↑** or **↓**.

| Press | What happens |
| --- | --- |
| **c** | [Highlight the verse](docs/reading.md#highlight-a-verse). Press again to remove the highlight. |
| **m** | Add or remove a bookmark. |
| **i** | Write or edit a note. Selah saves as you type. |
| **yy** | Tap **y** twice to copy the verse and its reference. |

![The four shortcut buttons in Bible reader](docs/keyboard-shortcuts.png)

Press **g** to go to a passage or **/** to search for words. **Page Up** and **Page Down** move between readings.

In **Help**, turn on **Show shortcuts in Bible reader** to see these buttons. Turn off **Single-key shortcuts** if you prefer using the buttons. [All shortcuts and examples](docs/reading.md#reading-and-comparing)

## While you read

- **Change translations.** Select **AKJV** at the top right. Choose **Compare** to read two versions side by side.
- **Listen.** Select a verse number and choose **Listen**. The slider controls the voice volume.
- **Save a passage.** Choose **+ Save**. Open **Saved** to find your passages, notes, bookmarks and highlights.
- **Set a reminder.** Open **Reminders**, choose an interval and select **Turn on reminders**. Leave Selah open. You can turn off the chime or opt in to desktop alerts.
- **Keep a backup.** Open **Bible reader → Menu → Study backup → Save study file**. Your work stays on this device unless you move it. [How to restore a backup](docs/reading.md#notes-and-privacy)

## Credits and licenses

Thank you to [Cody Sechelski](https://github.com/codysechelski) for [bible-tui](https://github.com/codysechelski/bible-tui). Its book, chapter and verse layout, keyboard navigation, passage shortcuts, side-by-side reading and handling of bookmarks and highlights across translations shaped Selah’s reader. [Contribute to bible-tui](https://github.com/codysechelski/bible-tui/blob/main/CONTRIBUTING.md)

Selah’s original code and guides use the [MIT license](LICENSE). The [Bible texts and commentaries](SOURCES.txt), [Kokoro Heart voice](app/voice-licenses.txt) and [font](app/OFL.txt) have their own terms.

[Build from source](docs/build.md) · [How the books are grouped](docs/reading.md#how-the-books-are-grouped) · [Third-party notices](app/NOTICES.txt)
