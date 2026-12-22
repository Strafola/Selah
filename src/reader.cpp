#include "reader.h"
#include "theme.h"
#include <QApplication>
#include <QClipboard>
#include <QComboBox>
#include <QDateTime>
#include <QFrame>
#include <QHBoxLayout>
#include <QKeyEvent>
#include <QLabel>
#include <QLineEdit>
#include <QMenu>
#include <QPlainTextEdit>
#include <QButtonGroup>
#include <QPushButton>
#include <QRadioButton>
#include <QScopedValueRollback>
#include <QScrollBar>
#include <QSplitter>
#include <QStyle>
#include <QTextBrowser>
#include <QTimer>
#include <QToolButton>
#include <QVBoxLayout>

namespace {
QFrame *line(QWidget *parent) {
  auto *f = new QFrame(parent);
  f->setFrameShape(QFrame::HLine);
  f->setFrameShadow(QFrame::Plain);
  f->setFixedHeight(1);
  f->setObjectName("rule");
  return f;
}
QHBoxLayout *row(QBoxLayout *into, int l = 8, int t = 4, int r = 8, int b = 4) {
  auto *h = new QHBoxLayout;
  h->setContentsMargins(l, t, r, b);
  h->setSpacing(4);
  into->addLayout(h);
  return h;
}
}

