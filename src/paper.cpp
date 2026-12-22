#include "paper.h"
#include "theme.h"
#include <QAbstractTextDocumentLayout>
#include <QApplication>
#include <QDesktopServices>
#include <QHBoxLayout>
#include <QKeyEvent>
#include <QListWidget>
#include <QPushButton>
#include <QRegularExpression>
#include <QPainter>
#include <QScrollBar>
#include <QShortcut>
#include <QStyledItemDelegate>
#include <QTextBlock>
#include <QTextLayout>
#include <QToolTip>
#include <QVBoxLayout>

namespace {
// List rows with a little room at the left.
class Inset : public QStyledItemDelegate {
public:
  using QStyledItemDelegate::QStyledItemDelegate;
  void paint(QPainter *p, const QStyleOptionViewItem &o, const QModelIndex &i) const override {
    const bool on = o.state & QStyle::State_Selected;
    const bool lit = on && o.widget && o.widget->hasFocus();
    if (on) p->fillRect(o.rect, lit ? Theme::now().selection : Theme::now().quiet);
    if (on) p->fillRect(QRect(o.rect.topLeft(), QSize(3, o.rect.height())), Theme::now().accent);
    p->setFont(o.font);
    p->setPen(lit ? Theme::now().onSelection : Theme::now().text);
    p->drawText(o.rect.adjusted(18, 0, -8, 0), Qt::AlignVCenter | Qt::AlignLeft, o.fontMetrics.elidedText(i.data().toString(), Qt::ElideRight, o.rect.width() - 26));
  }
};
}
void insetRows(QListWidget *list) { list->setItemDelegate(new Inset(list)); }

Page::Page(QWidget *parent) : QTextBrowser(parent) {
  setFrameShape(QFrame::NoFrame);
  setOpenLinks(false);
  setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
}
void Page::resizeEvent(QResizeEvent *e) {
  // The margins are part of the document, so the scroll bar stays at the edge.
  const qreal side = qMax(18.0, (viewport()->width() - maximumText) / 2.0);
  QTextFrameFormat f = document()->rootFrame()->frameFormat();
  if (!qFuzzyCompare(f.leftMargin(), side)) {
    const bool undoable = document()->isUndoRedoEnabled();
    document()->setUndoRedoEnabled(false);
    f.setLeftMargin(side);
    f.setRightMargin(side);
    f.setTopMargin(topSpace);
    f.setBottomMargin(bottomSpace);
    document()->rootFrame()->setFrameFormat(f);
    document()->setUndoRedoEnabled(undoable);
  }
  QTextBrowser::resizeEvent(e);
  // Don't let the title wrap for one word. Measure it as drawn and widen the page a little.
  if (!fitTitle || viewport()->width() < maximumText + 60) return;
  document()->documentLayout()->documentSize();
  const QTextLayout *title = document()->firstBlock().layout();
  if (title->lineCount() != 2 || title->lineAt(1).naturalTextWidth() > maximumText * .3) return;
  maximumText = int(title->lineAt(0).naturalTextWidth() + title->lineAt(1).naturalTextWidth()) + topSpace;
  fitTitle = false;
  resizeEvent(e);
}
// Up and Down scroll. Left and Right are for whoever uses the page.
void Page::keyPressEvent(QKeyEvent *e) {
  auto *bar = verticalScrollBar();
  if (e->modifiers() & ~Qt::KeypadModifier) return QTextBrowser::keyPressEvent(e);
  switch (e->key()) {
    case Qt::Key_Up: bar->setValue(bar->value() - topSpace); break;
    case Qt::Key_Down: bar->setValue(bar->value() + topSpace); break;
    case Qt::Key_Home: bar->setValue(0); break;
    case Qt::Key_End: bar->setValue(bar->maximum()); break;
    case Qt::Key_Left:
    case Qt::Key_Right: if (!e->isAutoRepeat()) emit sideways(e->key() == Qt::Key_Left ? -1 : 1); break;
    default: QTextBrowser::keyPressEvent(e);
  }
}

void Page::paintEvent(QPaintEvent *e) {
  QTextBrowser::paintEvent(e);
  if (rules.isEmpty()) return;
  QPainter p(viewport());
  const qreal left = document()->rootFrame()->frameFormat().leftMargin();
  const int gap = QFontMetrics(document()->defaultFont()).height() * 5 / 4;
  for (int n : rules) {
    const qreal y = document()->documentLayout()->blockBoundingRect(document()->findBlockByNumber(n)).top() - verticalScrollBar()->value() - gap;
    if (y > -2 && y < viewport()->height()) p.fillRect(QRectF(left, qRound(y), viewport()->width() - 2 * left, 1).toRect(), Theme::now().line);
  }
}

