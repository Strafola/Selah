#include "lists.h"
#include "theme.h"
#include <QAbstractListModel>
#include <QApplication>
#include <QKeyEvent>
#include <QPainter>
#include <QTextLayout>

namespace {
enum Role { Number = Qt::UserRole, Heading, Count, Done, Started };

// The row you're on is solid in the list you're using, and quiet in the others.
bool lit(const QStyleOptionViewItem &o) { return o.state & QStyle::State_Selected && o.widget && o.widget->hasFocus(); }
QColor rowText(const QStyleOptionViewItem &o, const QColor &normal) { return lit(o) ? Theme::now().onSelection : normal; }
void rowBackground(QPainter *p, const QStyleOptionViewItem &o) {
  if (!(o.state & QStyle::State_Selected)) return;
  p->fillRect(o.rect, lit(o) ? Theme::now().selection : Theme::now().quiet);
  p->fillRect(QRect(o.rect.topLeft(), QSize(3, o.rect.height())), Theme::now().accent);
}

class BookModel : public QAbstractListModel {
public:
  BookModel(const Bible &b, const Study &s, QObject *parent) : QAbstractListModel(parent), bible(b), study(s) {
    for (const auto &g : b.groups) {
      rows << -int(&g - b.groups.constData()) - 1;
      for (int i = g.first; i <= g.last; i++) rows << i;
    }
  }
  int rowCount(const QModelIndex &) const override { return rows.size(); }
  Qt::ItemFlags flags(const QModelIndex &i) const override {
    return rows[i.row()] > 0 ? Qt::ItemIsEnabled | Qt::ItemIsSelectable : Qt::NoItemFlags;
  }
  QVariant data(const QModelIndex &i, int role) const override {
    const int b = rows.value(i.row());
    if (b < 0) return role == Heading ? true : role == Number + 10 ? QVariant(-b - 1) : role == Qt::DisplayRole ? QVariant(bible.groups[-b - 1].name) : QVariant();
    const int total = bible.counts[b - 1].size();
    switch (role) {
      case Qt::DisplayRole: return bible.books[b - 1];
      case Number: return b;
      case Count: return total;
      case Done: return study.chaptersRead(b) == total;
      case Started: return study.bookStarted(b);
      default: return {};
    }
  }
  QList<int> rows;
  const Bible &bible;
  const Study &study;
};
class ChapterModel : public QAbstractListModel {
public:
  ChapterModel(const Bible &b, const Study &s, QObject *parent) : QAbstractListModel(parent), bible(b), study(s) {}
  int rowCount(const QModelIndex &) const override { return book ? bible.counts[book - 1].size() : 0; }
  QVariant data(const QModelIndex &i, int role) const override {
    const int c = i.row() + 1;
    if (role == Qt::DisplayRole) return QString::number(c);
    if (role == Number) return c;
    if (role == Done) return study.chapterRead(book, c);
    if (role == Started) return !study.read(book, c).isEmpty();
    if (role == Qt::TextAlignmentRole) return int(Qt::AlignRight);
    return {};
  }
  void setBook(int b) { beginResetModel(); book = b; endResetModel(); }
  int book = 0;
  const Bible &bible;
  const Study &study;
};

void check(QPainter *p, QRectF r, const QColor &c) {
  p->save();
  p->setRenderHint(QPainter::Antialiasing);
  p->setPen(QPen(c, 1.6, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
  p->drawPolyline(QPolygonF({{r.left(), r.center().y()}, {r.left() + r.width() * .38, r.bottom()}, {r.right(), r.top()}}));
  p->restore();
}

class RowDelegate : public QStyledItemDelegate {
public:
  using QStyledItemDelegate::QStyledItemDelegate;
  QSize sizeHint(const QStyleOptionViewItem &o, const QModelIndex &i) const override {
    const int h = QFontMetrics(Theme::ui()).height();
    return {o.rect.width(), i.data(Heading).toBool() ? h + 14 : h + 7};
  }
  void paint(QPainter *p, const QStyleOptionViewItem &o, const QModelIndex &i) const override {
    const Theme &t = Theme::now();
    if (i.data(Heading).toBool()) {
      p->setFont(Theme::ui(.9, true));
      p->setPen(t.group(i.data(Number + 10).toInt()));
      p->drawText(o.rect.adjusted(8, 5, -8, -1), Qt::AlignLeft | Qt::AlignVCenter, i.data().toString());
      return;
    }
    rowBackground(p, o);
    const bool done = i.data(Done).toBool(), started = i.data(Started).toBool(), chapters = !i.data(Count).isValid();
    const QRect r = o.rect.adjusted(chapters ? 4 : 12, 0, chapters ? -18 : -8, 0);
    p->setFont(Theme::ui());
    p->setPen(rowText(o, t.text));
    if (chapters) {
      p->drawText(r, Qt::AlignRight | Qt::AlignVCenter, i.data().toString());
      const QRectF s(o.rect.right() - 13, o.rect.center().y() - 3, 8, 6);
      if (done) check(p, s, rowText(o, t.goldText));
      else if (started) {
        p->save();
        p->setRenderHint(QPainter::Antialiasing);
        p->setPen(Qt::NoPen);
        p->setBrush(rowText(o, t.goldText));
        p->drawEllipse(s.center(), 2, 2);
        p->restore();
      }
      return;
    }
    const QString count = QString::number(i.data(Count).toInt());
    p->drawText(r.adjusted(0, 0, -26, 0), Qt::AlignLeft | Qt::AlignVCenter, i.data().toString());
    if (done) check(p, QRectF(r.right() - 9, o.rect.center().y() - 3, 8, 6), rowText(o, t.goldText));
    else {
      p->setPen(rowText(o, started ? t.goldText : t.faint));
      p->drawText(r, Qt::AlignRight | Qt::AlignVCenter, count);
    }
  }
};
void compact(QListView *v) {
  v->setItemDelegate(new RowDelegate(v));
  v->setFrameShape(QFrame::NoFrame);
  v->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
  v->setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
  v->setEditTriggers(QAbstractItemView::NoEditTriggers);
}
}

BookList::BookList(const Bible &b, const Study &s, QWidget *parent) : QListView(parent) {
  setModel(new BookModel(b, s, this));
  compact(this);
  setAccessibleName("Books");
  connect(this, &QListView::clicked, this, [this](const QModelIndex &i) { if (i.data(Number).toInt()) emit chosen(i.data(Number).toInt()); });
  connect(this, &QListView::activated, this, [this](const QModelIndex &i) { if (i.data(Number).toInt()) emit chosen(i.data(Number).toInt()); });
  connect(&s, &Study::progressChanged, viewport(), qOverload<>(&QWidget::update));
}
namespace {
bool across(QKeyEvent *e, const std::function<void(int)> &go) {
  if ((e->key() != Qt::Key_Left && e->key() != Qt::Key_Right) || e->modifiers() & ~Qt::KeypadModifier) return false;
  if (!e->isAutoRepeat()) go(e->key() == Qt::Key_Left ? -1 : 1);
  return true;
}
}
void BookList::keyPressEvent(QKeyEvent *e) {
  byKey = true;
  if (!across(e, [this](int d) { emit sideways(d); })) QListView::keyPressEvent(e);
  byKey = false;
}
void ChapterList::keyPressEvent(QKeyEvent *e) { if (!across(e, [this](int d) { emit sideways(d); })) QListView::keyPressEvent(e); }
void BookList::setBook(int b) {
  for (int r = 0; r < model()->rowCount({}); r++) {
    const auto i = model()->index(r, 0);
    if (i.data(Number).toInt() == b) { setCurrentIndex(i); scrollTo(i); return; }
  }
}
ChapterList::ChapterList(const Bible &b, const Study &s, QWidget *parent) : QListView(parent) {
  setModel(new ChapterModel(b, s, this));
  compact(this);
  setAccessibleName("Chapters");
  connect(this, &QListView::clicked, this, [this](const QModelIndex &i) { emit chosen(i.row() + 1); });
  connect(this, &QListView::activated, this, [this](const QModelIndex &i) { emit chosen(i.row() + 1); });
  connect(&s, &Study::progressChanged, viewport(), qOverload<>(&QWidget::update));
}
void ChapterList::setChapter(int book, int c) {
  if (b != book) static_cast<ChapterModel *>(model())->setBook(b = book);
  setCurrentIndex(model()->index(c - 1, 0));
  scrollTo(currentIndex());
}

// ---- Search results and saved items ----
namespace {
class PassageModel : public QAbstractListModel {
public:
  using QAbstractListModel::QAbstractListModel;
  int rowCount(const QModelIndex &) const override { return items.size(); }
  QVariant data(const QModelIndex &i, int role) const override {
    if (role == Qt::DisplayRole || role == Qt::AccessibleTextRole) return items[i.row()].title + ". " + items[i.row()].text;
    return {};
  }
  void set(QList<PassageItem> list) { beginResetModel(); items = std::move(list); endResetModel(); }
  QList<PassageItem> items;
};
class PassageDelegate : public QStyledItemDelegate {
public:
  using QStyledItemDelegate::QStyledItemDelegate;
  QSize sizeHint(const QStyleOptionViewItem &, const QModelIndex &) const override {
    // Fixed height keeps thousands of results instant to scroll.
    return {100, QFontMetrics(Theme::ui()).height() * 3 + 16};
  }
  void paint(QPainter *p, const QStyleOptionViewItem &o, const QModelIndex &i) const override {
    const auto &it = static_cast<const PassageModel *>(i.model())->items[i.row()];
    const Theme &t = Theme::now();
    rowBackground(p, o);
    const QRect r = o.rect.adjusted(10, 5, -10, -5);
    const int h = QFontMetrics(Theme::ui()).height();
    p->setFont(Theme::ui(1, true));
    p->setPen(rowText(o, t.heading));
    p->drawText(QRect(r.left(), r.top(), r.width(), h), Qt::AlignLeft, it.title);
    int right = r.right();
    p->setFont(Theme::ui(.92));
    if (it.swatch.isValid()) { p->fillRect(QRect(right - 9, r.top() + (h - 10) / 2, 10, 10), it.swatch); right -= 16; }
    p->setPen(rowText(o, t.dim));
    p->drawText(QRect(r.left(), r.top(), right - r.left(), h), Qt::AlignRight, it.tag);
    QTextLayout l(it.text, Theme::ui());
    l.beginLayout();
    qreal y = 0;
    for (int n = 0; n < 2; n++) {
      QTextLine line = l.createLine();
      if (!line.isValid()) break;
      line.setLineWidth(r.width());
      line.setPosition({0, y});
      y += h;
    }
    l.endLayout();
    QList<QTextLayout::FormatRange> f;
    for (const auto &s : it.spans) {
      QTextLayout::FormatRange x;
      x.start = s.first;
      x.length = s.second;
      x.format.setBackground(t.highlightWash("Orange"));
      x.format.setForeground(t.text);
      f << x;
    }
    p->setPen(rowText(o, t.text));
    l.draw(p, QPointF(r.left(), r.top() + h + 3), f, r);
    p->fillRect(QRect(o.rect.left(), o.rect.bottom(), o.rect.width(), 1), t.line);
  }
};
}

PassageList::PassageList(QWidget *parent) : QListView(parent) {
  setModel(new PassageModel(this));
  setItemDelegate(new PassageDelegate(this));
  setUniformItemSizes(true);
  setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
  setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
  verticalScrollBar();
  connect(this, &QListView::activated, this, [this](const QModelIndex &) { if (auto *i = selected()) emit opened(*i); });
}
void PassageList::setItems(QList<PassageItem> items) {
  const int row = currentIndex().row();
  auto *m = static_cast<PassageModel *>(model());
  m->set(std::move(items));
  if (!m->items.isEmpty()) setCurrentIndex(m->index(qBound(0, row, int(m->items.size()) - 1), 0));
  viewport()->update();
}
const PassageItem *PassageList::selected() const {
  const auto *m = static_cast<const PassageModel *>(model());
  const int r = currentIndex().row();
  return r >= 0 && r < m->items.size() ? &m->items[r] : nullptr;
}
void PassageList::paintEvent(QPaintEvent *e) {
  QListView::paintEvent(e);
  if (model()->rowCount() || emptyText.isEmpty()) return;
  QPainter p(viewport());
  p.setPen(Theme::now().dim);
  p.drawText(viewport()->rect().adjusted(20, 20, -20, -20), Qt::AlignCenter | Qt::TextWordWrap, emptyText);
}
void PassageList::resizeEvent(QResizeEvent *e) { QListView::resizeEvent(e); viewport()->update(); }