Reader::Reader(Bible &bi, Study &st, QWidget *parent) : QWidget(parent), bible(bi), study(st) {
  auto *outer = new QHBoxLayout(this);
  outer->setContentsMargins(0, 0, 0, 0);
  split = new QSplitter(this);
  split->setHandleWidth(1);
  split->setChildrenCollapsible(false);
  outer->addWidget(split);

  books = new BookList(bible, study);
  books->setMinimumWidth(120);
  chapters = new ChapterList(bible, study);
  chapters->setMinimumWidth(46);
  chapters->setMaximumWidth(80);
  split->addWidget(books);
  split->addWidget(chapters);

  auto *center = new QWidget;
  auto *col = new QVBoxLayout(center);
  col->setContentsMargins(0, 0, 0, 0);
  col->setSpacing(0);
  auto *top = row(col, 6, 4, 6, 4);
  auto *prev = new QToolButton, *next = new QToolButton;
  prev->setObjectName("back");
  next->setObjectName("forward");
  prev->setToolTip("Previous (Page Up)");
  next->setToolTip("Next (Page Down)");
  prev->setAccessibleName("Previous");
  next->setAccessibleName("Next");
  for (auto *x : {prev, next}) { x->setAutoRaise(true); top->addWidget(x); }
  title = new QLabel;
  title->setFont(Theme::ui(1.18, true));
  title->setContentsMargins(4, 0, 0, 0);
  top->addWidget(title, 1);
  editionBox = new QComboBox;
  otherBox = new QComboBox;
  editionBox->setToolTip("Choose a translation");
  otherBox->setToolTip("Read two translations side by side");
  editionBox->setAccessibleName("Translation");
  otherBox->setAccessibleName("Compare with");
  otherBox->addItem("Compare", -1);
  for (int i = 0; i < bible.editions.size(); i++) {
    const auto &e = bible.editions[i];
    for (auto *box : {editionBox, otherBox}) {
      box->addItem(e.id, i);
      box->setItemData(box->count() - 1, e.name, Qt::ToolTipRole);
    }
  }
  for (auto *box : {editionBox, otherBox}) { box->setMaxVisibleItems(14); box->setFocusPolicy(Qt::TabFocus); }
  top->addWidget(editionBox);
  top->addWidget(otherBox);
  studyBtn = new QToolButton;
  studyBtn->setObjectName("study");
  studyBtn->setAutoRaise(true);
  studyBtn->setCheckable(true);
  studyBtn->setToolTip("Commentary and notes (U)");
  studyBtn->setAccessibleName("Study");
  top->addWidget(studyBtn);
  col->addWidget(line(center));

  citeBar = new QFrame;
  auto *cb = new QHBoxLayout(citeBar);
  cb->setContentsMargins(8, 4, 8, 4);
  auto *back = new QPushButton("What Jesus promises");
  back->setObjectName("back");
  citeLabel = new QLabel;
  auto *whole = new QPushButton("Read the whole chapter");
  cb->addWidget(back);
  cb->addWidget(citeLabel, 1);
  cb->addWidget(whole);
  col->addWidget(citeBar);
  citeBar->hide();

  findBar = new QFrame;
  auto *fb = new QHBoxLayout(findBar);
  fb->setContentsMargins(8, 4, 8, 4);
  findBox = new QLineEdit;
  findBox->setPlaceholderText("Find in this chapter");
  findBox->setClearButtonEnabled(true);
  auto *findPrev = new QPushButton("Previous"), *findNextBtn = new QPushButton("Next"), *findClose = new QPushButton("Close");
  fb->addWidget(findBox, 1);
  fb->addWidget(findPrev);
  fb->addWidget(findNextBtn);
  fb->addWidget(findClose);
  col->addWidget(findBar);
  findBar->hide();

  view = new VerseView(bible, study);
  col->addWidget(view, 1);
  col->addWidget(line(center));

  auto *strip = row(col, 8, 5, 8, 5);
  wholeBtn = new QRadioButton("Whole chapter");
  sectionBtn = new QRadioButton("One section");
  wholeBtn->setAccessibleName("Whole chapter");
  sectionBtn->setAccessibleName("One section");
  for (auto *x : {wholeBtn, sectionBtn}) { strip->addWidget(x); strip->addSpacing(4); }
  strip->addStretch(1);
  progress = new QLabel;
  strip->addWidget(progress);
  strip->addSpacing(6);
  undoBtn = new QPushButton("Undo");
  readBtn = new QPushButton("Mark as read");
  nextBtn = new QPushButton;
  strip->addWidget(undoBtn);
  strip->addWidget(readBtn);
  strip->addWidget(nextBtn);
  center->setMinimumWidth(340);
  middle = new QSplitter(Qt::Vertical);
  middle->setHandleWidth(1);
  middle->setChildrenCollapsible(false);
  middle->addWidget(center);
  split->addWidget(middle);

  studyPane = new QWidget;
  studyPane->setMinimumWidth(200);
  auto *s = new QVBoxLayout(studyPane);
  s->setContentsMargins(10, 8, 10, 10);
  s->setSpacing(6);
  studyTitle = new QLabel;
  studyTitle->setFont(Theme::ui(1.1, true));
  s->addWidget(studyTitle);
  auto *who = new QHBoxLayout;
  comment = new QLabel("Commentary");
  comment->setObjectName("dim");
  authorBox = new QComboBox;
  authorBox->setAccessibleName("Commentary author");
  for (const auto &a : bible.authors) authorBox->addItem(a.name.section(' ', -1), a.id);
  for (int i = 0; i < bible.authors.size(); i++) authorBox->setItemData(i, bible.authors[i].name + ", " + bible.authors[i].description, Qt::ToolTipRole);
  who->addWidget(comment, 1);
  who->addWidget(authorBox);
  s->addLayout(who);
  commentText = new QTextBrowser;
  commentText->setOpenLinks(false);
  commentText->document()->setDocumentMargin(8);
  commentText->setMinimumHeight(48);
  s->addWidget(commentText, 3);
  auto *noteLabel = new QLabel("Your note");
  noteLabel->setObjectName("dim");
  s->addWidget(noteLabel);
  note = new QPlainTextEdit;
  note->setPlaceholderText("Write a note. Selah saves it as you type.");
  note->setTabChangesFocus(true);
  note->setMinimumHeight(56);
  noteLabel->setBuddy(note);
  s->addWidget(note, 1);
  split->addWidget(studyPane);
  split->setStretchFactor(0, 0);
  split->setStretchFactor(1, 0);
  split->setStretchFactor(2, 1);
  split->setStretchFactor(3, 0);
  middle->setStretchFactor(0, 1);

  modern = new QLabel(view);
  modern->setObjectName("card");
  modern->setWordWrap(true);
  modern->setFrameShape(QFrame::Box);
  modern->setAutoFillBackground(true);
  modern->setMargin(12);
  modern->hide();
  // A key release can go to another window when the reader loses focus.
  connect(qApp, &QApplication::focusChanged, this, [this](QWidget *from, QWidget *) {
    if (from == view) modern->hide();
  });

  connect(books, &BookList::chosen, this, [this](int n) { openBook(n); books->byKey ? chapters->setFocus() : view->setFocus(); });
  connect(chapters, &ChapterList::chosen, this, [this](int n) { open(study.firstUnread(b, n).ok() ? study.firstUnread(b, n) : Ref{b, n, 1}); view->setFocus(); });
  connect(view, &VerseView::widthChanged, this, &Reader::updateStrip, Qt::QueuedConnection);
  connect(view, &VerseView::stepped, this, &Reader::step);
  connect(books, &BookList::sideways, this, [this](int d) { if (d > 0) chapters->setFocus(); });
  connect(chapters, &ChapterList::sideways, this, [this](int d) { d > 0 ? view->setFocus() : books->isVisible() ? books->setFocus() : void(); });
  connect(prev, &QToolButton::clicked, this, [this] { step(-1); });
  connect(next, &QToolButton::clicked, this, [this] { step(1); });
  connect(editionBox, &QComboBox::activated, this, [this](int i) { setEdition(editionBox->itemData(i).toInt()); view->setFocus(); });
  connect(otherBox, &QComboBox::activated, this, [this](int i) { setCompare(otherBox->itemData(i).toInt()); view->setFocus(); });
  connect(studyBtn, &QToolButton::clicked, this, &Reader::toggleStudy);
  connect(back, &QPushButton::clicked, this, &Reader::backRequested);
  connect(whole, &QPushButton::clicked, wholeBtn, &QRadioButton::click);
  connect(wholeBtn, &QRadioButton::clicked, this, [this] { study.setSetting("unit", "chapter"); load(view->current()); });
  connect(sectionBtn, &QRadioButton::clicked, this, [this] { study.setSetting("unit", "section"); load(view->current()); });
  connect(readBtn, &QPushButton::clicked, this, &Reader::markRead);
  connect(undoBtn, &QPushButton::clicked, this, [this] {
    study.unmarkRead(undo.b, undo.c, undo.verses);
    if (const GoldWord w = undoGold; w.ok()) study.setGold(w);
    undo = {};
    updateStrip();
    view->setFocus();
  });
  connect(nextBtn, &QPushButton::clicked, this, [this] { open(study.nextUnread(b, c, shown.last)); view->setFocus(); });
  connect(view, &VerseView::currentChanged, this, [this] { updateStudy(); emit moved(); });
  connect(view, &VerseView::penClicked, this, [this] { toggleHighlight(); });
  connect(view, &VerseView::menuRequested, this, &Reader::verseMenu);
  connect(authorBox, &QComboBox::activated, this, [this] { study.setSetting("author", authorBox->currentData().toString()); updateStudy(); });
  // Undo brings the old place back only if you haven’t chosen or cleared one since.
  connect(&study, &Study::goldChanged, this, [this] { undoGold = {}; });
  connect(note, &QPlainTextEdit::textChanged, this, &Reader::saveNote);
  connect(&study, &Study::marksChanged, this, [this] {
    // An import can change the active verse even when this editor has focus.
    if (!savingNote) updateStudy();
  });
  connect(&study, &Study::progressChanged, this, &Reader::updateStrip);
  connect(findBox, &QLineEdit::textChanged, this, [this](const QString &t) { find = t; view->setFind(t); });
  connect(findBox, &QLineEdit::returnPressed, this, [this] { findNext(1); });
  connect(findNextBtn, &QPushButton::clicked, this, [this] { findNext(1); });
  connect(findPrev, &QPushButton::clicked, this, [this] { findNext(-1); });
  connect(findClose, &QPushButton::clicked, this, [this] { findBar->hide(); findBox->clear(); view->setFocus(); });
  retheme();
}