QString passageHtml(Bible &bible, int edition, const Range &r) {
  const auto verses = bible.chapter(edition, r.b, r.c);
  const Theme &t = Theme::now();
  QString out;
  for (int v = r.first; v <= r.last; v++) {
    const QString s = verses.value(v - 1);
    out += "<span style='color:" + t.dim.name() + ";font-size:small'>" + QString::number(v) + "</span>&nbsp;" +
      (s.isEmpty() ? "[No separate verse in " + bible.editions[edition].id + "]" : s.toHtmlEscaped()) + " ";
  }
  return out;
}

Paper::Paper(const Bible &b, Study &s, QWidget *parent) : QWidget(parent), bible(b), study(s) {
  auto *h = new QHBoxLayout(this);
  h->setContentsMargins(0, 0, 0, 0);
  h->setSpacing(0);
  side = new QWidget;
  auto *v = new QVBoxLayout(side);
  v->setContentsMargins(0, 12, 0, 16);
  v->setSpacing(8);
  index = new QListWidget;
  index->setFrameShape(QFrame::NoFrame);
  index->setAccessibleName("Questions");
  insetRows(index);
  index->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
  v->addWidget(index, 1);
  auto *pray = new QPushButton("Learn to pray"), *promises = new QPushButton("God’s promises");
  for (auto *x : {pray, promises}) {
    auto *r = new QHBoxLayout;
    r->setContentsMargins(16, 0, 16, 0);
    r->addWidget(x);
    v->addLayout(r);
  }
  h->addWidget(side);
  auto *rule = new QFrame;
  rule->setObjectName("rule");
  rule->setFixedWidth(1);
  h->addWidget(rule);
  page = new Page;
  h->addWidget(page, 1);
  connect(pray, &QPushButton::clicked, this, &Paper::prayRequested);
  connect(promises, &QPushButton::clicked, this, &Paper::promisesRequested);
  connect(page, &QTextBrowser::anchorClicked, this, &Paper::follow);
  connect(page, &QTextBrowser::highlighted, this, [this](const QUrl &u) {
    if (u.scheme() == "note") showNote(u.path().toInt());
    else QToolTip::hideText();
  });
  const auto jump = [this](int row) {
    if (row < 0 || row >= headings.size()) return;
    const auto block = page->document()->findBlockByNumber(headings[row]);
    page->verticalScrollBar()->setValue(row ? int(page->document()->documentLayout()->blockBoundingRect(block).top()) - QFontMetrics(page->document()->defaultFont()).height() / 2 : 0);
  };
  connect(index, &QListWidget::itemClicked, this, [=, this] { jump(index->currentRow()); });
  connect(index, &QListWidget::currentRowChanged, this, [=, this](int row) { if (index->hasFocus()) jump(row); });
  auto *right = new QShortcut(QKeySequence(Qt::Key_Right), index, nullptr, nullptr, Qt::WidgetShortcut);
  connect(right, &QShortcut::activated, page, [this] { page->setFocus(); });
  connect(page, &Page::sideways, this, [=, this](int step) {
    const int row = qBound(0, index->currentRow() + step, index->count() - 1);
    jump(row);
    QSignalBlocker quiet(index);
    index->setCurrentRow(row);
  });
  connect(index, &QListWidget::itemActivated, this, [=, this] { jump(index->currentRow()); });
  connect(page->verticalScrollBar(), &QScrollBar::valueChanged, this, [this](int y) {
    study.setSetting("paper.scroll", QString::number(y));
    if (index->hasFocus()) return;
    int at = 0;
    for (int i = 0; i < headings.size(); i++)
      if (page->document()->documentLayout()->blockBoundingRect(page->document()->findBlockByNumber(headings[i])).top() - 60 <= y) at = i;
    if (y > 0 && y >= page->verticalScrollBar()->maximum()) at = qMax(at, index->currentRow());
    QSignalBlocker quiet(index);
    index->setCurrentRow(at);
  });
}

void Paper::focusText() { page->setFocus(); }

