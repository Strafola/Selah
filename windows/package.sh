#!/bin/sh
# Build and stage the portable Windows x64 reader from the project root.
set -eu
: "${QT:=/opt/qt/6.8.3}"
: "${JOBS:=4}"
cmake -S . -B build-windows -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DQT_HOST_PATH="$QT/gcc_64" -DCMAKE_PREFIX_PATH="$QT/mingw_64" \
  -DCMAKE_TOOLCHAIN_FILE="$PWD/windows/toolchain.cmake" "$@"
cmake --build build-windows --target Selah --parallel "$JOBS"
out=dist/Selah
rm -rf "$out"
mkdir -p "$out/platforms" "$out/licenses"
cp build-windows/Selah.exe build-windows/selah.db "$out/"
for f in Qt6Core Qt6Gui Qt6Widgets libgcc_s_seh-1 libstdc++-6 libwinpthread-1; do
  cp "$QT/mingw_64/bin/$f.dll" "$out/"
done
cp "$QT/mingw_64/plugins/platforms/qwindows.dll" "$out/platforms/"
cp third_party/phantom/LICENSE.LGPL-2.1 "$out/licenses/PhantomStyle LGPL-2.1.txt"
cp third_party/phantom/LICENSE-hsluv-c.md "$out/licenses/hsluv-c MIT.txt"
cp SOURCES.txt windows/licenses/* "$out/licenses/"
cd dist
zip -q -9 -r -FS Selah-v2.0-Windows-x64.zip Selah
sha256sum Selah-v2.0-Windows-x64.zip >Selah-v2.0-Windows-x64.zip.sha256
sha256sum -c Selah-v2.0-Windows-x64.zip.sha256