void Reader::retheme() {
  for (auto *x : findChildren<QAbstractButton *>())
    if (!x->objectName().isEmpty() && QStringList{"back", "forward", "study"}.contains(x->objectName())) x->setIcon(Theme::icon(x->objectName()));
  title->setFont(Theme::ui(1.18, true));
  QPalette p = QApplication::palette();
  p.setColor(QPalette::WindowText, Theme::now().heading);
  title->setPalette(p);
  Theme::primary(readBtn);
  Theme::primary(nextBtn);
  const QFontMetrics fm(Theme::ui());
  books->setMinimumWidth(fm.horizontalAdvance("Song of Solomon") + 62);
  chapters->setMinimumWidth(fm.horizontalAdvance("150") + 40);
  chapters->setMaximumWidth(chapters->minimumWidth() + 24);
  view->setPoints(points());
  dressStudy();
}

void Reader::restore() {
  main = qMax(0, bible.editionIndex(study.setting("edition", "AKJV")));
  other = bible.editionIndex(study.setting("compare"));
  view->setPoints(points());
  authorBox->setCurrentIndex(qMax(0, authorBox->findData(study.setting("author"))));
  if (!split->restoreState(QByteArray::fromBase64(study.setting("split").toUtf8()))) split->setSizes({158, 52, 640, 290});
  connect(split, &QSplitter::splitterMoved, this, [this] { updateStrip(); if (!narrow) study.setSetting("split", split->saveState().toBase64()); });
  placeStudy();
  const Ref last = Ref::fromKey(study.setting("place").toInt());
  if (study.gold().ok()) resumeGold();
  else open(bible.valid(last) && last.v ? last : Ref{43, 1, 1});
}

