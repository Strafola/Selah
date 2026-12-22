#include "verseview.h"
#include "theme.h"
#include <QApplication>
#include <QMouseEvent>
#include <QPainter>
#include <QRegularExpression>
#include <QScrollBar>
#include <QToolTip>
#include <QWheelEvent>
#include <algorithm>

namespace {
const QRegularExpression &token() {
  static const QRegularExpression re("[\\p{L}\\p{N}\\p{M}]+(?:['’\\-][\\p{L}\\p{N}\\p{M}]+)*", QRegularExpression::UseUnicodePropertiesOption);
  return re;
}
}

VerseView::VerseView(const Bible &b, Study &s, QWidget *parent) : QAbstractScrollArea(parent), bible(b), study(s) {
  setFrameShape(QFrame::NoFrame);
  setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
  setFocusPolicy(Qt::StrongFocus);
  viewport()->setMouseTracking(true);
  viewport()->setCursor(Qt::ArrowCursor);
  setAccessibleName("Bible text");
  connect(&s, &Study::marksChanged, viewport(), qOverload<>(&QWidget::update));
  connect(&s, &Study::goldChanged, viewport(), qOverload<>(&QWidget::update));
}

void VerseView::show(const Range &r, const Column &main, const Column &other, int verse) {
  if (main.edition != cols[0].edition || other.edition != cols[1].edition) curCol = 0;
  range = r;
  cols[0] = main;
  cols[1] = other;
  rows.clear();
  anchor = head = {};
  hover = hoverCol = -1;
  const int last = std::max({r.last, 1});
  for (int n = r.first; n <= last; n++) {
    Row row;
    row.n = n;
    for (int c = 0; c < 2; c++) {
      if (cols[c].edition.isEmpty()) continue;
      row.text[c] = cols[c].verses.value(n - 1);
    }
    rows.push_back(std::move(row));
  }
  cur = qBound(r.first, verse, last);
  relayout();
  verticalScrollBar()->setValue(0);
  ensureVisible(cur - r.first, true);
  setAccessibleDescription(bible.label(r));
  pointer = false;      // you went to a verse, so shortcuts act on it until the mouse moves again
  viewport()->update();
}

void VerseView::setPoints(int p) {
  points = p;
  relayout();
  ensureVisible(cur - range.first, true);
  viewport()->update();
}
void VerseView::setFind(const QString &q) { find = q; viewport()->update(); }

qreal VerseView::columnX(int col) const { return margin + gutter + (stacked ? 0 : col * (colWidth + gap)); }
QPointF VerseView::layoutPos(const Row &r, int col) const {
  return {columnX(col), r.y + QFontMetricsF(Theme::reading(points)).height() * .26 + (stacked && col ? r.second : 0)};
}

