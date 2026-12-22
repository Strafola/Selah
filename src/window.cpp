#include "window.h"
#include "dialogs.h"
#include "paper.h"
#include "reader.h"
#include "shelf.h"
#include "theme.h"
#include "titlebar.h"
#include "welcome.h"
#include <QActionGroup>
#include <QApplication>
#include <QCloseEvent>
#include <QFileDialog>
#include <QHBoxLayout>
#include <QKeyEvent>
#include <QLabel>
#include <QLineEdit>
#include <QMenuBar>
#include <QMessageBox>
#include <QPushButton>
#include <QSaveFile>
#include <QStackedWidget>
#include <QStatusBar>
#include <QTabBar>
#include <QTimer>
#include <QToolButton>
#include <QToolTip>
#include <QVBoxLayout>

Window::Window(Bible &b, Study &s) : bible(b), study(s) {
  settle = new QTimer(this);
  settle->setSingleShot(true);
  settle->setInterval(150);
  connect(settle, &QTimer::timeout, this, &Window::rememberSize);
  resize(1180, 780);
  setMinimumSize(460, 420);
  auto *body = new QWidget;
  auto *v = new QVBoxLayout(body);
  v->setContentsMargins(0, 0, 0, 0);
  v->setSpacing(0);
  auto *top = new QHBoxLayout;
  top->setContentsMargins(6, 4, 8, 0);
  top->setSpacing(6);
  tabs = new QTabBar;
  tabs->addTab("What Jesus promises");
  tabs->addTab("Bible reader");
  tabs->addTab("Bookshelf");
  tabs->setExpanding(false);
  tabs->setDrawBase(false);
  tabs->setFocusPolicy(Qt::TabFocus);
  top->addWidget(tabs, 0, Qt::AlignBottom);
  top->addStretch(1);
  box = new QLineEdit;
  box->setPlaceholderText("John 3:16, or words to find");
  box->setClearButtonEnabled(true);
  box->setMinimumWidth(120);
  box->setMaximumWidth(250);
  box->setObjectName("jump");
  box->setAccessibleName("Go to a passage or search");
  glass = box->addAction(Theme::icon("search"), QLineEdit::LeadingPosition);
  glass->setToolTip("Go to this passage, or search");
  connect(glass, &QAction::triggered, this, [this] { if (box->text().trimmed().isEmpty()) search({}); else jump(); });
  for (auto *x : box->findChildren<QToolButton *>()) x->setCursor(Qt::PointingHandCursor);
  auto *boxHolder = new QVBoxLayout;
  boxHolder->setContentsMargins(0, 0, 0, 4);
  boxHolder->addWidget(box);
  top->addLayout(boxHolder, 3);
  v->addLayout(top);
  auto *rule = new QFrame;
  rule->setObjectName("rule");
  rule->setFixedHeight(1);
  v->addWidget(rule);
  pages = new QStackedWidget;
  paper = new Paper(bible, study);
  reader = new Reader(bible, study);
  shelf = new Shelf(bible, study);
  pages->addWidget(paper);
  pages->addWidget(reader);
  pages->addWidget(shelf);
  v->addWidget(pages, 1);
  setCentralWidget(body);
  // Shown only while something couldn't be saved.
  warning = new QFrame;
  warning->setObjectName("warning");
  auto *wl = new QHBoxLayout(warning);
  wl->setContentsMargins(12, 6, 8, 6);
  auto *words = new QLabel("Selah can’t save to this computer right now. Your latest changes are still here, and Selah keeps trying.");
  words->setWordWrap(true);
  auto *again = new QPushButton("Try now"), *copy = new QPushButton("Save a backup file…");
  wl->addWidget(words, 1);
  wl->addWidget(again);
  wl->addWidget(copy);
  v->insertWidget(2, warning);
  warning->hide();
  connect(again, &QPushButton::clicked, this, [this] { study.retryNow(); if (!study.allSaved()) statusBar()->showMessage("Still can’t save. Check that the disk isn’t full", 6000); });
  connect(copy, &QPushButton::clicked, this, [this] { exportBackup(); });
  connect(&study, &Study::savedChanged, this, [this](bool ok) {
    warning->setVisible(!ok);
    if (ok) statusBar()->showMessage("Everything is saved again", 6000);
  });

  resume = new QPushButton;
  resume->setFlat(true);
  resume->setCursor(Qt::PointingHandCursor);
  place = new QLabel;
  statusBar()->setSizeGripEnabled(false);
  modernHint = new QLabel("Hold E for a modern translation");
  modernHint->setObjectName("dim");
  modernHint->setContentsMargins(6, 0, 0, 0);
  modernHint->setToolTip("Point at a verse and keep E held down to read it in the BSB, a modern translation.\nTo keep two translations side by side, choose one from Compare.");
  statusBar()->addWidget(modernHint);        // a message covers it for a few seconds
  statusBar()->addPermanentWidget(resume);
  statusBar()->addPermanentWidget(place);
  auto *sizes = new QWidget;
  auto *sh = new QHBoxLayout(sizes);
  sh->setContentsMargins(6, 1, 6, 1);
  sh->setSpacing(3);
  auto *sizeLabel = new QLabel("Font");
  sizeLabel->setContentsMargins(0, 0, 4, 0);
  smaller = new QToolButton;
  bigger = new QToolButton;
  smaller->setText("−");
  bigger->setText("+");
  smaller->setToolTip("Smaller text (Ctrl −)");
  bigger->setToolTip("Bigger text (Ctrl +)");
  smaller->setAccessibleName("Smaller text");
  bigger->setAccessibleName("Bigger text");
  sh->addWidget(sizeLabel);
  for (auto *x : {smaller, bigger}) { x->setFocusPolicy(Qt::TabFocus); sh->addWidget(x); }
  connect(smaller, &QToolButton::clicked, this, [this] { size(-1); });
  connect(bigger, &QToolButton::clicked, this, [this] { size(1); });
  statusBar()->addPermanentWidget(sizes);

  if (TitleBar::available() && study.setting("titlebar", "1") == "1") {
    bar = new TitleBar(this);
    setMenuWidget(bar);
  }
  menus();
  connect(tabs, &QTabBar::currentChanged, this, &Window::setPage);
  connect(box, &QLineEdit::returnPressed, this, &Window::jump);
  connect(resume, &QPushButton::clicked, this, [this] { setPage(1); reader->resumeGold(); });
  connect(statusBar(), &QStatusBar::messageChanged, this, [this] { updateStatus(); });
  connect(reader, &Reader::message, this, [this](const QString &t) { statusBar()->showMessage(t, 6000); });
  connect(reader, &Reader::moved, this, &Window::updateStatus);
  connect(reader, &Reader::backRequested, this, [this] { setPage(0); });
  connect(&study, &Study::goldChanged, this, &Window::updateStatus);
  connect(paper, &Paper::citation, this, [this](const Range &r) { reader->openCitation(r); setPage(1); });
  connect(paper, &Paper::prayRequested, this, [this] { (new PrayWindow(bible, reader->edition(), reader->points(), this))->show(); });
  connect(paper, &Paper::promisesRequested, this, [this] {
    auto *w = new PromisesWindow(bible, study, reader->edition(), reader->points(), this);
    connect(w, &PromisesWindow::chosen, this, [this](const Range &r) { reader->openCitation(r); setPage(1); });
    w->QDialog::show();
  });
  connect(shelf, &Shelf::chosen, this, [this](int b) { reader->openBook(b); setPage(1); });

  if (bar) { winId(); bar->attach(); }
  qApp->installEventFilter(this);
  normalSize = QByteArray::fromBase64(study.setting("geometry").toUtf8());
  restoreGeometry(normalSize);
  if (study.setting("maximized") == "1") setWindowState(windowState() | Qt::WindowMaximized);
  applyTheme();
  reader->restore();
  lastPage = study.setting("lastPage").toInt() == 2 ? 2 : 0;
  setPage(study.gold().ok() ? 1 : study.setting("page", "0").toInt());
}