QString Reader::heading() const {
  return shown.first == 1 && shown.last == bible.length(b, c) ? bible.label(Ref{b, c, 0}) : bible.label(shown);
}

void Reader::open(const Ref &ref, int e) {
  if (!bible.valid(ref) || !ref.ok()) return;
  if (e >= 0 && e != main) { main = e; study.setSetting("edition", bible.editions[e].id); }
  const bool newChapter = ref.b != b || ref.c != c;
  b = ref.b;
  c = ref.c;
  if (newChapter) undo = {}, undoGold = {};
  int v = ref.v;
  if (!v) { const Ref u = study.firstUnread(b, c); v = u.ok() ? u.v : 1; }
  load(v);
}
void Reader::openBook(int book) {
  const Ref u = study.firstUnread(book);
  open(u.ok() ? u : Ref{book, 1, 1});
}
bool Reader::offersModern() const { return other < 0 && bible.editions[main].id != "BSB"; }
void Reader::openCitation(const Range &r) {
  b = r.b;
  c = r.c;
  undo = {};
  undoGold = {};
  cited = true;
  show(r, r.first);
}
void Reader::load(int verse) {
  cited = false;
  const bool section = study.setting("unit", "chapter") == "section";
  Range r = section ? bible.section(b, c, verse) : Range{b, c, 1, bible.length(b, c)};
  r.last = qMax(r.last, qMin(verse, bible.limit(b, c)));
  show(r, verse);
}
void Reader::show(const Range &r, int verse) {
  modern->hide();
  shown = r;
  if (other == main) other = -1;
  view->show(r, {bible.editions[main].id, bible.chapter(main, b, c)},
    other >= 0 ? VerseView::Column{bible.editions[other].id, bible.chapter(other, b, c)} : VerseView::Column{}, verse);
  title->setText(heading());
  books->setBook(b);
  chapters->setChapter(b, c);
  editionBox->setCurrentIndex(editionBox->findData(main));
  otherBox->setCurrentIndex(qMax(0, otherBox->findData(other)));
  citeBar->setVisible(cited);
  citeLabel->setText("Showing " + bible.label(r));
  study.visit({b, c, view->current()});
  updateStrip();
  updateStudy();
  emit moved();
}
void Reader::step(int d) {
  if (!cited && study.setting("unit") == "section") {
    if (d > 0 && shown.last < bible.length(b, c)) return load(shown.last + 1);
    if (d < 0 && shown.first > 1) return load(bible.section(b, c, shown.first - 1).first);
    const Ref r = bible.adjacent(b, c, d);
    if (r.ok()) open({r.b, r.c, d > 0 ? 1 : bible.section(r.b, r.c, bible.length(r.b, r.c)).first});
  } else if (const Ref r = bible.adjacent(b, c, d); r.ok()) open({r.b, r.c, 1});
}
void Reader::setEdition(int e) {
  if (e < 0) return;
  if (e == other) other = main;    // swap sides
  main = e;
  study.setSetting("edition", bible.editions[e].id);
  study.setSetting("compare", other >= 0 ? bible.editions[other].id : QString());
  show(shown, view->current());
}
void Reader::setCompare(int e) {
  other = e == main ? -1 : e;
  study.setSetting("compare", other >= 0 ? bible.editions[other].id : QString());
  show(shown, view->current());
}
void Reader::resumeGold() {
  const GoldWord w = study.gold();
  if (w.ok()) open(w.ref, bible.editionIndex(w.edition));
}

