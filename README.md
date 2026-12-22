# Selah

Read Scripture offline on Windows. Follow a passage from **What Jesus promises**, compare two translations side by side, or pick up at the exact word where you stopped.

**Bible reader is inspired by [bible-tui](https://github.com/codysechelski/bible-tui) by [Cody Sechelski](https://github.com/codysechelski).** His work shaped the reading layout, keyboard navigation and study tools. [MIT notice](windows/licenses/bible-tui%20MIT.txt) · [Full credits](SOURCES.txt)

## [Download Selah v2.0 for Windows x64](https://github.com/chr7stopher/Selah/releases/download/v2.0/Selah-v2.0-Windows-x64.zip)

**Portable ZIP · About 35 MB** &nbsp; [Release notes](https://github.com/chr7stopher/Selah/releases/tag/v2.0) · [SHA-256 checksum](https://github.com/chr7stopher/Selah/releases/download/v2.0/Selah-v2.0-Windows-x64.zip.sha256)

1. Download the Windows ZIP above.
2. Right-click the ZIP and choose **Extract All**.
3. Open the extracted **Selah** folder and double-click **Selah.exe**. Keep the other files beside it.

No installer, account or internet connection is needed to read. The executable is unsigned, so Windows may show a publisher warning.

**Moving from v1.0?** [Bring your notes and progress with you](docs/reading.md#move-from-v10). If you use **Listen** or **reminders**, keep [v1.0](https://github.com/chr7stopher/Selah/releases/tag/v1.0) alongside this version. Those features are absent from v2.0.

![Psalm 23 in the American King James Version and Berean Study Bible, with commentary beside the text](docs/compare.png)

## Where to start

| Open | What you can do |
| --- | --- |
| [What Jesus promises](docs/guide.md#what-jesus-promises) | Start with a question. Open the Scripture behind it, read the Lord’s Prayer or look through God’s promises by topic. |
| [Bible reader](docs/guide.md#bible-reader) | Type **John 3:16**, choose a translation and read a chapter or one section. Open **Study** for commentary and your own notes. |
| [Bookshelf](docs/guide.md#bookshelf) | Find any of the 66 books, see what you’ve read and continue with an unfinished chapter. |

All **12 translations** and **four commentaries** are included. The American King James Version (AKJV) opens by default. Choose another edition from the list above the text.

## The shortcuts you’ll use most

Point at a verse with your mouse, then press a key. You can also use the **Verse** menu.

| Key | Action |
| --- | --- |
| **K** | Mark the word under the pointer in gold. Press **Shift+K** to return. |
| **C** | Highlight the verse. Press **C** again to clear it. |
| **M** or **I** | Add a bookmark or write a note. |
| **Y** twice | Copy the verse and its reference from the translation under the pointer. |
| **G** or **/** | Go to a passage or search the Bible. |

Press **F1** for the full shortcut list. [Reading and study guide](docs/reading.md) · [Screenshots](docs/guide.md) · [Backups](docs/reading.md#keep-a-backup)

## About the project

Selah v2.0 uses C++ and Qt 6 Widgets. The reader loads books from a local SQLite database. Your study data lives in a separate file on your computer.

[PhantomStyle](https://github.com/randrew/phantomstyle) by cancel provides the interface style. Its [Qt 6 adaptation](third_party/phantom) is included. Selah’s original code is [MIT licensed](LICENSE). Bible translations, commentaries and third-party components retain their [own terms and credits](SOURCES.txt).

[Build and test](docs/build.md) · [Report a problem](https://github.com/chr7stopher/Selah/issues/new) · [Archived v1.0 source](https://github.com/chr7stopher/Selah/tree/backup/v1.0)