void VerseView::relayout() {
  if (rows.empty()) return;
  const QFont font = Theme::reading(points);
  const QFontMetricsF fm(font);
  const qreal em = fm.height();
  const qreal width = viewport()->width();
  QFont number = Theme::ui(1.0, true);
  number.setPointSizeF(points * .68);
  gutter = QFontMetricsF(number).horizontalAdvance(QString::number(qMax(10, range.last))) + em * 1.25;
  gap = hasOther() ? em * 1.1 : 0;
  // Keep one column at a comfortable line length and center it.
  const qreal full = width - gutter - em * 1.5;
  const qreal wanted = hasOther() ? full : qMin(full, fm.averageCharWidth() * 78);
  margin = qMax(em * .35, (width - gutter - em * .8 - wanted) / 2);
  // Two columns need room for real words. Without it, put one translation under the other.
  stacked = hasOther() && (full - gap) / 2 < fm.averageCharWidth() * 20;
  colWidth = qMax<qreal>(em * 3, hasOther() && !stacked ? (wanted - gap) / 2 : wanted);
  const qreal lead = em * 1.26, pad = em * .26;
  header = hasOther() && !stacked ? em * 1.5 : 0;
  qreal y = em * .6 + header;
  for (auto &r : rows) {
    r.y = y;
    r.height = lead;
    r.second = 0;
    for (int c = 0; c < 2; c++) {
      r.layout[c].reset();
      if (cols[c].edition.isEmpty()) continue;
      const QString shown = r.text[c].isEmpty() ? "[No separate verse in " + cols[c].edition + "]" : r.text[c];
      auto l = std::make_unique<QTextLayout>(shown, font);
      QTextOption opt;
      opt.setWrapMode(QTextOption::WrapAtWordBoundaryOrAnywhere);
      l->setTextOption(opt);
      l->setCacheEnabled(true);
      l->beginLayout();
      qreal h = 0;
      while (true) {
        QTextLine line = l->createLine();
        if (!line.isValid()) break;
        line.setLineWidth(colWidth);
        const qreal room = qMax(lead, line.height());   // a tall borrowed font must not run into the next line
        line.setPosition({0, h + (room - line.height()) / 2});
        h += room;
      }
      l->endLayout();
      if (stacked && c) r.second = r.height + em * .35, r.height = r.second + h;
      else r.height = qMax(r.height, h);
      r.layout[c] = std::move(l);
    }
    r.height += pad * 2;
    y += r.height;
  }
  verticalScrollBar()->setSingleStep(int(lead));
  verticalScrollBar()->setPageStep(viewport()->height());
  verticalScrollBar()->setRange(0, qMax(0, int(y + em * .8) - viewport()->height()));
}

int VerseView::rowAt(qreal y) const {
  const auto it = std::upper_bound(rows.begin(), rows.end(), y, [](qreal v, const Row &r) { return v < r.y; });
  return int(it - rows.begin()) - 1;
}

VerseView::Spot VerseView::spotAt(const QPoint &pos, bool nearest) const {
  Spot s;
  const qreal y = pos.y() + verticalScrollBar()->value();
  int i = rowAt(y);
  if (nearest) i = qBound(0, i, int(rows.size()) - 1);
  if (i < 0 || (!nearest && y >= rows[i].y + rows[i].height)) return s;
  s.row = i;
  s.col = !hasOther() ? 0 : stacked ? y >= layoutPos(rows[i], 1).y() - 2 : pos.x() >= columnX(1) - gap / 2;
  const auto &r = rows[i];
  const auto *l = r.layout[s.col].get();
  if (!l || r.text[s.col].isEmpty()) return s;
  const QPointF at = layoutPos(r, s.col);
  const qreal x = pos.x() - at.x(), ly = y - at.y();
  int n = 0;
  while (n + 1 < l->lineCount() && ly >= l->lineAt(n + 1).y() - 1) n++;
  const QTextLine line = l->lineAt(n);
  s.at = line.xToCursor(x, nearest ? QTextLine::CursorBetweenCharacters : QTextLine::CursorOnCharacter);
  s.onText = x >= 0 && x <= line.naturalTextWidth() && ly >= 0 && ly < line.y() + line.height() + 2;
  return s;
}

QRectF VerseView::penRect(const Row &r) const {
  const qreal em = QFontMetricsF(Theme::reading(points)).height();
  return {columnX(0) + colWidth * (hasOther() && !stacked ? 2 : 1) + (stacked ? 0 : gap) + em * .12, r.y - verticalScrollBar()->value() + em * .28, em * .85, em * .95};
}