void Window::applyTheme() {
  theming = true;
  Theme::setFont(study.setting("font", "tahoma"), reader->points());
  Theme::apply(study.setting("theme"));
  qApp->setStyleSheet(QString("QFrame#rule{background:%1;border:0} QLabel#dim{color:%2} QFrame#tipCard{background:%3;border:1px solid %1;border-radius:4px} QStatusBar::item{border:0} QFrame#warning{background:%4;border:0} QFrame#warning QLabel{color:%5}")
    .arg(Theme::now().line.name(), Theme::now().dim.name(), Theme::now().base.name(),
         Theme::now().dark ? "#5a2f28" : "#f7d9cf", Theme::now().dark ? "#ffe9e2" : "#54200f"));
  QToolTip::setFont(QApplication::font());
  Theme::spread(this);
  const int side = QFontMetrics(Theme::ui()).height() + 6;
  for (auto *b : {smaller, bigger}) { b->setFont(Theme::ui(1.1, true)); b->setFixedSize(side + 4, side); }
  smaller->setEnabled(reader->points() > 9);
  bigger->setEnabled(reader->points() < 28);
  paper->render(reader->points());
  reader->retheme();
  glass->setIcon(Theme::icon("search"));
  QPalette hint = QApplication::palette();       // shown while there is no place to go back to
  for (auto role : {QPalette::ButtonText, QPalette::WindowText}) hint.setColor(QPalette::Disabled, role, Theme::now().dim);
  resume->setPalette(hint);
  if (bar) bar->retheme();
  for (auto *w : QApplication::topLevelWidgets())
    if (w->isVisible() && w->windowFlags() & Qt::WindowTitleHint) TitleBar::tint(w);
  updateStatus();
  theming = false;
}
bool Window::nativeEvent(const QByteArray &type, void *message, qintptr *result) {
  return (bar && bar->native(message, result)) || QMainWindow::nativeEvent(type, message, result);
}
// Search, Saved and the other windows keep a normal title bar in Selah's colors.
bool Window::eventFilter(QObject *o, QEvent *e) {
  // One press, one action. If a shortcut just used this key, holding it down does
  // nothing more, even when the shortcut moved you into a note or a search box.
  if (e->type() == QEvent::ShortcutOverride || e->type() == QEvent::KeyPress) {
    auto *k = static_cast<QKeyEvent *>(e);
    if (!k->isAutoRepeat()) {
      if (e->type() == QEvent::ShortcutOverride || k->key() != pressed) used = 0;
      pressed = k->key();
    } else if (used && k->key() == used && e->type() == QEvent::KeyPress) return true;
  } else if (e->type() == QEvent::KeyRelease) {
    auto *k = static_cast<QKeyEvent *>(e);
    if (!k->isAutoRepeat() && k->key() == used) used = 0;
  }
  if (e->type() == QEvent::Show && o->isWidgetType()) {
    auto *w = static_cast<QWidget *>(o);
    if (w->isWindow() && (w->windowType() == Qt::Dialog || w == this)) TitleBar::tint(w);
    if (w->isWindow() && (w->windowType() == Qt::Dialog || w->windowType() == Qt::Popup)) Theme::spread(w);
  }
  return QMainWindow::eventFilter(o, e);
}

