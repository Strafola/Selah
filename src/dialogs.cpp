#include "dialogs.h"
#include "paper.h"
#include "theme.h"
#include <QComboBox>
#include <QDialogButtonBox>
#include <QElapsedTimer>
#include <QHBoxLayout>
#include <QKeyEvent>
#include <QLabel>
#include <QLineEdit>
#include <QListWidget>
#include <QPlainTextEdit>
#include <QPushButton>
#include <QScrollBar>
#include <QShortcut>
#include <QTabBar>
#include <QTimer>
#include <QVBoxLayout>

namespace {
QVBoxLayout *column(QWidget *w, int margin = 10) {
  auto *v = new QVBoxLayout(w);
  v->setContentsMargins(margin, margin, margin, margin);
  v->setSpacing(8);
  return v;
}
QString css() { return "a{color:" + Theme::now().link.name() + ";text-decoration:none}"; }
QString heading(const QString &s, int points) {
  return "<p style='margin:26px 0 8px 0;font-size:" + QString::number(points) + "pt;color:" + Theme::now().heading.name() + "'>" + s.toHtmlEscaped() + "</p>";
}
QString para(const QString &s) { return "<p style='margin:0 0 14px 0;line-height:148%'>" + s + "</p>"; }
}

// ---- Search ----
SearchWindow::SearchWindow(Bible &b, Study &s, QWidget *parent) : QDialog(parent), bible(b), study(s) {
  setWindowTitle("Search the Bible");
  resize(560, 620);
  auto *v = column(this);
  box = new QLineEdit;
  box->setPlaceholderText("Try: living water. Use quotes for an exact phrase: \"the good shepherd\"");
  box->setClearButtonEnabled(true);
  v->addWidget(box);
  auto *h = new QHBoxLayout;
  scope = new QComboBox;
  scope->setAccessibleName("Where to look");
  edition = new QComboBox;
  edition->setAccessibleName("Translation");
  for (const auto &e : bible.editions) edition->addItem(e.id);
  count = new QLabel;
  count->setObjectName("dim");
  h->addWidget(scope);
  h->addWidget(edition);
  h->addWidget(count, 1, Qt::AlignRight);
  v->addLayout(h);
  list = new PassageList;
  v->addWidget(list, 1);
  auto *wait = new QTimer(this);
  wait->setSingleShot(true);
  wait->setInterval(140);
  connect(wait, &QTimer::timeout, this, &SearchWindow::run);
  connect(box, &QLineEdit::textEdited, wait, qOverload<>(&QTimer::start));
  connect(box, &QLineEdit::textChanged, this, [this](const QString &t) { if (t.isEmpty()) run(); });
  connect(box, &QLineEdit::returnPressed, this, [this, wait] {
    if (wait->isActive()) { wait->stop(); run(); }
    if (auto *i = list->selected()) emit chosen(i->ref, edition->currentIndex());
  });
  connect(scope, &QComboBox::activated, this, &SearchWindow::run);
  connect(edition, &QComboBox::activated, this, &SearchWindow::run);
  connect(list, &PassageList::opened, this, [this](const PassageItem &i) { emit chosen(i.ref, edition->currentIndex()); });
  connect(list, &QListView::clicked, this, [this] { if (auto *i = list->selected()) emit chosen(i->ref, edition->currentIndex()); });
  auto *down = new QShortcut(QKeySequence(Qt::Key_Down), box, nullptr, nullptr, Qt::WidgetShortcut);
  connect(down, &QShortcut::activated, list, [this] { list->setFocus(); });
}
void SearchWindow::open(const QString &q, int e, const Ref &w) {
  where = w;
  const int old = scope->currentIndex();
  scope->clear();
  scope->addItem("Whole Bible", int(Bible::Everything));
  scope->addItem("Old Testament", int(Bible::OldTestament));
  scope->addItem("New Testament", int(Bible::NewTestament));
  scope->addItem("Currently selected book", w.b);
  scope->setItemData(3, bible.books[w.b - 1], Qt::ToolTipRole);
  scope->setCurrentIndex(qMax(0, old));
  edition->setCurrentIndex(e);
  if (!q.isEmpty()) box->setText(q);
  show();
  raise();
  activateWindow();
  box->setFocus();
  box->selectAll();
  run();
}
void SearchWindow::run() {
  const QString q = box->text().trimmed();
  QList<PassageItem> items;
  if (q.size() >= 2) {
    const Matcher m(q);
    for (const auto &hit : bible.search(edition->currentIndex(), q, scope->currentData().toInt()))
      items << PassageItem{bible.label(hit.ref), {}, hit.text, {}, m.spans(hit.text), hit.ref, {}};
  }
  count->setText(q.size() < 2 ? QString() : items.size() == 1 ? "1 verse" : QString("%L1 verses").arg(items.size()));
  list->emptyText = q.size() < 2 ? "Type a word or two to search." : "No verses match. Try fewer words or another translation.";
  list->setItems(items);
  if (!items.isEmpty()) list->setCurrentIndex(list->model()->index(0, 0));
}