void VerseView::paintEvent(QPaintEvent *e) {
  const Theme &t = Theme::now();
  QPainter p(viewport());
  p.fillRect(e->rect(), t.base);
  if (rows.empty()) return;
  const qreal top = verticalScrollBar()->value();
  const QFont font = Theme::reading(points);
  const qreal em = QFontMetricsF(font).height(), pad = em * .26, lead = em * 1.26;
  QFont number = Theme::ui(1.0, true);
  number.setPointSizeF(points * .68);
  if (header > 0 && top < header + em) {        // name the two columns
    p.setFont(Theme::ui(.95, true));
    p.setPen(t.subheading);
    for (int c = 0; c < 2; c++) p.drawText(QRectF(columnX(c), em * .4 - top, colWidth, header), Qt::AlignLeft | Qt::AlignVCenter, cols[c].edition);
  }
  const Matcher matcher(find);
  const GoldWord gold = study.gold();
  const Spot from = std::min(anchor, head), to = std::max(anchor, head);
  const bool selecting = from.row >= 0 && !(from.row == to.row && from.at == to.at);
  for (int i = qMax(0, rowAt(top + e->rect().top())); i < int(rows.size()); i++) {
    const Row &r = rows[i];
    const qreal y = r.y - top;
    if (y > e->rect().bottom()) break;
    const Ref ref{range.b, range.c, r.n};
    const Mark mark = study.mark(ref);
    const QRectF band(margin, y, viewport()->width() - margin * 2, r.height);
    const QRectF body(columnX(0) - em * .3, y + 1, colWidth * (hasOther() && !stacked ? 2 : 1) + (stacked ? 0 : gap) + em * .6, r.height - 2);
    if (r.n == cur) p.fillRect(band.toRect(), t.wash);
    if (!mark.highlight.isEmpty()) {
      p.fillRect(body.toRect(), t.highlightWash(mark.highlight));
      p.fillRect(QRectF(body.left(), body.top(), qMax(2.0, em * .12), body.height()).toRect(), t.highlight(mark.highlight));
    }
    // The bar marks the verse you are on. A verse with a note keeps it.
    if (r.n == cur || !mark.note.isEmpty()) p.fillRect(QRectF(margin, y, qMax(2.0, em * .1), r.height).toRect(), t.accent);
    // Verse number, with a small sign for a bookmark or a note
    p.setFont(number);
    p.setPen(r.n == cur ? t.accent : t.number);
    const QRectF num(margin, y + pad, gutter - em * .62, lead);
    p.drawText(num, Qt::AlignRight | Qt::AlignVCenter, QString::number(r.n));
    if (mark.bookmark || !mark.note.isEmpty()) {
      const bool noted = !mark.note.isEmpty(), both = mark.bookmark && noted;
      const qreal s = em * .28, x = margin + em * .22, tall = s * 1.4, middle = y + pad + lead / 2;
      p.save();
      p.setRenderHint(QPainter::Antialiasing);
      if (mark.bookmark) {
        p.save();
        p.translate(x, middle - (both ? tall + s * .2 : tall / 2));
        p.setPen(Qt::NoPen);
        p.setBrush(t.goldText);
        p.drawPolygon(QPolygonF({{0, 0}, {s, 0}, {s, tall}, {s / 2, tall * .74}, {0, tall}}));
        p.restore();
      }
      if (noted) {       // lines of writing
        p.translate(x, middle + (both ? s * .2 : -tall / 2));
        p.setPen(QPen(t.accent, qMax(1.3, em * .06), Qt::SolidLine, Qt::RoundCap));
        for (int k = 0; k < 3; k++) p.drawLine(QPointF(0, tall * (.16 + k * .34)), QPointF(k == 2 ? s * .6 : s, tall * (.16 + k * .34)));
      }
      p.restore();
    }
    for (int c = 0; c < 2; c++) {
      const auto *l = r.layout[c].get();
      if (!l) continue;
      QList<QTextLayout::FormatRange> formats;
      const auto add = [&](int start, int length, const QColor &bg, const QColor &fg) {
        QTextLayout::FormatRange f;
        f.start = start;
        f.length = length;
        f.format.setBackground(bg);
        if (fg.isValid()) f.format.setForeground(fg);
        formats << f;
      };
      if (r.text[c].isEmpty()) {
        QTextLayout::FormatRange f;
        f.start = 0;
        f.length = l->text().size();
        f.format.setForeground(t.dim);
        formats << f;
      }
      if (!matcher.isEmpty())
        for (const auto &s : matcher.spans(r.text[c])) add(s.first, s.second, t.highlightWash("Orange"), t.text);
      if (gold.ok() && gold.ref == ref && gold.edition == cols[c].edition && r.text[c].mid(gold.at, gold.word.size()) == gold.word)
        add(gold.at, gold.word.size(), t.gold, t.onGold);
      if (selecting && c == anchor.col && i >= from.row && i <= to.row) {
        const int a = i == from.row ? from.at : 0, b = i == to.row ? to.at : l->text().size();
        if (b > a) add(a, b - a, palette().color(QPalette::Highlight), palette().color(QPalette::HighlightedText));
      }
      p.setPen(stacked && c ? t.dim : t.text);
      l->draw(&p, layoutPos(r, c) - QPointF(0, top), formats);
    }
    if (hover == i && pointer) {   // the pen beside a verse
      const QRectF pen = penRect(r);
      const Mark m = mark;
      p.save();
      p.setRenderHint(QPainter::Antialiasing);
      p.translate(pen.center());
      p.rotate(45);
      const qreal w = em * .2, h = em * .62;
      p.setPen(QPen(t.dim, 1.2));
      p.setBrush(t.highlight(m.highlight.isEmpty() ? study.setting("pen", "Yellow") : m.highlight));
      p.drawPolygon(QPolygonF({{-w / 2, -h / 2}, {w / 2, -h / 2}, {w / 2, h * .22}, {0, h / 2}, {-w / 2, h * .22}}));
      p.restore();
    }
  }
}

