cmake_minimum_required(VERSION 3.21)
project(Selah VERSION 2.0.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()
find_package(Qt6 6.5 REQUIRED COMPONENTS Core Gui Widgets OPTIONAL_COMPONENTS Test)

# Keep individual source files small. The portable folder always gets one
# integrity-checked database beside the executable, with no first-run setup.
set(data_dir "${CMAKE_CURRENT_SOURCE_DIR}/data")
set(bible_file "${CMAKE_CURRENT_BINARY_DIR}/selah.db")
foreach(part IN ITEMS selah.db.001 selah.db.002 selah.db.sha256)
  if(NOT EXISTS "${data_dir}/${part}")
    message(FATAL_ERROR "Missing data/${part}. Restore the data folder from this release.")
  endif()
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${data_dir}/${part}")
endforeach()
execute_process(COMMAND "${CMAKE_COMMAND}" -E cat "${data_dir}/selah.db.001" "${data_dir}/selah.db.002"
  OUTPUT_FILE "${bible_file}.tmp" COMMAND_ERROR_IS_FATAL ANY)
file(STRINGS "${data_dir}/selah.db.sha256" expected LIMIT_COUNT 1)
file(SHA256 "${bible_file}.tmp" actual)
if(NOT actual STREQUAL expected)
  file(REMOVE "${bible_file}.tmp")
  message(FATAL_ERROR "Bible database checksum failed. Restore both parts and the checksum from the same release. See data/README.md.")
endif()
file(RENAME "${bible_file}.tmp" "${bible_file}")

# Only the parts of SQLite that Selah uses.
add_library(sqlite3 STATIC third_party/sqlite/sqlite3.c)
target_include_directories(sqlite3 PUBLIC third_party/sqlite)
target_compile_definitions(sqlite3 PRIVATE SQLITE_DQS=0 SQLITE_THREADSAFE=0 SQLITE_OMIT_LOAD_EXTENSION
  SQLITE_OMIT_DEPRECATED SQLITE_OMIT_SHARED_CACHE SQLITE_OMIT_PROGRESS_CALLBACK SQLITE_DEFAULT_MEMSTATUS=0 SQLITE_LIKE_DOESNT_MATCH_BLOBS)

add_library(phantom STATIC third_party/phantom/phantomstyle.cpp third_party/phantom/phantomcolor.cpp)
target_include_directories(phantom PUBLIC third_party/phantom)
target_link_libraries(phantom PUBLIC Qt6::Widgets)
target_compile_options(phantom PRIVATE -w)

add_library(core STATIC src/bible.cpp src/study.cpp)
target_include_directories(core PUBLIC src)
target_link_libraries(core PUBLIC Qt6::Core sqlite3)

add_library(ui STATIC src/theme.cpp src/verseview.cpp src/lists.cpp src/reader.cpp
  src/paper.cpp src/shelf.cpp src/dialogs.cpp src/titlebar.cpp src/welcome.cpp src/window.cpp)
target_link_libraries(ui PUBLIC core phantom Qt6::Widgets)
target_compile_definitions(ui PUBLIC SELAH_VERSION="${PROJECT_VERSION}")
target_compile_options(ui PRIVATE -Wall -Wextra)
if(WIN32)
  target_link_libraries(ui PRIVATE Qt6::GuiPrivate dwmapi)
  target_compile_definitions(ui PRIVATE _WIN32_WINNT=0x0A00 NTDDI_VERSION=0x0A000006)
endif()

add_executable(Selah WIN32 src/main.cpp)
target_link_libraries(Selah PRIVATE ui)
if(WIN32)
  target_sources(Selah PRIVATE windows/selah.rc)
  # The official Qt entry point uses stack protection. Some MinGW
  # cross-compilers supply that runtime as a separate archive.
  if(MINGW)
    execute_process(COMMAND ${CMAKE_CXX_COMPILER} -print-file-name=libssp.a
      OUTPUT_VARIABLE stack_runtime OUTPUT_STRIP_TRAILING_WHITESPACE)
    if(EXISTS "${stack_runtime}")
      string(PREPEND CMAKE_CXX_STANDARD_LIBRARIES "-l:libssp.a ")
    endif()
  endif()
endif()
if(CMAKE_BUILD_TYPE STREQUAL Release)
  foreach(t Selah ui core phantom sqlite3)
    target_compile_options(${t} PRIVATE -Os -ffunction-sections -fdata-sections)
  endforeach()
  target_link_options(Selah PRIVATE -Wl,--gc-sections -s)
endif()

add_executable(selah-tests EXCLUDE_FROM_ALL tests/tests.cpp)
target_link_libraries(selah-tests PRIVATE core)
if(NOT CMAKE_CROSSCOMPILING)
  enable_testing()
  add_test(NAME core COMMAND selah-tests "${bible_file}" "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures.json")
endif()

# Opens the real window, uses it like a reader would and saves pictures.
if(TARGET Qt6::Test AND NOT CMAKE_CROSSCOMPILING)
  add_executable(selah-ui-tests EXCLUDE_FROM_ALL tests/ui.cpp)
  target_link_libraries(selah-ui-tests PRIVATE ui Qt6::Test)
  file(MAKE_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}/pictures")
  add_test(NAME reader COMMAND selah-ui-tests "${bible_file}" "${CMAKE_CURRENT_BINARY_DIR}/pictures")
  set_tests_properties(reader PROPERTIES ENVIRONMENT "QT_QPA_PLATFORM=offscreen;SELAH_TITLE_BAR=1" TIMEOUT 180)
endif()
