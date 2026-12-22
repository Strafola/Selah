# Build Selah v2.0

Selah uses C++17, Qt 6 Widgets, PhantomStyle and the SQLite amalgamation. The application runs offline. Dependency downloads are a build-time step. The Windows ZIP contains the executable, the database, replaceable Qt DLLs, the Windows platform plugin and license texts.

## Linux build host

These commands follow the [Windows build workflow](../.github/workflows/windows.yml). Run them from the repository root on Ubuntu 24.04 x64 with Python 3 and Git.

```sh
sudo apt-get update
sudo apt-get install -y build-essential cmake ninja-build python3-venv curl zip \
  g++-mingw-w64-x86-64-posix libgl-dev libegl-dev libxkbcommon-dev \
  libvulkan-dev libfontconfig1-dev fonts-dejavu-core
python3 -m venv build-tools
. build-tools/bin/activate
pip install py7zr==1.1.4
export QT="$PWD/build-qt/6.8.3"
sh windows/get-qt.sh
export LD_LIBRARY_PATH="$QT/gcc_64/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
```

The download script checks the SHA-256 digest of each official Qt 6.8.3 archive. If you already have the matching host and target kits, set `QT` to their parent folder and skip the download.

## Run the checks

```sh
cmake -S . -B build-linux -G Ninja -DCMAKE_PREFIX_PATH="$QT/gcc_64"
cmake --build build-linux --parallel 3 --target Selah selah-tests selah-ui-tests
ctest --test-dir build-linux --output-on-failure
```

CMake assembles the two ordered database parts and verifies the result against `data/selah.db.sha256`. The build folder contains the complete `selah.db`. If configuration stops at this step, [verify the database parts](../data/README.md#verify-the-two-parts) before rebuilding. You can build and run the tests without a v1 checkout.

The core suite tests references, search, section boundaries, commentary selection, progress and recovery after interrupted writes. The interface suite runs Qt offscreen with temporary profiles. It saves screenshots in `build-linux/pictures/`. For a local desktop check, run `build-linux/Selah`. Set `SELAH_DATA` to an empty test directory to use a separate study profile.

## Package Windows x64

```sh
sh windows/package.sh
(cd dist && sha256sum --check Selah-v2.0-Windows-x64.zip.sha256)
```

The two release assets are in `dist/`. To check the package on Windows, put both assets in the checkout’s `dist` folder and run `./windows/smoke.ps1` in PowerShell 7. Close any other copy first. The check extracts the ZIP to a temporary folder, verifies the executable version, starts the reader with a temporary profile and checks for a responsive window.

## Bible data and test cases

- [SOURCES.txt](../SOURCES.txt) describes the editions, commentary archives, reading divisions and attribution. Bible texts are compressed by book. The study database is separate.
- [tools/pack-data.mjs](../tools/pack-data.mjs) and [tests/fixtures.mjs](../tests/fixtures.mjs) are historical comparison tools. To audit the migration, use Node 24 and a separate checkout of the [v1.0 tag](https://github.com/chr7stopher/Selah/tree/v1.0). The packer replaces its output file. Always point it at a disposable path.
- [tests/fixtures.json](../tests/fixtures.json) includes extra reference, search and progress cases beyond the historical generator. Keep that coverage when updating the tests.

```sh
node tools/pack-data.mjs ../selah-v1 build-linux/comparison.db
node tests/fixtures.mjs ../selah-v1 build-linux/v1-fixtures.json
build-linux/selah-tests build-linux/selah.db build-linux/v1-fixtures.json
```

## Release notes

The [v2.0 release description](releases/v2.0.md) is kept with the source. When that file changes on the main branch, GitHub updates the release text and keeps the existing download and checksum.

## Source layout

| Folder | Contents |
| --- | --- |
| [src](../src) | Reader, paper, bookshelf, search, settings and study storage |
| [data](../data) | Offline text and commentary database parts and checksum |
| [tests](../tests) | Core and Qt interface tests |
| [third_party](../third_party/README.md) | PhantomStyle changes for Qt 6, SQLite build settings and license locations |
| [tools](../tools) | Compare the v1 text and commentary modules with the database format used in v2 |
| [windows](../windows) | Windows resources, build scripts and bundled licenses |

[Back to Selah](../README.md)