// ---- Saved ----
SavedWindow::SavedWindow(Bible &b, Study &s, QWidget *parent) : QDialog(parent), bible(b), study(s) {
  setWindowTitle("Saved");
  resize(560, 600);
  auto *v = column(this);
  tabs = new QTabBar;
  for (const auto *t : {"All", "Bookmarks", "Highlights", "Notes"}) tabs->addTab(t);
  tabs->setExpanding(false);
  tabs->setDrawBase(false);
  v->addWidget(tabs);
  filter = new QLineEdit;
  filter->setPlaceholderText("Find a verse or note");
  filter->setClearButtonEnabled(true);
  v->addWidget(filter);
  list = new PassageList;
  v->addWidget(list, 1);
  auto *h = new QHBoxLayout;
  undoBtn = new QPushButton("Undo");
  removeBtn = new QPushButton("Remove");
  openBtn = new QPushButton("Open");
  for (auto *x : {undoBtn, removeBtn, openBtn}) x->setAutoDefault(false);
  h->addWidget(undoBtn);
  h->addStretch(1);
  h->addWidget(removeBtn);
  h->addWidget(openBtn);
  v->addLayout(h);
  connect(tabs, &QTabBar::currentChanged, this, &SavedWindow::refresh);
  connect(filter, &QLineEdit::textChanged, this, &SavedWindow::refresh);
  connect(&study, &Study::marksChanged, this, [this] { if (isVisible()) refresh(); });
  connect(list, &PassageList::opened, this, [this](const PassageItem &i) { emit chosen(i.ref); });
  connect(openBtn, &QPushButton::clicked, this, [this] { if (auto *i = list->selected()) emit chosen(i->ref); });
  connect(removeBtn, &QPushButton::clicked, this, &SavedWindow::removeSelected);
  connect(undoBtn, &QPushButton::clicked, this, [this] { if (auto f = std::exchange(undo, nullptr)) { f(); refresh(); } });
  // Holding Delete removes one item, not the whole list.
  (new QShortcut(QKeySequence::Delete, list, this, &SavedWindow::removeSelected, Qt::WidgetShortcut))->setAutoRepeat(false);
}
void SavedWindow::open(int tab, int e) {
  edition = e;
  undo = nullptr;
  tabs->setCurrentIndex(tab);
  refresh();
  show();
  raise();
  activateWindow();
  list->setFocus();
}
void SavedWindow::refresh() {
  QList<PassageItem> items;
  const int tab = tabs->currentIndex();
  const QString term = filter->text().trimmed();
  const auto add = [&](PassageItem i) {
    if (term.isEmpty() || (i.title + ' ' + i.tag + ' ' + i.text).contains(term, Qt::CaseInsensitive)) items << i;
  };
  const auto &marks = study.allMarks();
  for (auto it = marks.begin(); it != marks.end(); ++it) {
    const Ref r = Ref::fromKey(it.key());
    if (it->bookmark && (tab == 0 || tab == 1)) add({bible.label(r), "Bookmark", bible.verse(edition, r), {}, {}, r, QVariantList{"bookmark"}});
    if (!it->highlight.isEmpty() && (tab == 0 || tab == 2)) add({bible.label(r), it->highlight, bible.verse(edition, r), Theme::now().highlight(it->highlight), {}, r, QVariantList{"highlight"}});
    if (!it->note.isEmpty() && (tab == 0 || tab == 3)) add({bible.label(r), "Note", it->note.simplified(), {}, {}, r, QVariantList{"note"}});
  }
  list->emptyText = term.isEmpty() ? "Nothing saved here yet." : "No matches.";
  list->setItems(items);
  undoBtn->setVisible(bool(undo));
  removeBtn->setEnabled(!items.isEmpty());
  openBtn->setEnabled(!items.isEmpty());
}
void SavedWindow::removeSelected() {
  const auto *i = list->selected();
  if (!i) return;
  const auto d = i->data.toList();
  const QString kind = d[0].toString();
  const Ref r = i->ref;
  Mark m = study.mark(r);
  const Mark old = m;
  if (kind == "bookmark") m.bookmark = false;
  else if (kind == "highlight") m.highlight.clear();
  else m.note.clear();
  undo = [this, r, old, kind] {
    // Bring it back beside anything you have made since, not over it.
    Mark now = study.mark(r);
    if (kind == "bookmark") now.bookmark = true;
    else if (kind == "highlight") { if (now.highlight.isEmpty()) now.highlight = old.highlight; }
    else now.note = now.note.isEmpty() ? old.note : now.note + "\n\n" + old.note;
    study.setMark(r, now);
  };
  study.setMark(r, m);
  refresh();
}