void Reader::updateStrip() {
  if (!b) return;
  const bool section = study.setting("unit") == "section";
  // A linked passage is neither, so clear both.
  for (auto *x : {wholeBtn, sectionBtn}) { x->setAutoExclusive(false); x->setChecked(!cited && section == (x == sectionBtn)); x->setAutoExclusive(true); }
  const int total = bible.length(b, c);
  const auto read = study.read(b, c);
  progress->setText(QString(width() < 720 ? "%1 / %2" : "%1 of %2 verses read").arg(read.size()).arg(total));
  bool all = true;
  for (int v = shown.first; v <= qMin(shown.last, total); v++) all &= read.contains(v);
  readBtn->setVisible(!all);
  undoBtn->setVisible(!undo.verses.isEmpty());
  nextBtn->setVisible(all);
  if (all) {
    const Ref n = study.nextUnread(b, c, shown.last);
    nextBtn->setText(n.ok() ? "Next: " + bible.label(n.v == 1 ? Ref{n.b, n.c, 0} : n) : "You’ve read the whole Bible");
    nextBtn->setEnabled(n.ok());
  }
  // In a narrow window or with big text, shorten the count, then the two choices.
  wholeBtn->setText("Whole chapter");
  sectionBtn->setText("One section");
  int need = 90;
  for (QWidget *x : std::initializer_list<QWidget *>{wholeBtn, sectionBtn, all ? nextBtn : readBtn}) need += x->sizeHint().width() + 4;
  if (!undo.verses.isEmpty()) need += undoBtn->sizeHint().width() + 4;
  if (need + progress->sizeHint().width() > view->width()) progress->setText(QString("%1 / %2").arg(read.size()).arg(total));
  progress->setVisible(need + progress->sizeHint().width() <= view->width());
  if (need > view->width()) { wholeBtn->setText("Chapter"); sectionBtn->setText("Section"); }
}
void Reader::markRead() {
  // Ctrl+R can still be pressed when the button has switched to Next.
  // Keep the previous Undo and any newly saved place intact.
  if (readBtn->isHidden()) return;
  undo = {b, c, study.markRead({b, c, shown.first, qMin(shown.last, bible.length(b, c))})};
  const GoldWord w = study.gold();
  undoGold = {};
  if (w.ok() && w.ref.b == b && w.ref.c == c && w.ref.v >= shown.first && w.ref.v <= shown.last) {
    study.setGold({});
    undoGold = w;
  }
  updateStrip();
  // Next appears where Mark as read was. Wait a moment so a double-click can't press both.
  nextBtn->setEnabled(false);
  QTimer::singleShot(600, this, [this] { updateStrip(); });
  view->setFocus();
}

