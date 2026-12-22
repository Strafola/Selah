# Selah

> **Bible reader is inspired by [bible-tui](https://github.com/codysechelski/bible-tui) by [Cody Sechelski](https://github.com/codysechelski).**
>
> Thank you, Cody, for the book, chapter and verse layout, keyboard navigation, reference shortcuts and side-by-side comparison that shaped Selah’s reader. Your design also guided how bookmarks and highlights follow a verse across translations. All bible-tui code used or adapted in Selah is credited to Cody under the MIT license.
>
> **bible-tui © 2026 Cody Sechelski** · [Full MIT license](app/bible-tui-LICENSE.txt) · [Original project](https://github.com/codysechelski/bible-tui) · [Contributing to bible-tui](https://github.com/codysechelski/bible-tui/blob/main/CONTRIBUTING.md)

An offline Bible reader for Windows. Get to know Jesus through Scripture, learn to pray, and pick up where you left off.

## [↓ Download Selah.exe for Windows](https://github.com/Strafola/Selah/releases/download/v4.0.0-preview.11/Selah.exe)

**Windows x64** · **4.0.0 Preview 11** · [Release notes](https://github.com/Strafola/Selah/releases/tag/v4.0.0-preview.11) · [SHA-256 checksum](https://github.com/Strafola/Selah/releases/download/v4.0.0-preview.11/Selah.exe.sha256)

Download **Selah.exe** and double-click it to start. The Bible texts are included. You can read offline without an account.

This preview is unsigned, so Windows may show a warning. Selah needs the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). If it’s missing, install the Evergreen Runtime and reopen Selah.

[Use Selah in a browser](docs/reading.md#open-the-browser-edition) · [Reading guide](docs/reading.md) · [Build from source](docs/build.md)

## Start with What Jesus promises

Selah opens on **What Jesus promises**. Choose a question or read from the beginning. Select a Bible reference to read the passage, then choose **← What Jesus promises** to return to your place. Point to a **(?)** to read a note.

![What Jesus promises with a list of questions and links to John 3:16 and John 17:3](docs/what-jesus-promises.png)

## Studies and Bible reading

**Importance of Jesus Christ** follows [four short readings in Luke](docs/guide.md) from Jesus’ birth to His resurrection. Each passage comes first, followed by a brief note with a link to the scholar’s work. Both the Bible text and the notes are available offline.

![Birth, Forgiveness, The cross and Resurrection above the first reading in Luke 2](docs/meet-jesus.png)

**Bible reader** opens a whole chapter by default. Choose **One section** for a shorter passage. Press **Alt+S** to search Scripture or **Alt+G** to go to a reference. Turn on **Help → Keyboard mode** to see the [shortcut buttons](docs/reading.md#reading-and-comparing) below the text.

![Bible reader showing Mark 1 verses 9–13 with One section selected and 8 of 45 verses read](docs/bible-reader.png)

**[Bookshelf](docs/reading.md#bookshelf)** is the tab to the right of **Bible reader**. Look up a book by name or choose **In progress** to find one you’ve started. Select a book to open its first unread verse. Press **b** to switch between the reader and the page you came from.

## Listen or set a reminder

In **Bible reader**, select a verse and choose **Listen** or press **p**. The slider beside **Listen** changes the reading volume and remembers your setting. The Windows app loads the voice when Selah opens and prepares the selected verse in the background.

Selah includes Heart, a female voice from [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). It reads on your computer with no account, voice download or internet connection. The browser edition uses a local English voice if one is installed.

Open **Reminders** to choose a reading interval. Select **Preview** to hear the gentle two-note chime. You can turn sound and desktop alerts on or off separately.

## Keep your place

- **Click a word** to mark it in gold. Choose **Resume** to jump back to that exact word.
- **Mark as read** records the verses you finished in a study or in Bible reader. Read chapters in any order. **Undo** keeps your earlier progress.
- **Saved** brings passages, bookmarks, highlights and notes together. Use **+ Save** to keep a passage.

## Draw closer to God

Jesus says He will never turn away anyone who comes to Him ([John 6:37](https://www.biblegateway.com/passage/?search=John+6%3A35-40&version=KJV)). In **Importance of Jesus Christ**, open **[God’s promises](docs/guide.md#where-god-promises-to-be-with-us)** to read His words in context, including Revelation 3:20 and Jeremiah 29:12–14. **Learn to pray** begins with the Lord’s Prayer in Matthew 6.

In the [1611 preface](https://sites.pitt.edu/~hunter3/KJVbible/Preface.html), [Miles Smith](https://academic.oup.com/book/44145/chapter-abstract/372323260) explained that the King James translators wanted Scripture to keep its own voice and be understood by ordinary people.

Choose from 12 offline translations, including the American Standard Version (ASV) and English Revised Version (ERV). The American King James Version (AKJV) is the default. Selah remembers your choice when you upgrade.

If a verse is hard to follow, hold its number to see it in modern English. In **Bible reader**, you can also hold **e** for the selected verse, or use **Compare** to read two translations side by side. The study notes and prayers are separate from Scripture.

## Your notes and privacy

Your progress and notes stay on your device. To save a copy of your reading progress, passages, notes, bookmarks and highlights, open **Bible reader → Study → Backup**. [See what a backup includes](docs/reading.md#notes-and-privacy).

## Open source

[MIT license](LICENSE) · [Bible and commentary sources](SOURCES.txt) · [How the books are grouped](docs/reading.md#how-the-books-are-grouped) · [Third-party notices](app/NOTICES.txt) · [Voice licenses](app/voice-licenses.txt) · [Font license](app/OFL.txt)

Selah’s original code and guides are open source. The included translations, commentaries, cross-references and other components have their own terms. Review [the source notes](SOURCES.txt) before redistributing them.