void VerseView::resizeEvent(QResizeEvent *e) {
  if (e->size().width() != e->oldSize().width()) emit widthChanged();
  QAbstractScrollArea::resizeEvent(e);
  // Keep the same verse at the top when the window changes width.
  const int i = rows.empty() ? -1 : qMax(0, rowAt(verticalScrollBar()->value()));
  const qreal offset = i < 0 ? 0 : (verticalScrollBar()->value() - rows[i].y) / qMax<qreal>(1, rows[i].height);
  relayout();
  if (i >= 0 && verticalScrollBar()->value() > 0) verticalScrollBar()->setValue(int(rows[i].y + offset * rows[i].height));
}
void VerseView::scrollContentsBy(int, int) { trackPointer(); viewport()->update(); }
// The page can move while the mouse stays still. Look again, so a shortcut
// always acts on the verse that is under the mouse now.
void VerseView::trackPointer() {
  if (!pointer) return;
  const Spot s = viewport()->rect().contains(mouse) ? spotAt(mouse, false) : Spot{};
  hover = s.row;
  hoverCol = s.col;
}
bool VerseView::viewportEvent(QEvent *e) {
  if (e->type() == QEvent::Leave) { hover = hoverCol = -1; pointer = false; viewport()->update(); }   // to the scroll bar, for one
  if (e->type() == QEvent::Wheel) { mouse = static_cast<QWheelEvent *>(e)->position().toPoint(); pointer = true; }
  if (e->type() == QEvent::ToolTip) {
    auto *h = static_cast<QHelpEvent *>(e);
    const Spot s = spotAt(h->pos(), false);
    const GoldWord g = study.gold();
    if (s.onText && g.ok() && g.ref == Ref{range.b, range.c, rows[s.row].n} && g.edition == cols[s.col].edition && s.at >= g.at && s.at < g.at + g.word.size())
      QToolTip::showText(h->globalPos(), "Your place. Selah opens to this word next time.\nPress K on it to clear it, or on another word to move it.", viewport());
    else if (s.row >= 0 && h->pos().x() < columnX(0) && !study.mark({range.b, range.c, rows[s.row].n}).note.isEmpty()) {
      const QString words = study.mark({range.b, range.c, rows[s.row].n}).note.simplified();
      QToolTip::showText(h->globalPos(), "<p>" + (words.size() > 240 ? words.left(239) + "…" : words).toHtmlEscaped() + "</p>", viewport());
    } else QToolTip::hideText();
    return true;
  }
  return QAbstractScrollArea::viewportEvent(e);
}
GoldWord VerseView::wordHere() const {
  if (rows.empty()) return {};
  Spot s;
  if (pointer) s = spotAt(mouse, false);
  const bool mouseWord = s.row >= 0 && s.onText;
  const int row = s.row >= 0 ? s.row : cur - range.first;
  const Row &r = rows[row];
  int col = s.row >= 0 ? s.col : hasOther() ? curCol : 0;
  if (r.text[col].isEmpty()) col = 0;
  auto it = token().globalMatch(r.text[col]);
  while (it.hasNext()) {
    const auto m = it.next();
    if (mouseWord && s.at >= m.capturedEnd()) continue;    // take this word, or the next one after a space
    return {cols[col].edition, m.captured(), {range.b, range.c, r.n}, int(m.capturedStart())};
  }
  return {};
}
void VerseView::changeEvent(QEvent *e) {
  if (e->type() == QEvent::PaletteChange || e->type() == QEvent::FontChange) { relayout(); viewport()->update(); }
  QAbstractScrollArea::changeEvent(e);
}