// ---- Learn to pray ----
PrayWindow::PrayWindow(Bible &bible, int e, int points, QWidget *parent) : QDialog(parent) {
  setAttribute(Qt::WA_DeleteOnClose);
  setWindowTitle("Learn to pray");
  resize(640, 700);
  auto *v = column(this, 0);
  auto *page = new Page;
  page->maximumText = 560;
  v->addWidget(page);
  const QString id = bible.editions[e].id;
  QString h = para("Find a quiet moment to speak to your Heavenly Father from your heart. He already knows what you need. You can begin with the prayer Jesus taught his disciples.");
  h += heading("The Lord’s Prayer · Matthew 6:9–13 · " + id, points) + para(passageHtml(bible, e, {40, 6, 9, 13}));
  h += heading("Pray in your own words", points);
  h += para("Begin with “Our Father.” Tell him what you love about him. Ask for his will to be done in one situation you face today.");
  h += para("Name what you need. Ask for forgiveness, and bring to God the name of someone you struggle to forgive. Ask him to lead you away from temptation.");
  h += para("If words are hard to find, pause. Ask the Holy Spirit to help you pray. You can speak simply and leave room for silence.");
  h += heading("A prayer before reading", points);
  h += para("<i>Father, thank you for drawing me to your Word. Please give me wisdom. By your Holy Spirit, help me understand what Jesus taught, remember it, and live it today. Draw me closer to you. In Jesus’ name, amen.</i>");
  h += heading("Read and return to these passages", points);
  h += para("If you feel a hunger for God’s Word, thank the Holy Spirit for drawing you to it. Read Philippians 2:12–16 and John 14:15–27. Ask God to shape what you desire and help you remember what Jesus taught. You can return to the other passages whenever you’re ready.");
  for (const Range &r : {Range{40, 6, 5, 15}, {42, 11, 1, 13}, {45, 8, 22, 27}, {59, 1, 2, 8}, {43, 14, 15, 27}, {50, 2, 12, 16}})
    h += heading(bible.label(r), points) + para(passageHtml(bible, e, r));
  page->document()->setDefaultFont(Theme::reading(points));
  page->document()->setDefaultStyleSheet(css());
  page->setHtml(h);
}

