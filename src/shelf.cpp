#include "shelf.h"
#include "theme.h"
#include <QComboBox>
#include <QHBoxLayout>
#include <QHeaderView>
#include <QKeyEvent>
#include <QLabel>
#include <QLineEdit>
#include <QPainter>
#include <QStyledItemDelegate>
#include <QTreeWidget>

namespace {
class ShelfDelegate : public QStyledItemDelegate {
public:
  using QStyledItemDelegate::QStyledItemDelegate;
  QSize sizeHint(const QStyleOptionViewItem &o, const QModelIndex &i) const override {
    return {QStyledItemDelegate::sizeHint(o, i).width(), QFontMetrics(Theme::ui()).height() + (i.siblingAtColumn(0).data(Qt::UserRole).toInt() ? 9 : 16)};
  }
  void paint(QPainter *p, const QStyleOptionViewItem &o, const QModelIndex &i) const override {
    const Theme &t = Theme::now();
    const auto first = i.siblingAtColumn(0);
    if (!first.data(Qt::UserRole).toInt()) {
      if (i.column()) return;
      p->setFont(Theme::ui(.92, true));
      p->setPen(t.group(first.data(Qt::UserRole + 3).toInt()));
      p->drawText(o.rect.adjusted(8, 5, 0, 0), Qt::AlignVCenter | Qt::AlignLeft, i.data().toString());
      return;
    }
    const bool on = o.state & QStyle::State_Selected && o.widget && o.widget->hasFocus();
    if (on) p->fillRect(o.rect, o.palette.color(QPalette::Highlight));
    const QColor ink = on ? o.palette.color(QPalette::HighlightedText) : t.text;
    const int read = first.data(Qt::UserRole + 1).toInt(), all = first.data(Qt::UserRole + 2).toInt();
    p->setFont(Theme::ui());
    if (i.column() == 0) {
      p->setPen(ink);
      p->drawText(o.rect.adjusted(16, 0, -4, 0), Qt::AlignVCenter | Qt::AlignLeft, i.data().toString());
    } else if (i.column() == 1) {
      const QRect bar(o.rect.left() + 4, o.rect.center().y() - 1, o.rect.width() - 12, 3);
      p->fillRect(bar, on ? o.palette.color(QPalette::Highlight).lighter(130) : t.line);
      if (read) p->fillRect(QRect(bar.topLeft(), QSize(qMax(2, bar.width() * read / all), bar.height())), read == all ? t.gold : t.group(first.data(Qt::UserRole + 3).toInt()));
    } else {
      p->setPen(on ? ink : read == all ? t.goldText : read ? t.text : t.dim);
      p->drawText(o.rect.adjusted(0, 0, -10, 0), Qt::AlignVCenter | Qt::AlignRight, QString("%1 / %2").arg(read).arg(all));
    }
  }
};
}