void Reader::updateStudy() {
  if (!b || !view->current()) return;
  const Ref r = where();
  studyTitle->setText(bible.label(r));
  const QString mine = study.mark(r).note;
  if (!(noteRef == r) || note->toPlainText() != mine) {
    noteRef = r;
    QSignalBlocker quiet(note);
    note->setPlainText(mine);
  }
  if (!studyShown()) return;
  const int author = qMax(0, authorBox->currentIndex());
  const auto list = bible.comments(author, b, c);
  const Comment *e = Bible::commentFor(list, r.v);
  const Theme &t = Theme::now();
  QString html;
  if (!e) html = "<p style='color:" + t.dim.name() + "'>" + (bible.authors[author].id == "burkitt" && b < 40 ? "Burkitt covers the New Testament." : "No entry for this verse.") + "</p>";
  else {
    const QString about = e->first == 0 ? "On the whole chapter" : bible.label(Range{b, c, e->first, e->last});
    html = "<p style='color:" + t.dim.name() + ";margin-bottom:6px'>" + about + "</p>";
    for (const auto &para : e->text.split('\n', Qt::SkipEmptyParts)) html += "<p style='margin:0 0 10px 0;line-height:140%'>" + para.toHtmlEscaped() + "</p>";
  }
  if (commentText->property("html").toString() != html) { commentText->setProperty("html", html); commentText->setHtml(html); }
}
void Reader::saveNote() {
  if (!noteRef.ok()) return;
  Mark m = study.mark(noteRef);
  const QString text = note->toPlainText();
  m.note = text.trimmed().isEmpty() ? QString() : text;
  const QScopedValueRollback<bool> writing(savingNote, true);
  study.setMark(noteRef, m);
}
void Reader::toggleStudy(bool on) {
  // In a narrow window this opens it for now, without changing your usual layout.
  if (narrow) narrowStudy = on;
  else study.setSetting("study", on ? "1" : "0");
  placeStudy();
}
// Wide: beside the text. Narrow: under it, so the note box is never out of reach.
void Reader::placeStudy() {
  const bool on = narrow ? narrowStudy : study.setting("study", "1") == "1";
  const bool hadFocus = note->hasFocus();
  QWidget *const was = studyPane->parentWidget();
  if (narrow && was != middle) {
    middle->addWidget(studyPane);
    middle->setStretchFactor(1, 0);
    middle->setSizes({middle->height() * 3 / 5, middle->height() * 2 / 5});
  } else if (!narrow && was != split) {
    split->addWidget(studyPane);
    split->setStretchFactor(3, 0);
    if (!split->restoreState(QByteArray::fromBase64(study.setting("split").toUtf8()))) split->setSizes({158, 52, 640, 290});
  }
  studyPane->setVisible(on);
  studyBtn->setChecked(on);
  if (hadFocus && on) note->setFocus();
  if (studyPane->parentWidget() != was) dressStudy();    // moving it drops its font and colors
  else updateStudy();
}
void Reader::dressStudy() {
  Theme::spread(studyPane);
  studyTitle->setFont(Theme::ui(1.1, true));
  QPalette p = QApplication::palette();
  p.setColor(QPalette::WindowText, Theme::now().heading);
  studyTitle->setPalette(p);
  commentText->setFont(Theme::reading(qMax(8, points() - 2)));
  commentText->setProperty("html", QVariant());
  updateStudy();
}
bool Reader::studyShown() const { return studyBtn->isChecked(); }
void Reader::editNote() {
  view->setCurrent(view->target());
  if (!studyShown()) {
    toggleStudy(true);
    // The note pane takes space from the page. Keep the chosen verse in
    // sight after Qt has applied the new splitter sizes.
    QTimer::singleShot(0, this, [this] {
      if (note->hasFocus()) view->setCurrent(view->current(), true);
    });
  }
  note->setFocus();
  note->moveCursor(QTextCursor::End);
}

