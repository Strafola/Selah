#include "dialogs.h"
#include "paper.h"
#include "phantomstyle.h"
#include "reader.h"
#include "shelf.h"
#include "theme.h"
#include "window.h"
#include "welcome.h"
#include "sqlite3.h"
#include <QtTest>
#include <QtWidgets>

static int failures = 0;
#define CHECK(x) do { if (!(x)) { failures++; qWarning("FAILED line %d: %s", __LINE__, #x); } } while (0)
static void wait(int ms = 60) { QElapsedTimer t; t.start(); while (t.elapsed() < ms) { QApplication::processEvents(QEventLoop::AllEvents, 10); } }
static void key(QWidget *w, int k, Qt::KeyboardModifiers m = {}, const QString &text = {}) {
  QKeyEvent over(QEvent::ShortcutOverride, k, m, text);
  over.ignore();
  QApplication::sendEvent(w, &over);
  // Shortcuts are delivered by the platform, so look the action up the same way.
  if (!over.isAccepted())
    for (auto *a : w->window()->findChildren<QAction *>())
      if (a->isEnabled() && a->shortcuts().contains(QKeySequence(int(m) | k))) { a->trigger(); wait(); return; }
  QKeyEvent press(QEvent::KeyPress, k, m, text), release(QEvent::KeyRelease, k, m, text);
  QApplication::sendEvent(w, &press);
  QApplication::sendEvent(w, &release);
  wait(20);
}
static void mouse(QWidget *w, QPoint p) {
  for (auto type : {QEvent::MouseMove, QEvent::MouseButtonPress, QEvent::MouseButtonRelease}) {
    QMouseEvent e(type, p, w->mapToGlobal(p), type == QEvent::MouseMove ? Qt::NoButton : Qt::LeftButton, type == QEvent::MouseButtonPress ? Qt::LeftButton : Qt::NoButton, {});
    QApplication::sendEvent(w, &e);
  }
  wait();
}