Shelf::Shelf(const Bible &b, const Study &s, QWidget *parent) : QWidget(parent), bible(b), study(s) {
  auto *v = new QVBoxLayout(this);
  v->setContentsMargins(0, 0, 0, 0);
  v->setSpacing(0);
  auto *top = new QHBoxLayout;
  top->setContentsMargins(10, 6, 10, 6);
  total = new QLabel;
  search = new QLineEdit;
  search->setPlaceholderText("Find a book");
  search->setClearButtonEnabled(true);
  search->setMaximumWidth(220);
  filter = new QComboBox;
  filter->setAccessibleName("Show");
  filter->addItems({"All books", "Old Testament", "New Testament", "In progress", "Finished", "Not started"});
  top->addWidget(total, 1);
  top->addWidget(search);
  top->addWidget(filter);
  v->addLayout(top);
  auto *h = new QHBoxLayout;
  h->setSpacing(1);
  for (auto *&tree : halves) {
    tree = new QTreeWidget;
    tree->setFrameShape(QFrame::NoFrame);
    tree->installEventFilter(this);
    tree->setColumnCount(3);
    tree->setHeaderHidden(true);
    tree->setRootIsDecorated(false);
    tree->setIndentation(0);
    tree->setItemDelegate(new ShelfDelegate(tree));
    tree->header()->setStretchLastSection(false);
    tree->header()->setSectionResizeMode(0, QHeaderView::Fixed);
    tree->header()->setSectionResizeMode(1, QHeaderView::Stretch);
    tree->header()->setSectionResizeMode(2, QHeaderView::Fixed);
    tree->setColumnWidth(0, 160);
    tree->setColumnWidth(2, 72);
    h->addWidget(tree, 1);
    const auto pick = [this](QTreeWidgetItem *i) { if (const int n = i->data(0, Qt::UserRole).toInt()) emit chosen(n); };
    connect(tree, &QTreeWidget::itemClicked, this, pick);
    connect(tree, &QTreeWidget::itemActivated, this, pick);
  }
  halves[0]->setAccessibleName("Old Testament");
  halves[1]->setAccessibleName("New Testament");
  v->addLayout(h, 1);
  empty = new QLabel("No books match.");
  empty->setAlignment(Qt::AlignCenter);
  v->addWidget(empty, 1);
  connect(search, &QLineEdit::textChanged, this, &Shelf::refresh);
  connect(filter, &QComboBox::currentIndexChanged, this, &Shelf::refresh);
  connect(&study, &Study::progressChanged, this, [this] { if (isVisible()) refresh(); });
  refresh();
}
void Shelf::focusBooks() {
  auto *tree = halves[0]->isVisibleTo(this) ? halves[0] : halves[1];
  if (halves[1]->currentItem() && !halves[0]->currentItem()) tree = halves[1];
  select(tree, tree->currentItem() ? tree->visualItemRect(tree->currentItem()).center().y() : 0);
}
// Pick the book nearest to a height, so Left and Right move straight across.
void Shelf::select(QTreeWidget *tree, int y) {
  QTreeWidgetItem *best = nullptr;
  int gap = 1 << 30;
  for (int n = 0; n < tree->topLevelItemCount(); n++) {
    auto *i = tree->topLevelItem(n);
    if (!i->data(0, Qt::UserRole).toInt()) continue;
    const int d = qAbs(tree->visualItemRect(i).center().y() - y);
    if (d < gap) { gap = d; best = i; }
  }
  if (!best) return;
  tree->setCurrentItem(best);
  tree->setFocus();
}
bool Shelf::eventFilter(QObject *o, QEvent *e) {
  if (e->type() == QEvent::KeyPress && (o == halves[0] || o == halves[1])) {
    auto *k = static_cast<QKeyEvent *>(e);
    if (k->key() == Qt::Key_Left || k->key() == Qt::Key_Right) {
      auto *from = static_cast<QTreeWidget *>(o), *to = halves[k->key() == Qt::Key_Right];
      if (to != from && to->isVisible()) select(to, from->currentItem() ? from->visualItemRect(from->currentItem()).center().y() : 0);
      return true;
    }
  }
  return QWidget::eventFilter(o, e);
}

void Shelf::refresh() {
  const QFontMetrics fm(Theme::ui());
  for (auto *tree : halves) {
    tree->setColumnWidth(0, fm.horizontalAdvance("1 Thessalonians") + 34);
    tree->setColumnWidth(2, fm.horizontalAdvance("150 / 150") + 22);
  }
  int done = 0, all = 0;
  bool any = false;
  int keep[2] = {0, 0};
  for (int h = 0; h < 2; h++) {
    if (auto *i = halves[h]->currentItem()) keep[h] = i->data(0, Qt::UserRole).toInt();
    halves[h]->clear();
  }
  for (const auto &g : bible.groups) {
    auto *tree = halves[g.first >= 40];
    QTreeWidgetItem *head = nullptr;
    for (int b = g.first; b <= g.last; b++) {
      const int n = bible.counts[b - 1].size(), read = study.chaptersRead(b);
      done += read;
      all += n;
      const int f = filter->currentIndex();
      if ((f == 1 && b >= 40) || (f == 2 && b < 40) || (f == 3 && (!study.bookStarted(b) || read == n)) || (f == 4 && read != n) || (f == 5 && study.bookStarted(b))) continue;
      if (!bible.books[b - 1].contains(search->text().trimmed(), Qt::CaseInsensitive)) continue;
      if (!head) {
        head = new QTreeWidgetItem(tree, {g.name});
        head->setFlags(Qt::ItemIsEnabled);
        head->setData(0, Qt::UserRole + 3, int(&g - bible.groups.constData()));
        head->setFirstColumnSpanned(true);
      }
      auto *i = new QTreeWidgetItem(tree, {bible.books[b - 1]});
      i->setData(0, Qt::UserRole, b);
      i->setData(0, Qt::UserRole + 1, read);
      i->setData(0, Qt::UserRole + 2, n);
      i->setData(0, Qt::UserRole + 3, int(&g - bible.groups.constData()));
      i->setData(0, Qt::AccessibleTextRole, QString("%1, %2 of %3 chapters read").arg(bible.books[b - 1]).arg(read).arg(n));
      if (keep[b >= 40] == b) tree->setCurrentItem(i);
      any = true;
    }
  }
  total->setText(QString("%1 of %L2 chapters read").arg(done).arg(all));
  for (auto *tree : halves) tree->setVisible(tree->topLevelItemCount() > 0);
  empty->setVisible(!any);
}
