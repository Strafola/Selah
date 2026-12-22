#include "phantomstyle.h"
#include "theme.h"
#include "welcome.h"
#include "window.h"
#include <QApplication>
#include <QDir>
#include <QLockFile>
#include <QMessageBox>
#include <QStandardPaths>
#ifdef Q_OS_WIN
#include <windows.h>
#endif

int main(int argc, char **argv) {
  QApplication::setApplicationName("Selah Desktop");
  QApplication::setApplicationDisplayName({});
  QApplication::setApplicationVersion(SELAH_VERSION);
  QApplication::setStyle(new PhantomStyle);
  QApplication app(argc, argv);
#ifdef Q_OS_WIN
  // One window at a time. Opening Selah again brings the first one forward.
  CreateMutexW(nullptr, TRUE, L"Local\\SelahDesktop");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    EnumWindows([](HWND h, LPARAM) -> BOOL {
      wchar_t name[256];
      if (!GetWindowTextW(h, name, 256) || !QString::fromWCharArray(name).endsWith(QStringLiteral(" · Selah"))) return TRUE;
      if (IsIconic(h)) ShowWindow(h, SW_RESTORE);
      SetForegroundWindow(h);
      return FALSE;
    }, 0);
    return 0;
  }
#endif
  QIcon icon;
  for (int s : {16, 20, 24, 32, 48, 64, 256}) icon.addPixmap(Theme::mark(s, 1));
  app.setWindowIcon(icon);

  const QString folder = qEnvironmentVariable("SELAH_DATA", QStandardPaths::writableLocation(QStandardPaths::AppLocalDataLocation));
  QString file = QCoreApplication::applicationDirPath() + "/selah.db", error;
  if (!QFile::exists(file)) file = qEnvironmentVariable("SELAH_DB", file);
  Bible bible;
  if (!QFile::exists(file)) {
    QMessageBox::critical(nullptr, "Selah", "Selah can’t find its Bible file, selah.db. Keep it in the same folder as Selah.");
    return 1;
  }
  if (!bible.open(file, &error)) {
    QMessageBox::critical(nullptr, "Selah", "Selah can’t read its Bible file.\n\n" + error);
    return 1;
  }
  // A retry or backup import rewrites the complete in-memory profile. Prevent
  // a second process from replacing newer edits with its older copy.
  QLockFile lock(folder + "/study.db.lock");
  lock.setStaleLockTime(0);
  if (folder.isEmpty() || !QDir().mkpath(folder) || !lock.tryLock()) {
    QMessageBox::critical(nullptr, "Selah", lock.error() == QLockFile::LockFailedError
      ? "This study is already open. Close the other copy of Selah and try again."
      : "Selah can’t write to your study folder. Check that you can save files there.");
    return 1;
  }
  Study study(bible);
  if (!study.open(folder + "/study.db", &error)) {
    QMessageBox::critical(nullptr, "Selah", "Selah can’t open your saved notes.\n\n" + error);
    return 1;
  }
  Window w(bible, study);
  w.show();
  if (!study.notice.isEmpty()) QMessageBox::warning(&w, "Selah", study.notice);
  if (Welcome::wanted(study)) QMetaObject::invokeMethod(&w, &Window::welcome, Qt::QueuedConnection);
  return app.exec();
}