// ---- God's promises ----
PromisesWindow::PromisesWindow(Bible &b, Study &s, int e, int points, QWidget *parent) : QDialog(parent), bible(b), study(s), edition(e) {
  setAttribute(Qt::WA_DeleteOnClose);
  setWindowTitle("God’s promises");
  resize(860, 680);
  auto *h = new QHBoxLayout(this);
  h->setContentsMargins(0, 0, 0, 0);
  h->setSpacing(0);
  auto *topics = new QListWidget;
  topics->setFrameShape(QFrame::NoFrame);
  topics->setAccessibleName("Topics");
  insetRows(topics);
  QStringList names;
  for (const auto &p : bible.promises) if (!names.contains(p.group)) names << p.group;
  for (const auto &n : names) (new QListWidgetItem(n, topics))->setSizeHint({200, QFontMetrics(Theme::ui()).height() + 17});
  int widest = 0;
  for (const auto &n : names) widest = qMax(widest, QFontMetrics(Theme::ui()).horizontalAdvance(n));
  topics->setFixedWidth(widest + 44);
  h->addWidget(topics);
  auto *rule = new QFrame;
  rule->setObjectName("rule");
  rule->setFixedWidth(1);
  h->addWidget(rule);
  page = new Page;
  page->maximumText = 540;
  page->document()->setDefaultFont(Theme::reading(points));
  page->document()->setDefaultStyleSheet(css());
  h->addWidget(page, 1);
  connect(topics, &QListWidget::currentTextChanged, this, &PromisesWindow::show);
  connect(page, &QTextBrowser::anchorClicked, this, [this](const QUrl &u) {
    const auto p = u.path().split('-');
    const Range r{p[0].toInt(), p[1].toInt(), p[2].toInt(), p[3].toInt()};
    emit chosen(r);
  });
  topics->setCurrentRow(0);
}
void PromisesWindow::show(const QString &topic) {
  const Theme &t = Theme::now();
  QString h;
  if (topic == bible.promises.first().group) h += para("Jesus says He will never turn away anyone who comes to Him (John 6:37).");
  for (const auto &p : bible.promises) {
    if (p.group != topic) continue;
    const QString id = QString("%1-%2-%3-%4").arg(p.range.b).arg(p.range.c).arg(p.range.first).arg(p.range.last);
    h += "<p style='margin:30px 0 4px 0;font-size:large;color:" + t.heading.name() + "'>" + p.title.toHtmlEscaped() + "</p>";
    h += "<p style='margin:0 0 8px 0'><a href='open:" + id + "'>" + bible.label(p.range) + "</a> <span style='color:" + t.dim.name() + "'>· " + bible.editions[edition].id +
      "</span></p>";
    h += "<p style='margin:0 0 12px 0;line-height:145%;color:" + t.dim.name() + "'>" + p.note.toHtmlEscaped() + "</p>" + para(passageHtml(bible, edition, p.range));
  }
  page->setHtml(h);
  QResizeEvent e(page->viewport()->size(), page->viewport()->size());
  QCoreApplication::sendEvent(page->viewport(), &e);
}

// ---- Small windows ----
void showHistory(Bible &bible, Study &study, QWidget *parent, const std::function<void(const Ref &)> &go) {
  QDialog d(parent);
  d.setWindowTitle("Recent passages");
  d.resize(360, 440);
  auto *v = column(&d);
  auto *list = new QListWidget;
  for (const Ref &r : study.history()) (new QListWidgetItem(bible.label(r), list))->setData(Qt::UserRole, r.key());
  list->setCurrentRow(0);
  v->addWidget(list);
  Ref chosen;
  const auto pick = [&](QListWidgetItem *i) { chosen = Ref::fromKey(i->data(Qt::UserRole).toInt()); d.accept(); };
  QObject::connect(list, &QListWidget::itemActivated, &d, pick);
  QObject::connect(list, &QListWidget::itemClicked, &d, pick);
  d.exec();
  if (chosen.ok()) go(chosen);
}

