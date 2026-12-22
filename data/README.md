# Offline Bible database

Selah ships one read-only SQLite database, `selah.db`. It contains no personal notes, bookmarks, highlights or reading progress. The reader saves those in a separate [study database](../docs/reading.md).

## Verify the two parts

At configuration time, [CMake](../CMakeLists.txt) joins `selah.db.001` and `selah.db.002` in that order. It checks the combined SHA-256 digest against `selah.db.sha256` before placing `selah.db` in the build directory.

To check the parts without building, run this from the repository root on Linux.

```sh
cat data/selah.db.001 data/selah.db.002 | sha256sum | cut -d ' ' -f 1 | diff -u data/selah.db.sha256 -
```

No output means the hashes match. If they differ, restore both parts and the checksum from the same release.

## Inside SQLite

| Tables | Contents |
| --- | --- |
| `edition`, `book` | 12 translations with 66 books each. Chapters are separated by form feeds and verses by newlines. |
| `author`, `comment` | Four commentators. Each book contains JSON grouped by chapter, with the first verse, last verse and text of each entry. |
| `meta` | Book names, aliases, verse counts and limits, groups, section boundaries, promises, the paper and source notices. |

The [packer](../tools/pack-data.mjs) stores each book separately. Its ID is the zero-based edition or author number times 100 plus the book number (1–66). Each body starts with a four-byte big-endian uncompressed length followed by zlib-compressed UTF-8 text.

## Windows release

The [Windows ZIP](../docs/build.md#package-windows-x64) includes the assembled `selah.db` beside `Selah.exe`. The separate `.zip.sha256` file verifies the entire ZIP.

[Text sources and licenses](../SOURCES.txt)