// A key held down: one press, many repeats to whatever has focus by then, one release.
static void hold(int k, const QString &text, Qt::KeyboardModifiers m = {}) {
  const auto to = [] { return QApplication::focusWidget() ? QApplication::focusWidget() : QApplication::activeWindow(); };
  QTest::simulateEvent(to(), true, k, m, text, false);
  for (int i = 0; i < 25; i++) QTest::simulateEvent(to(), true, k, m, text, true);
  QTest::simulateEvent(to(), false, k, m, text, false);
  wait(30);
}
int main(int argc, char **argv) {
  QApplication::setStyle(new PhantomStyle);
  QApplication app(argc, argv);
  const QString db = app.arguments()[1], out = app.arguments()[2];
  QTemporaryDir dir;
  QString error;
  Bible bible;
  CHECK(bible.open(db, &error));
  Study study(bible);
  CHECK(study.open(dir.filePath("study.db"), &error));
  Window w(bible, study);
  const auto shot = [&](const QString &name, QWidget *x = nullptr) { wait(120); (x ? x : &w)->grab().save(out + "/" + name + ".png"); };
  w.show();
  wait(200);
  CHECK(w.windowTitle() == "What Jesus promises · Selah");
  shot("promises-dark");

  // Follow a reference from the paper and come back
  emit w.paper->citation({40, 6, 9, 13});
  wait();
  CHECK(w.windowTitle() == "Matthew 6:9–13 · AKJV · Selah");
  shot("citation");

  auto *view = w.reader->view;
  w.reader->open({43, 3, 16});
  w.setPage(1);
  wait();
  CHECK(w.reader->where() == (Ref{43, 3, 16}));
  key(view, Qt::Key_C);
  CHECK(study.mark({43, 3, 16}).highlight == "Yellow");
  key(view, Qt::Key_Down);
  key(view, Qt::Key_3);
  CHECK(study.mark({43, 3, 17}).highlight == "Blue");
  key(view, Qt::Key_C);
  CHECK(study.mark({43, 3, 17}).highlight.isEmpty());
  key(view, Qt::Key_C);
  CHECK(study.mark({43, 3, 17}).highlight == "Blue");   // the pen remembers
  key(view, Qt::Key_M);
  CHECK(study.mark({43, 3, 17}).bookmark);
  key(view, Qt::Key_I);
  auto *note = w.findChild<QPlainTextEdit *>();
  CHECK(note->hasFocus());
  note->insertPlainText("He came to save, not to judge.");
  CHECK(study.mark({43, 3, 17}).note == "He came to save, not to judge.");
  // Letters typed in a note must stay letters
  key(note, Qt::Key_C, {}, "c");
  CHECK(study.mark({43, 3, 17}).note.endsWith("c"));
  CHECK(study.mark({43, 3, 17}).highlight == "Blue");
  note->textCursor().deletePreviousChar();
  view->setFocus();
  key(view, Qt::Key_Y); key(view, Qt::Key_Y);
  CHECK(QApplication::clipboard()->text().startsWith("John 3:17 (AKJV)\nFor God sent not his Son"));

  // Your place: point at a word and press K. A plain click only selects the verse.
  // sendEvent updates the target synchronously. A fixed wait for every pixel
  // in the hit tests below takes minutes and adds no coverage.
  const auto point = [&](QPoint p) {
    QMouseEvent e(QEvent::MouseMove, p, view->viewport()->mapToGlobal(p), Qt::NoButton, Qt::NoButton, {});
    QApplication::sendEvent(view->viewport(), &e);
  };
  w.activateWindow();
  view->setFocus();
  view->setCurrent(16);
  const QPoint spot(view->viewport()->width() / 2, view->viewport()->height() / 2);
  mouse(view->viewport(), spot);
  CHECK(!study.gold().ok());
  const int scrolled = view->verticalScrollBar()->value();
  point(spot);
  key(view, Qt::Key_K);
  CHECK(study.gold().ok());
  CHECK(view->verticalScrollBar()->value() == scrolled);      // nothing moves when you mark
  CHECK(bible.verse(bible.editionIndex(study.gold().edition), study.gold().ref).mid(study.gold().at, study.gold().word.size()) == study.gold().word);
  const GoldWord gold = study.gold();
  mouse(view->viewport(), spot);
  CHECK(study.gold().at == gold.at && study.gold().ref == gold.ref);   // clicking the gold word leaves it alone
  shot("reader-dark");
  key(view, Qt::Key_K);
  CHECK(!study.gold().ok());
  study.setGold(gold);
  w.reader->open({1, 1, 1});
  key(view, Qt::Key_K, Qt::ShiftModifier);
  CHECK(w.reader->where() == gold.ref);
  { // With the keyboard alone, it marks the start of the verse you're on
    QEvent leave(QEvent::Leave);
    QApplication::sendEvent(view->viewport(), &leave);
    w.reader->open({19, 23, 2});
    key(view, Qt::Key_K);
    CHECK(study.gold().word == "He" && study.gold().at == 0 && study.gold().ref == (Ref{19, 23, 2}));
  }

  // Scroll with the mouse still: shortcuts follow the verse now under it
  w.reader->open({19, 119, 1});
  for (int step = 0; step < 6; step++) {
    point(spot);
    view->verticalScrollBar()->setValue(view->verticalScrollBar()->value() + 137 + step * 61);
    wait(20);
    const int now = view->target();
    QMouseEvent again(QEvent::MouseMove, spot, view->viewport()->mapToGlobal(spot), Qt::NoButton, Qt::NoButton, {});
    QApplication::sendEvent(view->viewport(), &again);
    CHECK(view->target() == now);
    key(view, Qt::Key_C);
    CHECK(!study.mark({19, 119, now}).highlight.isEmpty());
    key(view, Qt::Key_C);
    CHECK(study.mark({19, 119, now}).isEmpty());
  }
  { QWheelEvent wheel(QPointF(spot), QPointF(view->viewport()->mapToGlobal(spot)), {}, {0, -480}, Qt::NoButton, {}, Qt::NoScrollPhase, false);
    QApplication::sendEvent(view->viewport(), &wheel);
    wait();
    const int now = view->target();
    point(spot);
    CHECK(view->target() == now); }

  // Going to a verse beats a mouse that happens to rest on the page
  point(spot);
  w.reader->open({43, 3, 16});
  CHECK(view->target() == 16);
  point(spot + QPoint(3, 0));
  key(view, Qt::Key_Down);
  CHECK(view->target() == view->current());

  // The note box is within reach at every width
  for (int width : {1180, 900, 860, 800, 700, 560, 460}) {
    w.resize(width, 700);
    wait(60);
    view->setFocus();
    w.reader->editNote();
    wait(40);
    const QRect box(note->mapTo(&w, QPoint(0, 0)), note->size());
    CHECK(note->isVisible() && note->hasFocus() && w.rect().contains(box) && box.width() > 150 && box.height() > 40);
    CHECK(view->isVisible() && view->height() > 100);
    const int top = view->verticalScrollBar()->value();
    view->setCurrent(view->current(), true);
    CHECK(view->verticalScrollBar()->value() == top);   // already visible above the note
    { // The pane keeps its colors and fonts when it moves under the text
      for (auto *l : w.reader->findChildren<QLabel *>()) if (l->isVisible()) CHECK(l->palette().color(QPalette::WindowText).lightness() > 110);
      auto *words = w.reader->findChild<QTextBrowser *>();
      CHECK(!words->isVisible() || (!words->font().bold() && words->font().pointSize() == Theme::reading(w.reader->points() - 2).pointSize()));
    }
    for (auto *b : w.reader->findChildren<QAbstractButton *>()) if (b->isVisible() && b->width() < b->sizeHint().width()) { CHECK(!"a button is clipped"); qWarning("  %s, %d wide", qPrintable(b->text()), width); }
    if (width == 560 || width == 900) shot(QString("note-%1").arg(width));
    w.reader->toggleStudy(false);
    wait(20);
    CHECK(!note->isVisible());
  }
  w.resize(1180, 780);
  wait(80);
  w.reader->toggleStudy(true);
  CHECK(note->isVisible());

  // Two translations never run into each other, at any size
  for (int points : {9, 13, 20, 28}) for (int width : {1180, 760, 460}) {
    w.resize(width, 700);
    w.reader->setPoints(points);
    w.applyTheme();
    w.reader->open({45, 3, 21});
    w.reader->setCompare(bible.editionIndex("BSB"));
    wait(40);
    CHECK(view->overlaps().isEmpty());
    if (!view->overlaps().isEmpty()) qWarning("  at %d points, %d wide: %s", points, width, qPrintable(view->overlaps()));
    if ((points == 28 || points == 13) && width == 760) shot(QString("compare-%1").arg(points));
    if (width >= 760) for (auto *b : w.reader->findChildren<QAbstractButton *>()) if (b->isVisible() && b->width() < b->sizeHint().width()) { CHECK(!"a button is clipped"); qWarning("  %s at %d points, %d wide", qPrintable(b->text()), points, width); }
    w.reader->setCompare(-1);
  }
  w.resize(1180, 780);
  w.reader->setPoints(13);
  w.applyTheme();
  study.setGold({});

  // ---- Long notes keep every word
  {
    w.reader->open({19, 1, 1});
    w.reader->editNote();
    wait(40);
    QString longNote;
    for (int i = 0; longNote.size() < 60000; i++) longNote += QString("Line %1 of a long study. ").arg(i);
    longNote += "THE END";
    note->setPlainText(longNote);
    CHECK(study.mark({19, 1, 1}).note == longNote);
    w.reader->open({19, 2, 1});
    w.reader->open({19, 1, 1});
    CHECK(note->toPlainText() == longNote);
    const QByteArray file = study.exportBackup();
    study.setMark({19, 1, 1}, {});
    CHECK(note->hasFocus() && note->toPlainText().isEmpty());
    CHECK(study.importBackup(file, &error) && study.mark({19, 1, 1}).note == longNote);
    CHECK(note->toPlainText() == longNote);
    note->moveCursor(QTextCursor::End);
    QElapsedTimer t; t.start();
    for (int i = 0; i < 20; i++) note->insertPlainText("x");
    qInfo("typing in a 60,000-letter note: %.1f ms a key", t.elapsed() / 20.);
    CHECK(study.mark({19, 1, 1}).note == longNote + QString(20, 'x'));
    study.setMark({19, 1, 1}, {});
  }
  // ---- A verse keeps its marker for as long as it has a note, wherever you go
  {
    const auto bar = [&](int v) {        // is the bar painted at the left edge of this verse?
      const QImage img = view->viewport()->grab().toImage();
      const qreal d = img.devicePixelRatio();
      const QRgb want = Theme::now().accent.rgb();
      int top = -1, bottom = -1;
      const int was = view->current();
      { QSignalBlocker quiet(view); if (was == v) view->setCurrent(v == 6 ? 5 : 6, false, false); }   // blank space counts as the current verse
      for (int y = 0; y < view->viewport()->height(); y++) { point({view->viewport()->width() / 2, y}); if (view->target() == v) { if (top < 0) top = y; bottom = y; } else if (top >= 0) break; }
      QEvent leave(QEvent::Leave); QApplication::sendEvent(view->viewport(), &leave);
      { QSignalBlocker quiet(view); view->setCurrent(was, false, false); }
      if (top < 0) return false;
      for (int x = 0; x < 30; x++) if (img.pixel(int(x * d), int((top + bottom) / 2 * d)) == want) return true;
      return false;
    };
    w.reader->open({19, 23, 3});
    CHECK(bar(3) && !bar(2));
    w.reader->editNote();
    note->setPlainText("He restores");
    view->setCurrent(1);
    wait();
    CHECK(bar(3) && bar(1) && !bar(2));
    w.reader->open({1, 1, 1});
    w.reader->open({19, 23, 1});
    CHECK(bar(3));
    study.setMark({19, 23, 3}, {true, {}, "He restores"});      // a bookmark no longer hides it
    study.setMark({19, 23, 5}, {true, {}, {}});
    CHECK(bar(3));
    shot("note-marker");
    view->setCurrent(3);
    w.reader->editNote();
    note->setPlainText("   ");                                // nothing left but spaces: gone
    view->setCurrent(1);
    wait();
    CHECK(!bar(3));
    study.setMark({19, 23, 3}, {}); study.setMark({19, 23, 5}, {});
  }
  // ---- Saving passages is gone; the Saved window has four tabs
  {
    w.saved(0);
    auto *sw = w.findChild<SavedWindow *>();
    CHECK(sw->findChild<QTabBar *>()->count() == 4);
    sw->hide();
    for (auto *b : w.reader->findChildren<QPushButton *>()) CHECK(b->text() != "Save" && b->text() != "Saved");
    for (auto *a : w.findChildren<QAction *>()) CHECK(!a->shortcuts().contains(QKeySequence("Ctrl+S")) && a->text() != "Passages");
  }
  // ---- Undo never replaces something newer
  {
    const auto undoRead = [&] { for (auto *b : w.reader->findChildren<QPushButton *>()) if (b->text() == "Undo") b->click(); };
    const GoldWord first{"AKJV", "In", {1, 5, 1}, 0}, newer{"AKJV", "The", {19, 23, 1}, 0};
    study.setGold(first);
    w.reader->open({1, 5, 1});
    w.reader->markRead();
    CHECK(!study.gold().ok());
    key(view, Qt::Key_R, Qt::ControlModifier);            // redundant mark must not lose Undo
    undoRead();
    CHECK(study.gold().ref == first.ref && study.read(1, 5).isEmpty());
    w.reader->markRead();
    study.setGold(newer);
    undoRead();
    CHECK(study.gold().ref == newer.ref && study.read(1, 5).isEmpty());
    study.setGold(first);
    w.reader->open({1, 5, 1});
    w.reader->markRead();
    study.setGold(newer);
    study.setGold({});                                   // cleared on purpose
    undoRead();
    CHECK(!study.gold().ok());
    // The same for Undo in Saved
    const auto press = [&](const QString &name) { for (auto *b : w.findChild<SavedWindow *>()->findChildren<QPushButton *>()) if (b->text() == name) b->click(); wait(20); };
    study.setMark({8, 1, 16}, {false, {}, "first note"});
    w.saved(3);
    auto *sl = w.findChild<SavedWindow *>()->findChild<PassageList *>();
    for (int i = 0; i < sl->model()->rowCount(); i++) { sl->setCurrentIndex(sl->model()->index(i, 0)); if (sl->selected()->ref == (Ref{8, 1, 16})) break; }
    press("Remove");
    CHECK(study.mark({8, 1, 16}).note.isEmpty());
    study.setMark({8, 1, 16}, {false, "Blue", "second note"});
    press("Undo");
    CHECK(study.mark({8, 1, 16}).note.contains("second note") && study.mark({8, 1, 16}).note.contains("first note"));
    CHECK(study.mark({8, 1, 16}).highlight == "Blue");
    study.setMark({8, 1, 16}, {});
    w.findChild<SavedWindow *>()->hide();
  }
  // ---- Copy uses the translation you pointed at, right-clicked or clicked
  for (int width : {1180, 460}) {
    w.resize(width, 780);
    w.reader->setPoints(width == 460 ? 20 : 13);
    w.applyTheme();
    w.setPage(1);
    w.reader->open({43, 3, 16}, bible.editionIndex("AKJV"));
    w.reader->setCompare(bible.editionIndex("BSB"));
    wait(40);
    for (int col : {0, 1}) {
      QPoint in;                                         // some spot over that translation
      for (int y = 5; y < view->viewport()->height() && in.isNull(); y += 6) for (int x = 60; x < view->viewport()->width(); x += 40) { point({x, y}); if (view->targetColumn() == col && view->target() == 16) { in = {x, y}; break; } }
      CHECK(!in.isNull());
      const QString id = col ? "(BSB)" : "(AKJV)";
      const auto copied = [&] { return QApplication::clipboard()->text(); };
      point(in);
      w.reader->copyVerse();
      CHECK(copied().contains(id));
      // Right click, then Copy verse
      const int held = view->verticalScrollBar()->value();
      QApplication::clipboard()->clear();
      QTimer::singleShot(80, [&] { if (auto *m = qobject_cast<QMenu *>(QApplication::activePopupWidget())) { for (auto *a : m->actions()) if (a->text().startsWith("Copy verse")) a->trigger(); m->close(); } });
      QContextMenuEvent menu(QContextMenuEvent::Mouse, in, view->viewport()->mapToGlobal(in));
      QApplication::sendEvent(view->viewport(), &menu);
      CHECK(copied().contains(id));
      CHECK(view->verticalScrollBar()->value() == held);
      // Click it, move the mouse away to a menu, then copy
      mouse(view->viewport(), in);
      { QEvent leave(QEvent::Leave); QApplication::sendEvent(view->viewport(), &leave); }
      w.reader->copyVerse();
      CHECK(copied().contains(id));
      view->selectAll();
      const QString firstVerse = bible.verse(bible.editionIndex(col ? "BSB" : "AKJV"), {43, 3, 1});
      CHECK(view->selectedText().startsWith(firstVerse));
      key(view, Qt::Key_Down);
      CHECK(view->selectedText().isEmpty());
      key(view, Qt::Key_Up);
      view->verticalScrollBar()->setValue(held);
    }
    { // Y in one translation and Y in the other is not a double Y
      QPoint left, right;
      for (int y = 5; y < view->viewport()->height(); y += 6) for (int x = 60; x < view->viewport()->width(); x += 40) { point({x, y}); if (view->target() == 16) (view->targetColumn() ? right : left) = {x, y}; }
      wait(800);
      QApplication::clipboard()->setText("untouched");
      point(left); key(view, Qt::Key_Y);
      point(right); key(view, Qt::Key_Y);
      CHECK(QApplication::clipboard()->text() == "untouched");
      key(view, Qt::Key_Y);
      CHECK(QApplication::clipboard()->text().contains("(BSB)"));
    }
    w.reader->setCompare(-1);
    { QEvent leave(QEvent::Leave); QApplication::sendEvent(view->viewport(), &leave); }
    w.reader->copyVerse();
    CHECK(QApplication::clipboard()->text().contains("(AKJV)"));
  }
  // Two single Ys on verse 1 of different chapters must not overwrite the clipboard.
  QApplication::clipboard()->setText("unchanged");
  w.reader->open({43, 1, 1});
  key(view, Qt::Key_Y);
  w.reader->open({43, 2, 1});
  key(view, Qt::Key_Y);
  CHECK(QApplication::clipboard()->text() == "unchanged");
  w.resize(1180, 780);
  w.reader->setPoints(13);
  w.applyTheme();
  wait(60);
  // ---- The Hold E hint shows in the reader, unless you compare or already read the BSB
  {
    QLabel *tip = nullptr;
    for (auto *l : w.statusBar()->findChildren<QLabel *>()) if (l->text().startsWith("Hold E")) tip = l;
    study.setGold({});
    w.resize(1180, 780);
    w.reader->open({43, 3, 16}, bible.editionIndex("AKJV"));
    w.statusBar()->clearMessage();
    wait(60);
    CHECK(tip && tip->isVisible());
    shot("hint");
    w.reader->setCompare(bible.editionIndex("BSB")); wait();
    CHECK(!tip->isVisible());
    w.reader->setCompare(-1); wait();
    CHECK(tip->isVisible());
    w.reader->setEdition(bible.editionIndex("BSB")); wait();
    CHECK(!tip->isVisible());
    w.reader->setEdition(bible.editionIndex("AKJV")); wait();
    w.setPage(0); wait();
    CHECK(!tip->isVisible());
    w.setPage(1); wait();
    CHECK(tip->isVisible());
    w.activateWindow(); view->setFocus(); wait();
    { QKeyEvent down(QEvent::KeyPress, Qt::Key_E, {}, "e"), up(QEvent::KeyRelease, Qt::Key_E, {}, "e"); QApplication::sendEvent(view, &down); QApplication::sendEvent(view, &up); }
    CHECK(w.statusBar()->currentMessage().startsWith("Keep E held"));      // a quick tap explains itself
    w.statusBar()->clearMessage();
    for (int width : {460, 560, 700, 900, 1180}) for (int points : {13, 20, 28}) for (int gold : {0, 1}) {
      w.reader->setPoints(points); w.applyTheme(); w.resize(width, 700);
      study.setGold(gold ? GoldWord{"AKJV", "Paul", {53, 1, 1}, 0} : GoldWord{});
      wait(30);
      for (auto *x : w.statusBar()->findChildren<QWidget *>(Qt::FindDirectChildrenOnly)) if (x->isVisible()) {
        CHECK(x->width() >= x->sizeHint().width());
        if (x->width() < x->sizeHint().width()) qWarning("  cut off at %d wide, %d points", width, points);
      }
      if (gold) { bool there = false; for (auto *b : w.statusBar()->findChildren<QPushButton *>()) there |= b->isVisible() && b->text().startsWith("Resume"); CHECK(there); }
    }
    w.reader->setPoints(13); w.applyTheme(); w.resize(1180, 780); study.setGold({});
  }
  // ---- Resume stays within reach in a small window
  {
    study.setGold({"AKJV", "Paul", {53, 1, 1}, 0});
    w.resize(470, 520);
    w.reader->open({43, 3, 16});
    w.statusBar()->clearMessage();
    wait(80);
    QPushButton *back = nullptr;
    for (auto *b : w.statusBar()->findChildren<QPushButton *>()) if (b->text().startsWith("Resume")) back = b;
    CHECK(back && back->isVisible() && back->width() >= back->sizeHint().width());
    shot("small-resume");
    if (back) back->click();
    CHECK(w.reader->where() == (Ref{53, 1, 1}));
    study.setGold({});
    w.resize(1180, 780);
    wait(60);
  }
  // ---- The search icon works
  {
    auto *jumpTo = w.findChild<QLineEdit *>("jump");
    QToolButton *icon = nullptr;
    for (auto *b : jumpTo->findChildren<QToolButton *>()) if (b->isVisible() && b->x() < 30) icon = b;
    CHECK(icon);
    jumpTo->setText("Ruth 2:4");
    icon->click();
    CHECK(w.reader->where() == (Ref{8, 2, 4}));
    jumpTo->clear();
    icon->click();
    wait();
    auto *sw = w.findChild<SearchWindow *>();
    CHECK(sw && sw->isVisible());
    if (sw) sw->hide();
  }
  study.setGold({});

  // Holding a key must act once and never spill into a text box
  const auto focus = [&] { w.activateWindow(); view->setFocus(); wait(20); };
  w.reader->open({45, 8, 1});
  focus();
  hold(Qt::Key_C, "c");
  CHECK(!study.mark({45, 8, 1}).highlight.isEmpty());
  hold(Qt::Key_C, "c");
  CHECK(study.mark({45, 8, 1}).highlight.isEmpty());
  hold(Qt::Key_M, "m");
  CHECK(study.mark({45, 8, 1}).bookmark);
  hold(Qt::Key_PageDown, {});
  CHECK(w.reader->where() == (Ref{45, 9, 1}));
  hold(Qt::Key_PageUp, {});
  CHECK(w.reader->where() == (Ref{45, 8, 1}));
  hold(Qt::Key_I, "i");
  CHECK(note->hasFocus());
  CHECK(note->toPlainText().isEmpty());
  hold(Qt::Key_I, "i");                       // but holding a letter while writing still types it
  CHECK(note->toPlainText().size() == 26);
  note->clear();
  focus();
  hold(Qt::Key_G, "g");
  auto *jumpBox = w.findChild<QLineEdit *>("jump");
  CHECK(jumpBox && jumpBox->hasFocus() && jumpBox->text().isEmpty());
  focus();
  hold(Qt::Key_Slash, "/");
  auto *held = w.findChild<SearchWindow *>();
  CHECK(held && held->isVisible() && held->findChild<QLineEdit *>()->text().isEmpty());
  held->hide();
  focus();
  hold(Qt::Key_U, "u");
  CHECK(!w.reader->studyShown());
  hold(Qt::Key_U, "u");
  CHECK(w.reader->studyShown());
  hold(Qt::Key_Down, {});                     // moving down the page may repeat
  CHECK(w.reader->where().v == 27);
  for (int v = 1; v <= 4; v++) study.setMark({45, 9, v}, {true, {}, {}});
  w.saved(1);
  auto *savedList = w.findChild<SavedWindow *>();
  const auto bookmarks = [&] { int n = 0; for (const auto &m : study.allMarks()) n += m.bookmark; return n; };
  const int before = bookmarks();
  savedList->activateWindow();
  savedList->findChild<PassageList *>()->setFocus();
  wait(20);
  hold(Qt::Key_Delete, {});
  CHECK(before > 3 && bookmarks() == before - 1);
  savedList->hide();
  for (int v = 1; v <= 4; v++) study.setMark({45, 9, v}, {});
  study.setMark({45, 8, 1}, {});

  // Arrow keys
  const auto tap = [&](int k) { auto *to = QApplication::focusWidget(); QTest::keyClick(to ? to : &w, Qt::Key(k)); wait(20); };
  w.reader->open({19, 23, 1});
  focus();
  tap(Qt::Key_Down); tap(Qt::Key_Down); tap(Qt::Key_Up);
  CHECK(w.reader->where() == (Ref{19, 23, 2}));
  tap(Qt::Key_Right);
  CHECK(w.reader->where() == (Ref{19, 24, 1}));
  tap(Qt::Key_Left);
  CHECK(w.reader->where() == (Ref{19, 23, 1}));
  hold(Qt::Key_Right, {});                    // one chapter, however long you hold it
  CHECK(w.reader->where() == (Ref{19, 24, 1}));
  auto *bookList = w.reader->findChild<BookList *>();
  auto *chapterList = w.reader->findChild<ChapterList *>();
  bookList->setFocus();
  tap(Qt::Key_Down);
  tap(Qt::Key_Return);
  CHECK(w.reader->where() == (Ref{20, 1, 1}));
  CHECK(chapterList->hasFocus());
  tap(Qt::Key_Down); tap(Qt::Key_Down); tap(Qt::Key_Return);
  CHECK(w.reader->where() == (Ref{20, 3, 1}));
  CHECK(view->hasFocus());
  chapterList->setFocus();
  tap(Qt::Key_Left);
  CHECK(bookList->hasFocus());
  tap(Qt::Key_Right);
  CHECK(chapterList->hasFocus());
  tap(Qt::Key_Right);
  CHECK(view->hasFocus());
  w.setPage(0);
  auto *paperPage = w.paper->findChild<Page *>();
  auto *questions = w.paper->findChild<QListWidget *>();
  CHECK(paperPage->hasFocus());
  paperPage->verticalScrollBar()->setValue(0);
  tap(Qt::Key_Down);
  CHECK(paperPage->verticalScrollBar()->value() > 0);
  paperPage->verticalScrollBar()->setValue(0);
  tap(Qt::Key_Right); tap(Qt::Key_Right);
  CHECK(questions->currentRow() == 2 && paperPage->verticalScrollBar()->value() > 200);
  tap(Qt::Key_Left);
  CHECK(questions->currentRow() == 1);
  questions->setFocus();
  tap(Qt::Key_Down);
  CHECK(questions->currentRow() == 2);
  tap(Qt::Key_Right);
  CHECK(paperPage->hasFocus());
  w.setPage(2);
  const auto shelfBook = [&] { auto *t = qobject_cast<QTreeWidget *>(QApplication::focusWidget()); return t && t->currentItem() ? t->currentItem()->text(0) : QString(); };
  CHECK(shelfBook() == "Genesis");
  tap(Qt::Key_Down);
  CHECK(shelfBook() == "Exodus");
  tap(Qt::Key_Right);
  CHECK(shelfBook() == "Mark");
  tap(Qt::Key_Left);
  CHECK(shelfBook() == "Exodus");
  shot("shelf-keys");
  tap(Qt::Key_Return);
  CHECK(w.reader->where().b == 2 && w.windowTitle().startsWith("Exodus"));
  QTest::keyClick(QApplication::focusWidget(), Qt::Key_Tab, Qt::ControlModifier);
  wait();
  CHECK(w.windowTitle().startsWith("Bookshelf"));
  w.setPage(1);

  // Double-click selects a word and leaves your place alone
  w.reader->open({43, 11, 35});
  mouse(view->viewport(), spot);
  { QMouseEvent twice(QEvent::MouseButtonDblClick, spot, view->viewport()->mapToGlobal(spot), Qt::LeftButton, Qt::LeftButton, {}), up(QEvent::MouseButtonRelease, spot, view->viewport()->mapToGlobal(spot), Qt::LeftButton, Qt::NoButton, {});
    QApplication::sendEvent(view->viewport(), &twice);
    QApplication::sendEvent(view->viewport(), &up); }
  CHECK(!study.gold().ok());
  CHECK(view->selectedText().isEmpty() || !view->selectedText().contains(' '));

  // Mark as read and undo
  w.reader->open({41, 1, 1});
  w.reader->markRead();
  CHECK(study.chapterRead(41, 1));
  for (auto *b : w.reader->findChildren<QPushButton *>()) if (b->text() == "Undo") { CHECK(b->isVisible()); b->click(); }
  CHECK(study.read(41, 1).isEmpty());
  w.reader->markRead();
  w.reader->open({41, 2, 1});
  key(view, Qt::Key_PageDown);
  CHECK(w.reader->where() == (Ref{41, 3, 1}));
  study.setSetting("unit", "section");
  w.reader->open({41, 1, 9});
  CHECK(w.reader->heading() == "Mark 1:9–13");
  key(view, Qt::Key_PageDown);
  CHECK(w.reader->where().v == 14);
  key(view, Qt::Key_PageUp);
  CHECK(w.reader->heading() == "Mark 1:9–13");
  shot("section");
  study.setSetting("unit", "chapter");

  // Hold E for modern English, and a section reached backwards starts at its first verse
  w.reader->open({43, 1, 1});
  focus();
  { QKeyEvent down(QEvent::KeyPress, Qt::Key_E, {}, "e"); QApplication::sendEvent(view, &down); wait();
    QLabel *card = w.reader->findChild<QLabel *>("card");
    CHECK(card && card->isVisible() && card->text().contains("In the beginning was the Word") && card->text().contains("BSB"));
    shot("modern");
    QKeyEvent up(QEvent::KeyRelease, Qt::Key_E, {}, "e"); QApplication::sendEvent(view, &up); CHECK(!card->isVisible());
    QApplication::sendEvent(view, &down);
    CHECK(card->isVisible());
    jumpBox->setFocus();  // E may be released in another control or application
    CHECK(!card->isVisible());
    QApplication::sendEvent(jumpBox, &up);
    focus(); }

  // Welcome: the box saves at once, and Selah asks before showing it
  CHECK(Welcome::wanted(study));
  w.welcome();
  wait(100);
  QDialog *hello = nullptr;
  for (auto *x : QApplication::topLevelWidgets()) if (x->windowTitle() == "Welcome to Selah" && x->isVisible()) hello = static_cast<QDialog *>(x);
  CHECK(hello);
  shot("welcome-dark", hello);
  // It has to fit any screen: big text, and small screens or high display scaling
  const auto fits = [&](QDialog *d) {
    const QRect screen = d->screen()->availableGeometry();
    CHECK(screen.contains(d->frameGeometry()));
    if (!screen.contains(d->frameGeometry())) qWarning("  %dx%d on a %dx%d screen", d->width(), d->height(), screen.width(), screen.height());
    for (auto *b : d->findChildren<QAbstractButton *>()) if (b->text() == "Start reading" || b->objectName() == "cross") CHECK(d->rect().contains(QRect(b->mapTo(d, QPoint(0, 0)), b->size())));
  };
  fits(hello);
  for (int points : {13, 20, 28}) {
    study.setSetting("points", QString::number(points));
    w.applyTheme();
    auto *big = new Welcome(study, &w);
    big->show();
    wait(80);
    fits(big);
    shot(QString("welcome-at-%1").arg(points), big);
    big->close();
    wait(20);
  }
  study.setSetting("points", "13");
  w.applyTheme();
  auto *shade = w.findChild<QWidget *>("shade");       // Selah is dimmed behind it, edge to edge
  CHECK(shade && shade->isVisible() && shade->geometry() == w.rect());
  hello->findChild<QCheckBox *>()->click();
  CHECK(!Welcome::wanted(study));
  hello->findChild<QCheckBox *>()->click();
  CHECK(Welcome::wanted(study));
  hello->findChild<QCheckBox *>()->click();
  hello->findChild<QAbstractButton *>("cross")->click();
  // WA_DeleteOnClose queues the dialog, then its destructor queues the
  // shade. A busy offscreen loop may finish before the second event runs.
  QCoreApplication::sendPostedEvents(nullptr, QEvent::DeferredDelete);
  QCoreApplication::sendPostedEvents(nullptr, QEvent::DeferredDelete);
  CHECK(!w.findChild<QWidget *>("shade"));
  { Study again(bible); QString e2; CHECK(again.open(dir.filePath("study.db"), &e2)); CHECK(!Welcome::wanted(again)); }

  // Font buttons change the reading text and the menus together
  const int size0 = w.reader->points();
  const qreal ui0 = QApplication::font().pointSizeF();
  const auto press = [&](const char *name, int n) { for (auto *b : w.findChildren<QToolButton *>()) if (b->accessibleName() == name) for (int i = 0; i < n; i++) b->click(); wait(); };
  press("Bigger text", 5);
  CHECK(w.reader->points() == size0 + 5);
  CHECK(QApplication::font().pointSizeF() > ui0);
  for (auto *x : w.findChildren<QWidget *>()) if (qobject_cast<QTabBar *>(x) || qobject_cast<QMenuBar *>(x) || qobject_cast<QMenu *>(x) || qobject_cast<QListWidget *>(x) || qobject_cast<QRadioButton *>(x))
    if (x->font().pointSizeF() != QApplication::font().pointSizeF() || x->font().family() != QApplication::font().family()) { failures++; qWarning("font not applied to %s: %s", x->metaObject()->className(), qPrintable(x->font().toString())); }
  shot("bigger");
  press("Smaller text", 40);
  CHECK(w.reader->points() == 9);
  shot("smallest");
  press("Bigger text", 40);
  CHECK(w.reader->points() == 28);
  shot("biggest");
  w.setPage(0); shot("biggest-promises"); w.setPage(1);
  w.reader->setPoints(size0);
  w.applyTheme();

  // Two translations
  w.reader->open({19, 23, 2});
  w.reader->setCompare(bible.editionIndex("BSB"));
  shot("compare-dark");
  w.reader->setCompare(-1);

  // Search
  w.search("living water");
  wait(200);
  auto *search = w.findChild<SearchWindow *>();
  { auto *where = search->findChild<QComboBox *>(); QStringList all; for (int i = 0; i < where->count(); i++) all << where->itemText(i);
    CHECK(all == QStringList({"Whole Bible", "Old Testament", "New Testament", "Currently selected book"})); }
  shot("search", search);
  search->hide();
  w.saved(0);
  auto *saved = w.findChild<SavedWindow *>();
  shot("saved", saved);
  saved->hide();

  for (int c = 1; c <= 4; c++) study.markRead({43, c, 1, bible.length(43, c)});
  for (int c = 1; c <= 4; c++) study.markRead({8, c, 1, bible.length(8, c)});
  key(&w, Qt::Key_3, Qt::ControlModifier);
  CHECK(w.windowTitle() == "Bookshelf · Selah");
  shot("bookshelf-dark");

  w.setPage(1);
  w.reader->open({43, 3, 16});
  for (const auto &c : Theme::choices()) {
    QAction *pick = nullptr;
    for (auto *a : w.findChildren<QAction *>()) if (a->text() == c.name) pick = a;
    CHECK(pick);
    pick->trigger();
    CHECK(study.setting("theme") == c.id && pick->isChecked());
    shot("theme-" + c.id);
  }
  CHECK(Theme::choices().first().id == "lamplight");
  study.setSetting("theme", "dark");            // left over from an earlier version
  w.applyTheme();
  CHECK(Theme::now().dark);

  { // The disk stops working: a bar appears, closing asks first, and it all saves when the disk is back
    auto *bar = w.findChild<QFrame *>("warning");
    CHECK(bar && !bar->isVisible());
    sqlite3 *other = nullptr;
    sqlite3_open(dir.filePath("study.db").toUtf8().constData(), &other);
    sqlite3_exec(other, "create trigger full before insert on mark begin select raise(abort,'disk full'); end", nullptr, nullptr, nullptr);
    study.setMark({43, 3, 17}, {false, {}, "Don’t lose this"});
    wait();
    CHECK(bar->isVisible());
    shot("cant-save");
    bool asked = false;
    QTimer::singleShot(100, [&] {
      auto *box = qobject_cast<QMessageBox *>(QApplication::activeModalWidget());
      asked = box;
      if (box) { shot("cant-save-close", box); box->button(QMessageBox::NoButton); for (auto *b : box->buttons()) if (b->text() == "Go back") b->click(); }
    });
    w.close();
    CHECK(asked && w.isVisible());
    sqlite3_exec(other, "drop trigger full", nullptr, nullptr, nullptr);
    for (auto *b : bar->findChildren<QPushButton *>()) if (b->text() == "Try now") b->click();
    wait();
    CHECK(study.allSaved() && !bar->isVisible());
    sqlite3_stmt *q = nullptr;
    sqlite3_prepare_v2(other, "select count(*) from mark where note='Don’t lose this'", -1, &q, nullptr);
    CHECK(sqlite3_step(q) == SQLITE_ROW && sqlite3_column_int(q, 0) == 1);
    sqlite3_finalize(q);
    sqlite3_close(other);
  }
  study.setSetting("theme", "parchment");
  w.applyTheme();
  w.reader->open({43, 3, 16});
  w.setPage(1);
  shot("reader-light");
  w.setPage(0);
  shot("promises-light");
  w.setPage(1);
  for (const auto &c : Theme::choices()) {
    study.setSetting("theme", c.id);
    w.applyTheme();
    auto *hi = new Welcome(study, &w);
    hi->show();
    wait(150);
    QPixmap all = w.grab();
    QPainter(&all).drawPixmap((w.width() - hi->width()) / 2, (w.height() - hi->height()) / 2, hi->grab());
    all.save(out + "/welcome-" + c.id + ".png");
    hi->close();
    wait();
  }
  w.setPage(0);
  { // the whole page in one picture
    auto *page = w.paper->findChild<Page *>();
    auto *doc = page->document();
    QImage all(page->viewport()->width(), int(doc->size().height()), QImage::Format_RGB32);
    const int old = w.height();
    w.setMinimumHeight(all.height() + 200); w.resize(w.width(), all.height() + 200); wait(300);
    page->viewport()->grab().save(out + "/promises-whole.png");
    w.setMinimumHeight(420); w.resize(w.width(), old); wait(100);
  }
  w.setPage(2);
  shot("bookshelf-light");
  auto *promises = new PromisesWindow(bible, study, 0, 13, &w);
  promises->QDialog::show();
  shot("gods-promises", promises);
  promises->close();
  auto *pray = new PrayWindow(bible, 0, 13, &w);
  pray->show();
  shot("pray", pray);
  pray->close();
  w.setPage(1);
  w.resize(520, 700);
  shot("small");
  CHECK(w.reader->where().ok());
  QFile backup(out + "/backup.json");
  if (backup.open(QIODevice::WriteOnly)) backup.write(study.exportBackup());
  backup.close();
  w.close();
  qInfo("%d failures", failures);
  return failures;
}