// Turn "John 3:16" into a link that opens just those verses.
QString Paper::references(const QString &text, const QString &url) {
  static const QRegularExpression re = [this] {
    QStringList names;
    for (const auto &b : bible.books) names << QRegularExpression::escape(b);
    return QRegularExpression("Gospel of John|\\b(?:" + names.join('|') + "|Psalm) \\d+(?::\\d+(?:–\\d+)?)?");
  }();
  const auto prose = [&](const QString &s) {
    return s.isEmpty() ? QString() : url.isEmpty() ? s.toHtmlEscaped() : "<a href='" + url + "'>" + s.toHtmlEscaped() + "</a>";
  };
  QString out;
  int pos = 0;
  auto it = re.globalMatch(text);
  while (it.hasNext()) {
    const auto m = it.next();
    const QString name = m.captured();
    const Ref r = bible.reference(name == "Gospel of John" ? "John 1" : name);
    if (!r.ok()) continue;
    const int first = r.v ? r.v : 1;
    const int end = name.contains(u'–') ? name.section(u'–', 1).toInt() : r.v ? r.v : bible.length(r.b, r.c);
    out += prose(text.mid(pos, m.capturedStart() - pos));
    out += QString("<a href='ref:%1-%2-%3-%4'>%5</a>").arg(r.b).arg(r.c).arg(first).arg(end).arg(QString(name).replace(' ', QChar(0xa0)));   // keep "2 Corinthians 5:17" on one line
    pos = m.capturedEnd();
  }
  return out + prose(text.mid(pos));
}
QString Paper::inlineHtml(const QString &text, bool withNotes) {
  static const QRegularExpression re("\\[\\^(\\d+)\\]|\\[([^\\]]+)\\]\\((https://[^)]+)\\)|\\*\\*([^*]+)\\*\\*");
  QString out;
  int pos = 0;
  auto it = re.globalMatch(text);
  while (it.hasNext()) {
    const auto m = it.next();
    out += references(text.mid(pos, m.capturedStart() - pos));
    if (!m.captured(1).isEmpty()) {
      if (withNotes) out += "<a href='note:" + m.captured(1) + "' style='text-decoration:none'><sup>" + m.captured(1) + "</sup></a>";
    } else if (!m.captured(2).isEmpty()) out += references(m.captured(2), m.captured(3));
    else out += "<b>" + m.captured(4).toHtmlEscaped() + "</b>";
    pos = m.capturedEnd();
  }
  return out + references(text.mid(pos));
}

