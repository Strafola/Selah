#!/bin/sh
# Official Qt 6.8.3 desktop archives for the Linux host and Windows target.
set -eu
: "${QT:?Set QT to an empty Qt 6.8.3 folder}"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
fetch() {
  file="$temp/$3"
  url="https://download.qt.io/online/qtsdkrepository/$1/desktop/qt6_683/qt6_683/qt.qt6.683.$2/$3"
  curl --proto '=https' --proto-redir '=https' --fail --location --retry 4 --output "$file" "$url"
  printf '%s  %s\n' "$5" "$file" | sha256sum --check
  mkdir -p "$QT/$4"
  python3 -m py7zr x "$file" "$QT/$4"
}
fetch linux_x64 linux_gcc_64 6.8.3-0-202503201345qtbase-Linux-RHEL_8_10-GCC-Linux-RHEL_8_10-X86_64.7z gcc_64 \
  d8fe882cae71284a7ca906b70b42840376882fe96f22fce1ba5a7a70ceeec799
fetch linux_x64 linux_gcc_64 6.8.3-0-202503201345icu-linux-Rhel8.6-x86_64.7z gcc_64/lib \
  a2543496e1280c6fa348e0791def5026d5bde9e5749d9fc2244866ab0bee8aed
fetch windows_x86 win64_mingw 6.8.3-0-202503201308qtbase-Windows-Windows_10_22H2-Mingw-Windows-Windows_10_22H2-X86_64.7z mingw_64 \
  a2cd09053e907b161d84696ec5f1c316cfc089482c5b04de9141b949fa19acd1
fetch windows_x86 win64_mingw 6.8.3-0-202503201308MinGW-w64-x86_64-13.1.0-release-posix-seh-msvcrt-rt_v11-rev1-runtime.7z mingw_64/bin \
  85e196195993a052d1137f22d6d7ba2f5e595c5103b96968a073c97ca1762dc6