void Window::setPage(int p) {
  p = qBound(0, p, 2);
  if (p != 1) { lastPage = p; study.setSetting("lastPage", QString::number(p)); }
  { QSignalBlocker quiet(tabs); tabs->setCurrentIndex(p); }
  pages->setCurrentIndex(p);
  study.setSetting("page", QString::number(p));
  for (auto *a : verseActions) a->setEnabled(p == 1);
  if (p == 1) reader->view->setFocus();
  else if (p == 2) { shelf->refresh(); shelf->focusBooks(); }
  else paper->focusText();
  updateStatus();
}

void Window::updateStatus() {
  const bool reading = pages->currentIndex() == 1;
  const GoldWord w = study.gold();
  resume->setEnabled(w.ok());
  resume->setToolTip(w.ok() ? "Go back to “" + w.word + "” in " + bible.label(w.ref) + " · " + w.edition + " (Shift+K).\nSelah opens to this word next time, in the same translation.\nPress K on it to clear it." : QString());
  if (reader->where().ok()) place->setText(bible.label(reader->where()) + " · " + bible.editions[reader->edition()].id + "  ");
  // When space is short, shorten Resume, then drop the place (the title shows it too).
  const QString full = w.ok() ? "Resume " + bible.label(w.ref) + " · " + w.edition : "Point at a word and press K to save your place";
  const int room = width() - smaller->parentWidget()->sizeHint().width() - 30 - QFontMetrics(statusBar()->font()).horizontalAdvance(statusBar()->currentMessage());
  const int here = reading ? place->sizeHint().width() : 0;
  resume->setText(full);
  resume->setAccessibleName(full);
  // The Hold E hint comes before the K hint, but never pushes out a place you saved.
  const int hint = reading && reader->offersModern() && statusBar()->currentMessage().isEmpty() ? modernHint->sizeHint().width() + 8 : 0;
  bool fits = resume->sizeHint().width() + here <= room;
  if (!fits && w.ok()) { resume->setText("Resume"); fits = resume->sizeHint().width() <= room; }
  if (!w.ok() && fits) fits = resume->sizeHint().width() + here + hint <= room;
  resume->setVisible((w.ok() || reading) && fits);
  place->setVisible(reading && here + (resume->isHidden() ? 0 : resume->sizeHint().width()) <= room);
  modernHint->setVisible(hint && hint + (place->isHidden() ? 0 : here) + (resume->isHidden() ? 0 : resume->sizeHint().width()) <= room);
  const QString page = reading ? reader->heading() + " · " + bible.editions[reader->edition()].id : tabs->tabText(pages->currentIndex());
  setWindowTitle(page + " · Selah");
}