void showShortcuts(QWidget *parent) {
  QDialog d(parent);
  d.setWindowTitle("Keyboard shortcuts");
  const int letter = QFontMetrics(Theme::ui()).averageCharWidth();
  d.resize(letter * 92, 640);
  auto *v = column(&d, 0);
  auto *page = new Page;
  page->maximumText = letter * 84;
  page->document()->setDefaultFont(Theme::ui());
  page->document()->setDefaultStyleSheet("td{padding:4px 16px 4px 0}");
  static const char *const rows[][2] = {
    {"", "Point at a verse, then press"}, {"C", "Highlight it, or remove its highlight"}, {"1 to 6", "Choose a highlight color. 0 clears it"},
    {"K", "Save your place at that word. Selah opens there next time. Press K on it again to clear it"}, {"Shift+K", "Go back to your place"}, {"M", "Bookmark"}, {"I", "Write a note"}, {"Y Y", "Copy the verse and its reference"}, {"Hold E", "See it in a modern translation while you hold the key"},
    {"", "Get around"}, {"G", "Go to a passage"}, {"/", "Search the Bible"}, {"Ctrl+F", "Find in this chapter. N and Shift+N move between matches"},
    {"Up, Down", "Previous or next verse"}, {"Left, Right", "Previous or next chapter or section. Page Up and Page Down do the same"}, {"B", "Switch between Bible reader and the last page"},
    {"Ctrl+Tab", "Next tab. Ctrl+1, 2 and 3 go straight to one"},
    {"", "Arrow keys elsewhere"}, {"Book and chapter lists", "Up and Down to choose, Enter to open, Left and Right to move across"}, {"What Jesus promises", "Up and Down to scroll, Left and Right for the previous or next question"},
    {"Bookshelf", "Arrows to move around, Enter to open a book"},
    {"", "Open"}, {"U", "Study: commentary and your note"}, {"Shift+M, C, I", "Saved bookmarks, highlights or notes"}, {"Shift+H", "Recent passages"},
    {"Ctrl + and Ctrl −", "Bigger or smaller text"}, {"F11", "Full screen"}};
  QString h = "<table>";
  for (const auto &r : rows)
    h += *r[0] ? QString("<tr><td><b>%1</b></td><td>%2</td></tr>").arg(QString::fromUtf8(r[0]).replace(' ', "&nbsp;"), r[1])
               : QString("<tr><td colspan='2' style='padding-top:12px;color:%1'>%2</td></tr>").arg(Theme::now().heading.name(), r[1]);
  page->setHtml(h + "</table>");
  v->addWidget(page);
  d.exec();
}

void showAbout(const Bible &bible, QWidget *parent) {
  QDialog d(parent);
  d.setWindowTitle("About Selah");
  d.resize(600, 560);
  auto *v = column(&d, 14);
  auto *top = new QHBoxLayout;
  auto *logo = new QLabel;
  logo->setPixmap(Theme::mark(40, parent->devicePixelRatioF()));
  auto *name = new QLabel("<span style='font-size:large'><b>Selah</b></span><br>Version " SELAH_VERSION " · Qt " QT_VERSION_STR);
  top->addWidget(logo);
  top->addSpacing(8);
  top->addWidget(name, 1);
  v->addLayout(top);
  auto *text = new QLabel("A free Bible reader. It works offline, needs no account and keeps your notes on this computer.<br><br>"
    "The look comes from <a href='https://github.com/randrew/phantomstyle'>PhantomStyle</a> by cancel, who also made Ripcord. "
    "The reading layout is inspired by <a href='https://github.com/codysechelski/bible-tui'>bible-tui</a> by Cody Sechelski.");
  text->setWordWrap(true);
  text->setOpenExternalLinks(true);
  v->addWidget(text);
  auto *notices = new QPlainTextEdit;
  notices->setReadOnly(true);
  notices->setPlainText("Qt and PhantomStyle are used under the GNU Lesser General Public License. The license texts are in the licenses folder beside Selah.exe. "
    "SQLite is in the public domain.\n\n————————\n\n" + bible.notices);
  v->addWidget(notices, 1);
  auto *close = new QDialogButtonBox(QDialogButtonBox::Close);
  QObject::connect(close, &QDialogButtonBox::rejected, &d, &QDialog::reject);
  v->addWidget(close);
  d.exec();
}