// Your place: one gold word that Selah opens to next time.
void Reader::togglePlace() {
  const GoldWord w = view->wordHere(), old = study.gold();
  if (!w.ok()) return;
  if (old.ok() && old.ref == w.ref && old.edition == w.edition && old.at == w.at) {
    study.setGold({});
    emit message("Place cleared. Selah will open where you stop reading");
    return;
  }
  study.setGold(w);
  emit message("Place saved at “" + w.word + "” in " + bible.label(w.ref) + ". Selah opens here next time. Press K on it again to clear it");
}

void Reader::toggleBookmark() {
  const Ref r = targetRef();
  Mark m = study.mark(r);
  m.bookmark = !m.bookmark;
  study.setMark(r, m);
  emit message((m.bookmark ? "Bookmarked " : "Bookmark removed from ") + bible.label(r));
}
void Reader::highlight(const QString &color, bool toggle) {
  const Ref r = targetRef();
  Mark m = study.mark(r);
  m.highlight = toggle && !m.highlight.isEmpty() ? QString() : color;
  study.setMark(r, m);
  if (!color.isEmpty()) study.setSetting("pen", color);
  emit message(m.highlight.isEmpty() ? "Highlight removed from " + bible.label(r) : bible.label(r) + " highlighted");
}
void Reader::toggleHighlight() { highlight(study.setting("pen", "Yellow"), true); }

QString Reader::citation(int v, int e) {
  const QString text = bible.verse(e, {b, c, v});
  return bible.label(Ref{b, c, v}) + " (" + bible.editions[e].id + ")" + (text.isEmpty() ? QString() : "\n" + text);
}
void Reader::copyVerse() { copyVerse(view->target(), editionAt(view->targetColumn())); }
void Reader::copyVerse(int v, int e) {
  QApplication::clipboard()->setText(citation(v, e));
  emit message("Copied " + bible.label(Ref{b, c, v}) + " · " + bible.editions[e].id);
}
void Reader::copySelection() {
  const QString s = view->selectedText();
  if (s.isEmpty()) return copyVerse();
  QApplication::clipboard()->setText(s);
  emit message("Copied");
}

void Reader::verseMenu(int v, int column, const QPoint &pos) {
  view->setCurrent(v, false, false);      // keep the page still, so the word you clicked stays put
  const Ref r{b, c, v};
  Mark m = study.mark(r);
  QMenu menu;
  if (!view->selectedText().isEmpty()) menu.addAction("Copy selected words", this, &Reader::copySelection);
  const int e = editionAt(column);
  menu.addAction(other >= 0 ? "Copy verse (" + bible.editions[e].id + ")" : "Copy verse", this, [this, v, e] { copyVerse(v, e); });
  menu.addSeparator();
  const GoldWord here = view->wordHere();
  if (here.ok()) menu.addAction("Save my place at “" + here.word + "”\tK", this, [this, here] {
    study.setGold(here);
    emit message("Place saved at “" + here.word + "” in " + bible.label(here.ref) + ". Selah opens here next time");
  });
  if (study.gold().ok()) menu.addAction("Clear my place", this, [this] { study.setGold({}); });
  menu.addSeparator();
  menu.addAction(m.bookmark ? "Remove bookmark" : "Bookmark", this, [this, r, m]() mutable { m.bookmark = !m.bookmark; study.setMark(r, m); });
  auto *colors = menu.addMenu("Highlight");
  for (const auto &name : Study::colors) {
    QPixmap pm(12, 12);
    pm.fill(Theme::now().highlight(name));
    auto *a = colors->addAction(QIcon(pm), name, this, [this, r, m, name]() mutable { m.highlight = name; study.setMark(r, m); study.setSetting("pen", name); });
    a->setCheckable(true);
    a->setChecked(m.highlight == name);
  }
  if (!m.highlight.isEmpty()) menu.addAction("Remove highlight", this, [this, r, m]() mutable { m.highlight.clear(); study.setMark(r, m); });
  menu.addAction(m.note.isEmpty() ? "Write a note" : "Edit note", this, &Reader::editNote);
  menu.exec(pos);
}