void Paper::render(int points) {
  const Theme &t = Theme::now();
  const int scroll = page->verticalScrollBar()->maximum() ? page->verticalScrollBar()->value() : study.setting("paper.scroll").toInt();
  notes.clear();
  QStringList titles{"Introduction"}, notesHtml;
  QString html;
  // All spacing follows the text size, so it keeps its proportions as you zoom.
  const QFont font = Theme::reading(points);
  const int em = QFontMetrics(font).height();
  const auto px = [em](double x) { return QString::number(qRound(em * x)); };
  const QString lh = "line-height:150%;";
  const QString para = "<p style='margin:0 0 " + px(.95) + "px 0;" + lh + "'>";
  bool lead = true;
  for (const auto &block : bible.paper.trimmed().split("\n\n")) {
    if (block.startsWith("### ")) html += "<h3>" + inlineHtml(block.mid(4)) + "</h3>";
    else if (block.startsWith("## ")) { titles << block.mid(3); html += "<h2>" + block.mid(3).toHtmlEscaped() + "</h2>"; }
    else if (block.startsWith("# ")) html += "<h1>" + block.mid(2).toHtmlEscaped() + "</h1>";
    else if (block.startsWith("> "))
      html += "<table cellspacing='0' cellpadding='0' width='100%' style='margin:" + px(.85) + "px 0 " + px(1.35) + "px 0'><tr><td width='3' bgcolor='" + t.quote.name() +
        "'></td><td bgcolor='" + t.wash.name() + "' style='padding:" + px(.8) + "px " + px(1.1) + "px " + px(.45) + "px " + px(1.1) + "px'><p style='" + lh + "margin:0'>" +
        inlineHtml(block.mid(2)) + "</p></td></tr></table>";
    else if (block.startsWith("- ")) {
      html += "<ul style='margin:0 0 " + px(.95) + "px 0'>";
      for (const auto &l : block.split('\n')) html += "<li style='margin-bottom:" + px(.7) + "px;" + lh + "'>" + inlineHtml(l.mid(2)) + "</li>";
      html += "</ul>";
    } else if (block.startsWith('|')) {
      const auto lines = block.split('\n');
      const QString pad = "padding:" + px(.55) + "px " + px(.75) + "px;border:1px solid " + t.line.name();
      html += "<table cellspacing='0' cellpadding='0' width='100%' style='margin:" + px(.85) + "px 0 " + px(1.4) + "px 0;border-collapse:collapse;border:1px solid " + t.line.name() + "'>";
      for (int i = 0; i < lines.size(); i++) {
        if (i == 1) continue;
        html += "<tr>";
        const auto cells = lines[i].mid(1, lines[i].size() - 2).split('|');
        for (int c = 0; c < cells.size(); c++)
          html += (i ? "<td" : "<th align='left' bgcolor='" + t.window.name() + "'") + QString(c == cells.size() - 1 ? " width='52%'" : "") + " style='" + pad + "'><p dir='ltr' style='line-height:130%;margin:0'>" +
            inlineHtml(cells[c].trimmed()) + "</p>" + (i ? "</td>" : "</th>");
        html += "</tr>";
      }
      html += "</table>";
    } else if (block.startsWith("[^")) {
      static const QRegularExpression def("^\\[\\^(\\d+)\\]: (.+)$");
      for (const auto &l : block.split('\n')) {
        const auto m = def.match(l);
        if (!m.hasMatch()) continue;
        notes.insert(m.captured(1).toInt(), inlineHtml(m.captured(2)));
        html += "<p style='margin:0 0 " + px(.65) + "px 0;line-height:140%'><span style='color:" + t.dim.name() + "'>" + m.captured(1) + ".</span>&nbsp; " + inlineHtml(m.captured(2)) + "</p>";
      }
    } else {
      html += (lead ? QString("<p style='margin:0 0 " + px(.95) + "px 0;" + lh + "font-size:" + QString::number(points * 1.1) + "pt'>") : para) + inlineHtml(block) + "</p>";
      lead = false;
    }
  }
  page->maximumText = QFontMetrics(font).averageCharWidth() * 74;
  page->fitTitle = true;
  page->topSpace = em * 2;
  page->bottomSpace = em * 4;
  page->document()->setDefaultFont(font);
  const auto pt = [points](double x) { return QString::number(points * x) + "pt"; };
  page->document()->setDefaultStyleSheet(
    "a{color:" + t.link.name() + ";text-decoration:none}"
    "h1{color:" + t.heading.name() + ";font-size:" + pt(1.7) + ";font-weight:500;margin:0 0 " + px(.9) + "px 0}"
    "h2{color:" + t.heading.name() + ";font-size:" + pt(1.35) + ";font-weight:500;margin:" + px(2.6) + "px 0 " + px(.75) + "px 0}"
    "h3{color:" + t.subheading.name() + ";font-size:" + pt(1.06) + ";font-weight:600;margin:" + px(1.5) + "px 0 " + px(.5) + "px 0}");
  page->setHtml(html);
  headings.clear();
  for (auto b = page->document()->begin(); b.isValid(); b = b.next())
    if (b.blockFormat().headingLevel() == 1 || b.blockFormat().headingLevel() == 2) headings << b.blockNumber();
  page->rules = headings.mid(1);
  const int row = index->currentRow();
  index->clear();
  for (const auto &x : titles) { auto *i = new QListWidgetItem(x, index); i->setSizeHint({200, QFontMetrics(Theme::ui()).height() + 17}); }
  index->setCurrentRow(qMax(0, row));
  int widest = 0;
  for (const auto &x : titles) widest = qMax(widest, QFontMetrics(Theme::ui()).horizontalAdvance(x));
  side->setFixedWidth(widest + 44);
  const auto relay = [this] {
    QResizeEvent e(page->viewport()->size(), page->viewport()->size());
    QApplication::sendEvent(page->viewport(), &e);
  };
  relay();
  page->verticalScrollBar()->setValue(scroll);
}

void Paper::showNote(int n) {
  if (notes.contains(n)) QToolTip::showText(QCursor::pos(), "<div style='width:340px;white-space:normal'>" + notes[n] + "</div>", page, {}, 20000);
}
void Paper::follow(const QUrl &u) {
  if (u.scheme() == "note") return showNote(u.path().toInt());
  if (u.scheme() == "ref") {
    const auto p = u.path().split('-');
    emit citation({p[0].toInt(), p[1].toInt(), p[2].toInt(), p[3].toInt()});
    return;
  }
  QDesktopServices::openUrl(u);
}