void VerseView::ensureVisible(int i, bool center) {
  if (i < 0 || i >= int(rows.size())) return;
  auto *bar = verticalScrollBar();
  const Row &r = rows[i];
  const int h = viewport()->height();
  if (r.y >= bar->value() && r.y + r.height <= bar->value() + h) return;
  if (center) bar->setValue(int(r.y - h * .3));
  else if (r.y < bar->value()) bar->setValue(int(r.y - r.height * .3));
  else bar->setValue(int(r.y + r.height * 1.3 - h));
}
void VerseView::setCurrent(int verse, bool center, bool scroll) {
  if (rows.empty()) return;
  verse = qBound(range.first, verse, range.last);
  const bool changed = verse != cur;
  cur = verse;
  if (scroll) ensureVisible(cur - range.first, center);
  viewport()->update();
  if (changed) emit currentChanged(cur);
}
int VerseView::targetColumn() const {
  if (!hasOther()) return 0;
  return pointer && hover >= 0 && hoverCol >= 0 ? hoverCol : curCol;
}
int VerseView::target() const { return pointer && hover >= 0 && hover < int(rows.size()) ? rows[hover].n : cur; }

QString VerseView::selectedText() const {
  const Spot from = std::min(anchor, head), to = std::max(anchor, head);
  if (from.row < 0) return {};
  QStringList out;
  for (int i = from.row; i <= to.row; i++) {
    const QString &s = rows[i].text[anchor.col];
    const int a = i == from.row ? from.at : 0, b = i == to.row ? to.at : s.size();
    out << s.mid(a, b - a);
  }
  return out.join(' ').trimmed();
}
void VerseView::selectAll() {
  if (rows.empty()) return;
  const int col = anchor.row < 0 ? targetColumn() : anchor.col;
  anchor = {0, col, 0, true};
  head = {int(rows.size()) - 1, col, int(rows.back().text[col].size()), true};
  viewport()->update();
}