void Window::jump() {
  const QString t = box->text().trimmed();
  if (t.isEmpty()) return;
  if (const Ref r = bible.reference(t, reader->where().b); r.ok()) { go(r); box->clear(); }
  else search(t);
}
void Window::go(const Ref &r, int edition) { reader->open(r, edition); setPage(1); }
void Window::search(const QString &q) {
  if (!searchWindow) {
    searchWindow = new SearchWindow(bible, study, this);
    connect(searchWindow, &SearchWindow::chosen, this, &Window::go);
  }
  searchWindow->open(q, reader->edition(), reader->where());
}
void Window::saved(int tab) {
  if (!savedWindow) {
    savedWindow = new SavedWindow(bible, study, this);
    connect(savedWindow, &SavedWindow::chosen, this, [this](const Ref &r) { go(r); });
  }
  savedWindow->open(tab, reader->edition());
}
void Window::size(int step) {
  const int was = reader->points();
  reader->setPoints(step ? was + step : 13);
  if (reader->points() == was) return;
  applyTheme();
  shelf->refresh();
  statusBar()->showMessage(QString("Font size %1").arg(reader->points()), 2000);
}

void Window::menus() {
  using Keys = QList<QKeySequence>;
  QMenuBar *menuRow = bar ? bar->menus : menuBar();
  const auto add = [this](QMenu *m, const QString &text, const Keys &keys, auto fn, bool verse = false) {
    auto *a = m->addAction(text);
    a->setShortcuts(keys);
    a->setAutoRepeat(false);
    connect(a, &QAction::triggered, this, [this] { used = pressed; });
    connect(a, &QAction::triggered, this, fn);
    if (verse) verseActions << a;
    return a;
  };
  auto *file = menuRow->addMenu("&File");
  add(file, "Save a study backup…", {}, [this] { exportBackup(); });
  add(file, "Bring in a study backup…", {}, [this] { importBackup(); });
  file->addSeparator();
  add(file, "Exit", {QKeySequence("Ctrl+Q")}, [this] { close(); });

  auto *verse = menuRow->addMenu("Ve&rse");
  add(verse, "Highlight", {QKeySequence("C"), QKeySequence("Alt+H")}, [this] { reader->toggleHighlight(); }, true);
  auto *colors = verse->addMenu("Highlight color");
  for (int i = 0; i < Study::colors.size(); i++) {
    const QString name = Study::colors[i];
    QPixmap pm(12, 12);
    pm.fill(Theme::now().highlight(name));
    add(colors, name, {QKeySequence(QString::number(i + 1))}, [this, name] { reader->highlight(name, false); }, true)->setIcon(QIcon(pm));
  }
  add(colors, "None", {QKeySequence("0")}, [this] { reader->highlight({}, false); }, true);
  add(verse, "Save my place at this word", {QKeySequence("K")}, [this] { reader->togglePlace(); }, true);
  add(verse, "Go to my place", {QKeySequence("Shift+K")}, [this] { if (study.gold().ok()) { setPage(1); reader->resumeGold(); } else statusBar()->showMessage("No place saved yet. Point at a word in the Bible reader and press K", 6000); });
  verse->addSeparator();
  add(verse, "Bookmark", {QKeySequence("M"), QKeySequence("Alt+B")}, [this] { reader->toggleBookmark(); }, true);
  add(verse, "Write a note", {QKeySequence("I"), QKeySequence("Alt+N")}, [this] { reader->editNote(); }, true);
  verse->addSeparator();
  add(verse, "Copy", {QKeySequence::Copy}, [this] { reader->copySelection(); }, true);
  add(verse, "Select all", {QKeySequence::SelectAll}, [this] { reader->view->selectAll(); }, true);
  verse->addSeparator();
  add(verse, "Mark as read", {QKeySequence("Ctrl+R")}, [this] { reader->markRead(); }, true);

  auto *goMenu = menuRow->addMenu("G&o");
  add(goMenu, "Go to a passage…", {QKeySequence("G"), QKeySequence("Alt+G"), QKeySequence("Ctrl+L")}, [this] { box->setFocus(); box->selectAll(); });
  add(goMenu, "Search the Bible…", {QKeySequence("/"), QKeySequence("Alt+S"), QKeySequence("Ctrl+Shift+F")}, [this] { search({}); });
  add(goMenu, "Find in this chapter…", {QKeySequence::Find}, [this] { reader->showFind(); }, true);
  add(goMenu, "Next match", {QKeySequence("N"), QKeySequence("F3")}, [this] { reader->findNext(1); }, true);
  add(goMenu, "Previous match", {QKeySequence("Shift+N"), QKeySequence("Shift+F3")}, [this] { reader->findNext(-1); }, true);
  goMenu->addSeparator();
  add(goMenu, "Previous", {QKeySequence("PgUp")}, [this] { reader->step(-1); }, true);
  add(goMenu, "Next", {QKeySequence("PgDown")}, [this] { reader->step(1); }, true);
  add(goMenu, "Recent passages…", {QKeySequence("Shift+H")}, [this] { showHistory(bible, study, this, [this](const Ref &r) { go(r); }); });
  goMenu->addSeparator();
  add(goMenu, "What Jesus promises", {QKeySequence("Ctrl+1")}, [this] { setPage(0); });
  add(goMenu, "Bible reader", {QKeySequence("Ctrl+2")}, [this] { setPage(1); });
  add(goMenu, "Bookshelf", {QKeySequence("Ctrl+3")}, [this] { setPage(2); });
  add(goMenu, "Next tab", {QKeySequence("Ctrl+Tab")}, [this] { setPage((pages->currentIndex() + 1) % 3); });
  add(goMenu, "Previous tab", {QKeySequence("Ctrl+Shift+Tab")}, [this] { setPage((pages->currentIndex() + 2) % 3); });
  add(goMenu, "Switch between reader and last page", {QKeySequence("B")}, [this] { setPage(pages->currentIndex() == 1 ? lastPage : 1); });

  auto *savedMenu = menuRow->addMenu("Save&d");
  const char *const keys[] = {"Ctrl+D", "Shift+M", "Shift+C", "Shift+I"};
  const char *const names[] = {"Everything", "Bookmarks", "Highlights", "Notes"};
  for (int i = 0; i < 4; i++) add(savedMenu, names[i], {QKeySequence(keys[i])}, [this, i] { saved(i); });

  auto *look = menuRow->addMenu("&View");
  add(look, "Study pane", {QKeySequence("U")}, [this] { reader->toggleStudy(!reader->studyShown()); }, true);
  look->addSeparator();
  add(look, "Bigger text", {QKeySequence::ZoomIn, QKeySequence("Ctrl+=")}, [this] { size(1); });
  add(look, "Smaller text", {QKeySequence::ZoomOut}, [this] { size(-1); });
  add(look, "Normal text", {QKeySequence("Ctrl+0")}, [this] { size(0); });
  look->addSeparator();
  auto *fonts = look->addMenu("Font");
  auto *fontGroup = new QActionGroup(this);
  const QPair<QString, QString> choices[] = {{"Tahoma, like Ripcord", "tahoma"}, {"Segoe UI", "segoe"}, {"Georgia for reading", "georgia"}};
  for (const auto &c : choices) {
    auto *a = add(fonts, c.first, {}, [this, id = c.second] { study.setSetting("font", id); applyTheme(); shelf->refresh(); });
    a->setCheckable(true);
    a->setChecked(study.setting("font", "tahoma") == c.second);
    fontGroup->addAction(a);
  }
  look->addSeparator();
  if (TitleBar::available()) {
    auto *a = add(look, "Slim title bar", {}, [this] {
      study.setSetting("titlebar", study.setting("titlebar", "1") == "1" ? "0" : "1");
      statusBar()->showMessage("Close Selah and open it again to see the change", 8000);
    });
    a->setCheckable(true);
    a->setChecked(bar);
  }
  add(look, "Full screen", {QKeySequence("F11")}, [this] { setWindowState(windowState() ^ Qt::WindowFullScreen); });

  auto *themeMenu = menuRow->addMenu("&Theme");
  themeMenu->setToolTipsVisible(true);
  auto *themeGroup = new QActionGroup(this);
  QString chosen = Theme::choices().first().id;
  for (const auto &c : Theme::choices()) if (c.id == study.setting("theme")) chosen = c.id;
  for (const auto &c : Theme::choices()) {
    auto *a = add(themeMenu, c.name, {}, [this, id = c.id] { study.setSetting("theme", id); applyTheme(); shelf->refresh(); });
    a->setToolTip(c.about);
    a->setIcon(Theme::swatch(c.id));
    a->setCheckable(true);
    a->setChecked(c.id == chosen);
    themeGroup->addAction(a);
  }

  auto *help = menuRow->addMenu("Hel&p");
  add(help, "Welcome and tips", {}, [this] { welcome(); });
  add(help, "Keyboard shortcuts", {QKeySequence("?"), QKeySequence("F1")}, [this] { showShortcuts(this); });
  add(help, "About Selah", {}, [this] { showAbout(bible, this); });
}