void Reader::showFind() { findBar->show(); findBox->setFocus(); findBox->selectAll(); }
void Reader::findNext(int d) {
  const Matcher m(find);
  if (m.isEmpty()) return;
  const auto verses = bible.chapter(main, b, c);
  const int n = shown.last - shown.first + 1;
  for (int i = 1; i <= n; i++) {
    const int v = shown.first + ((view->current() - shown.first + d * i) % n + n) % n;
    if (m.test(verses.value(v - 1))) { view->setCurrent(v, true); return; }
  }
  emit message("No matches in " + heading());
}

int Reader::points() const { return qBound(9, study.setting("points", "13").toInt(), 28); }
void Reader::setPoints(int p) {
  study.setSetting("points", QString::number(qBound(9, p, 28)));
}

void Reader::keyPressEvent(QKeyEvent *e) {
  if (e->modifiers() == Qt::NoModifier && e->key() == Qt::Key_E) {
    // Hold E to see the verse in modern English.
    if (e->isAutoRepeat() || !view->hasFocus()) return;
    const Ref r = targetRef();
    const QString text = bible.verse(bible.editionIndex("BSB"), r);
    modern->setText("<b>" + bible.label(r) + " in modern English (BSB)</b><br>" + (text.isEmpty() ? "The BSB has no separate verse here." : text.toHtmlEscaped()));
    modern->setFont(Theme::reading(points()));
    const int w = qMin(620, view->width() - 40);
    modern->setFixedWidth(w);
    modern->adjustSize();
    modern->move((view->width() - w) / 2, view->height() - modern->height() - 14);
    modern->show();
    heldE.start();
    modern->raise();
    return;
  }
  if (e->modifiers() == Qt::NoModifier && e->key() == Qt::Key_Y && !e->isAutoRepeat()) {
    const qint64 now = QDateTime::currentMSecsSinceEpoch();
    const Ref ref = targetRef();
    const int at = editionAt(view->targetColumn());
    if (now - lastY < 750 && lastYRef == ref && lastYEdition == at) { copyVerse(ref.v, at); lastY = 0; }
    else { lastY = now; lastYRef = ref; lastYEdition = at; }
    return;
  }
  if (e->key() == Qt::Key_Escape && findBar->isVisible()) { findBar->hide(); findBox->clear(); view->setFocus(); return; }
  QWidget::keyPressEvent(e);
}
void Reader::keyReleaseEvent(QKeyEvent *e) {
  if (e->key() == Qt::Key_E && !e->isAutoRepeat() && modern->isVisible()) {
    modern->hide();
    if (heldE.elapsed() < 350) emit message("Keep E held down to read this verse in a modern translation");
  }
  QWidget::keyReleaseEvent(e);
}
void Reader::resizeEvent(QResizeEvent *e) {
  QWidget::resizeEvent(e);
  const bool wasNarrow = std::exchange(narrow, width() < 860);
  if (narrow != wasNarrow) {
    narrowStudy = narrow && note->hasFocus();     // don't take away a note you're writing
    placeStudy();
  }
  books->setVisible(width() >= 640);
  updateStrip();
}