void VerseView::mousePressEvent(QMouseEvent *e) {
  if (e->button() != Qt::LeftButton || rows.empty()) return;
  anchor = head = spotAt(e->pos(), true);
  dragging = false;
  viewport()->update();
}
void VerseView::mouseMoveEvent(QMouseEvent *e) {
  if (rows.empty()) return;
  pointer = true;
  mouse = e->pos();
  const Spot s = spotAt(e->pos(), false);
  if (s.row != hover || s.col != hoverCol) { hover = s.row; hoverCol = s.col; viewport()->update(); }
  const bool pen = s.row >= 0 && penRect(rows[s.row]).contains(e->pos());
  viewport()->setCursor(s.onText ? Qt::IBeamCursor : pen ? Qt::PointingHandCursor : Qt::ArrowCursor);
  if (e->buttons() & Qt::LeftButton && anchor.row >= 0) {
    const int col = anchor.col;
    Spot h = spotAt(e->pos(), true);
    if (h.col != col) h = {h.row, col, h.col > col ? int(rows[h.row].text[col].size()) : 0, true};
    if (!(h.row == anchor.row && h.at == anchor.at)) dragging = true;
    head = h;
    if (e->pos().y() < 0) verticalScrollBar()->setValue(verticalScrollBar()->value() - 20);
    if (e->pos().y() > viewport()->height()) verticalScrollBar()->setValue(verticalScrollBar()->value() + 20);
    viewport()->update();
  }
}
void VerseView::mouseReleaseEvent(QMouseEvent *e) {
  if (e->button() != Qt::LeftButton || rows.empty()) return;
  if (std::exchange(doubled, false)) return;
  if (dragging) { dragging = false; return; }
  anchor = head = {};
  // A click after keyboard navigation need not have a preceding mouse move.
  pointer = true;
  mouse = e->pos();
  const Spot s = spotAt(mouse, false);
  hover = s.row;
  hoverCol = s.col;
  if (s.row < 0) { viewport()->update(); return; }
  const Row &r = rows[s.row];
  if (penRect(r).contains(e->pos())) { emit penClicked(r.n); return; }
  curCol = s.col;
  setCurrent(r.n, false, false);   // don't move the page under the mouse
}
// Double-click selects a word to copy.
void VerseView::mouseDoubleClickEvent(QMouseEvent *e) {
  doubled = true;
  const Spot s = spotAt(e->pos(), false);
  if (s.row < 0 || !s.onText) return;
  auto it = token().globalMatch(rows[s.row].text[s.col]);
  while (it.hasNext()) {
    const auto m = it.next();
    if (s.at < m.capturedStart() || s.at >= m.capturedEnd()) continue;
    anchor = {s.row, s.col, int(m.capturedStart()), true};
    head = {s.row, s.col, int(m.capturedEnd()), true};
    viewport()->update();
    return;
  }
}
void VerseView::leaveEvent(QEvent *) { hover = hoverCol = -1; pointer = false; viewport()->update(); }
void VerseView::contextMenuEvent(QContextMenuEvent *e) {
  pointer = e->reason() == QContextMenuEvent::Mouse;
  if (pointer) {
    mouse = viewport()->mapFromGlobal(e->globalPos());
    trackPointer();
  }
  emit menuRequested(target(), targetColumn(), e->globalPos());
}
void VerseView::keyPressEvent(QKeyEvent *e) {
  const auto moveTo = [this](int verse) {
    pointer = false;
    anchor = head = {};
    setCurrent(verse);
  };
  switch (e->key()) {
    case Qt::Key_Down: moveTo(cur + 1); break;
    case Qt::Key_Up: moveTo(cur - 1); break;
    case Qt::Key_Left:
    case Qt::Key_Right:
      if (e->modifiers() & ~Qt::KeypadModifier) { e->ignore(); break; }
      if (!e->isAutoRepeat()) emit stepped(e->key() == Qt::Key_Left ? -1 : 1);
      break;
    case Qt::Key_Home: moveTo(range.first); break;
    case Qt::Key_End: moveTo(range.last); break;
    case Qt::Key_Space: verticalScrollBar()->triggerAction(e->modifiers() & Qt::ShiftModifier ? QScrollBar::SliderPageStepSub : QScrollBar::SliderPageStepAdd); break;
    default: e->ignore();
  }
}

QString VerseView::overlaps() const {
  QString out;
  for (const Row &r : rows) {
    QList<QRectF> lines;
    for (int c = 0; c < 2; c++) {
      if (!r.layout[c]) continue;
      for (int i = 0; i < r.layout[c]->lineCount(); i++) {
        const QTextLine l = r.layout[c]->lineAt(i);
        const QRectF box(layoutPos(r, c) + QPointF(l.x(), l.y() + l.height() * .2), QSizeF(l.naturalTextWidth(), l.height() * .6));
        if (box.right() > viewport()->width()) out += QString("verse %1 runs off the page; ").arg(r.n);
        if (box.bottom() > r.y + r.height) out += QString("verse %1 runs into the next; ").arg(r.n);
        for (const auto &other : lines) if (other.intersects(box)) out += QString("verse %1 overlaps itself; ").arg(r.n);
        lines << box;
      }
    }
  }
  return out;
}