void Window::welcome() { (new Welcome(study, this))->open(); }

bool Window::exportBackup() {
  const QString path = QFileDialog::getSaveFileName(this, "Save a study backup", "Selah-study.json", "Study backup (*.json)");
  if (path.isEmpty()) return false;
  QSaveFile f(path);
  const QByteArray data = study.exportBackup();
  if (f.open(QIODevice::WriteOnly) && f.write(data) == data.size() && f.commit()) {
    statusBar()->showMessage("Study backup saved", 4000);
    return true;
  }
  QMessageBox::warning(this, "Selah", "Selah couldn’t save there. Try another folder.");
  return false;
}
void Window::importBackup() {
  const QString path = QFileDialog::getOpenFileName(this, "Bring in a study backup", {}, "Study backup (*.json)");
  if (path.isEmpty()) return;
  QFile f(path);
  QString error = "Selah couldn’t open that file.";
  if (f.size() > 256000000 || !f.open(QIODevice::ReadOnly) || !study.importBackup(f.readAll(), &error)) QMessageBox::warning(this, "Selah", error);
  else statusBar()->showMessage("Your notes, highlights and progress are here", 6000);
}
// Remember the ordinary size by itself. Qt's figure for it is a few pixels off
// while a window with its own title bar is maximized, and that adds up.
void Window::rememberSize() {
  if (isVisible() && !(windowState() & (Qt::WindowMaximized | Qt::WindowFullScreen | Qt::WindowMinimized))) normalSize = saveGeometry();
}
void Window::moveEvent(QMoveEvent *e) { QMainWindow::moveEvent(e); settle->start(); }
void Window::resizeEvent(QResizeEvent *e) { QMainWindow::resizeEvent(e); settle->start(); if (isVisible()) updateStatus(); }
void Window::closeEvent(QCloseEvent *e) {
  if (!study.allSaved()) study.retryNow();
  if (!study.allSaved()) {
    QMessageBox ask(QMessageBox::Warning, "Selah", "Selah couldn’t save your latest notes or highlights.", QMessageBox::NoButton, this);
    ask.setInformativeText("Save a backup file somewhere else first, such as a USB drive, or you’ll lose them.");
    auto *copy = ask.addButton("Save a backup file…", QMessageBox::AcceptRole);
    auto *lose = ask.addButton("Close without saving", QMessageBox::DestructiveRole);
    auto *stay = ask.addButton("Go back", QMessageBox::RejectRole);
    ask.setDefaultButton(copy);
    ask.setEscapeButton(stay);
    ask.exec();
    if (ask.clickedButton() == stay || (ask.clickedButton() != lose && !exportBackup())) { e->ignore(); return; }
  }
  rememberSize();
  study.setSetting("geometry", normalSize.toBase64());
  study.setSetting("maximized", isMaximized() ? "1" : "0");
  if (const Ref r = reader->where(); r.ok()) study.setSetting("place", QString::number(r.key()));
  QMainWindow::closeEvent(e);
}
