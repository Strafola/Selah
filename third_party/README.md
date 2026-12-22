# Bundled source

[CMake](../CMakeLists.txt) builds two static libraries, `phantom` and `sqlite3`. The Windows package ships Qt 6.8.3 as separate DLLs.

## PhantomStyle and hsluv-c

Selah applies PhantomStyle by cancel at [startup](../src/main.cpp). The Qt 6 port in [phantomstyle.cpp](phantom/phantomstyle.cpp) uses `QStringView` and `reservedShortcutWidth` for menus, `QPalette::window()` for window colors and `QStyle::State_Horizontal` for progress bars. Preserve these changes when updating the [LGPL 2.1](phantom/LICENSE.LGPL-2.1) source.

[phantomcolor.cpp](phantom/phantomcolor.cpp) embeds [MIT-licensed hsluv-c](phantom/LICENSE-hsluv-c.md) in a private namespace and omits the unused HPLuv functions. Phantom handles sRGB conversion when moving between [`Rgb` and `QColor`](phantom/phantomcolor.h). Restoring the upstream conversion would apply it twice.

## SQLite 3.50.4

Update the public domain [amalgamation](sqlite/sqlite3.c) and [header](sqlite/sqlite3.h) together. The build disables extension loading and SQLite mutexes. Keep [Bible lookups](../src/bible.cpp) and [study writes](../src/study.cpp) on a single thread unless you change that configuration.

## Windows notices

[The packaging script](../windows/package.sh) copies both PhantomStyle and hsluv-c licenses, [SOURCES.txt](../SOURCES.txt) and the [Windows notices](../windows/licenses/) into `Selah/licenses/` in the ZIP. Check the [dependency list](../windows/licenses/READ%20ME.txt) when changing versions.
