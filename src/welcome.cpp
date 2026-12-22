#include "welcome.h"
#include "theme.h"
#include "phantomcolor.h"
#include <QApplication>
#include <QCheckBox>
#include <QGridLayout>
#include <QLabel>
#include <QPainter>
#include <QMouseEvent>
#include <QPushButton>
#include <QScreen>
#include <QScrollArea>
#include <QScrollBar>
#include <QTimer>
#include <QWindow>

using Phantom::lerpQColor;

namespace {
// Calm colors: a raised, slightly tinted panel. Nothing bright, and no strong color
// behind the words. The dimmed window around it is what makes it stand out.
struct Look { QColor back, band, edge, text, soft, head, key, keyEdge, button; };
Look look() {
  const Theme &t = Theme::now();
  Look l;
  if (t.dark) {
    l.back = lerpQColor(lerpQColor(t.window, t.text, .035), t.selection, .07);
    l.band = lerpQColor(l.back, t.selection, .20);
    l.edge = lerpQColor(l.back, t.accent, .38);
    l.text = lerpQColor(t.text, l.back, .10);
    l.soft = lerpQColor(t.text, l.back, .27);
    l.head = lerpQColor(t.heading, l.text, .30);
    l.key = lerpQColor(t.window, t.base, .5);
    l.keyEdge = lerpQColor(l.back, t.text, .16);
    l.button = lerpQColor(t.selection, l.back, .18);
  } else {
    l.back = QColor("#f4ecd9");
    l.band = QColor("#e9dfc6");
    l.edge = QColor("#b3a27f");
    l.text = t.text;
    l.soft = QColor("#5f5342");
    l.head = QColor("#7d4a22");
    l.key = QColor("#fbf6ea");
    l.keyEdge = QColor("#cdbf9f");
    l.button = QColor("#3f6f90");
  }
  return l;
}
// A small drawing of a key.
class Keycap : public QWidget {
public:
  explicit Keycap(const QString &t) : text(t) {
    setFont(Theme::ui(.95, true));
    const QFontMetrics fm(font());
    const bool arrow = QStringList{"Up", "Down", "Left", "Right"}.contains(t);
    setFixedSize(arrow ? fm.height() + 10 : qMax(fm.height() + 10, fm.horizontalAdvance(t) + 16), fm.height() + 9);
    setAccessibleName(t);
  }
protected:
  void paintEvent(QPaintEvent *) override {
    const Look l = look();
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    p.setPen(QPen(l.keyEdge, 1));
    p.setBrush(l.keyEdge);
    p.drawRoundedRect(QRectF(.5, 2.5, width() - 1, height() - 3), 4, 4);
    p.setBrush(l.key);
    p.drawRoundedRect(QRectF(.5, .5, width() - 1, height() - 3), 4, 4);
    p.setFont(font());
    p.setPen(l.text);
    static const QStringList arrows{"Right", "Down", "Left", "Up"};
    const int way = arrows.indexOf(text);
    if (way < 0) { p.drawText(QRect(0, 0, width(), height() - 2), Qt::AlignCenter, text); return; }
    // Draw arrows, because not every font has them.
    p.translate(width() / 2.0, (height() - 2) / 2.0);
    p.rotate(way * 90);
    const qreal a = fontMetrics().height() * .3;
    p.setPen(QPen(l.text, 1.5, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
    p.drawLine(QPointF(-a, 0), QPointF(a, 0));
    p.drawPolyline(QPolygonF({{a * .25, -a * .7}, {a, 0}, {a * .25, a * .7}}));
  }
private:
  QString text;
};
class Shade : public QWidget {
public:
  using QWidget::QWidget;
protected:
  void paintEvent(QPaintEvent *) override { QPainter(this).fillRect(rect(), QColor(0, 0, 0, Theme::now().dark ? 135 : 95)); }
};
// The colored strip at the top. Drag it to move the window.
class Band : public QWidget {
protected:
  void paintEvent(QPaintEvent *) override { QPainter(this).fillRect(rect(), look().band); }
  void mousePressEvent(QMouseEvent *e) override {
    if (e->button() == Qt::LeftButton && window()->windowHandle()) window()->windowHandle()->startSystemMove();
  }
};
class Cross : public QAbstractButton {
public:
  Cross() {
    setFixedSize(34, 30);
    setAccessibleName("Close");
    setToolTip("Close (Esc)");
    setFocusPolicy(Qt::NoFocus);
  }
protected:
  void enterEvent(QEnterEvent *) override { update(); }
  void leaveEvent(QEvent *) override { update(); }
  void paintEvent(QPaintEvent *) override {
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    if (underMouse()) { p.setPen(Qt::NoPen); p.setBrush(lerpQColor(look().band, look().text, isDown() ? .25 : .14)); p.drawRoundedRect(rect(), 4, 4); }
    p.setPen(QPen(look().soft, 1.5, Qt::SolidLine, Qt::RoundCap));
    const QPointF c = QRectF(rect()).center();
    p.drawLine(c - QPointF(5, 5), c + QPointF(5, 5));
    p.drawLine(c - QPointF(5, -5), c + QPointF(5, -5));
  }
};
// One thing worth knowing: a short name, then a sentence or two.
QLayout *tip(const QString &name, const QString &words) {
  auto *v = new QVBoxLayout;
  v->setSpacing(3);
  auto *a = new QLabel(name), *b = new QLabel("<p style='line-height:128%;margin:0'>" + words.toHtmlEscaped() + "</p>");
  a->setFont(Theme::ui(1.0, true));
  b->setObjectName("dim");
  b->setWordWrap(true);
  v->addWidget(a);
  v->addWidget(b);
  v->addStretch(1);
  return v;
}
using Rows = QList<QPair<QStringList, QString>>;
QLayout *table(const QString &title, const Rows &rows) {
  auto *g = new QGridLayout;
  g->setHorizontalSpacing(12);
  g->setVerticalSpacing(8);
  auto *head = new QLabel(title);
  head->setFont(Theme::ui(1.05, true));
  head->setObjectName("head");
  g->addWidget(head, 0, 0, 1, 2);
  int n = 1;
  for (const auto &r : rows) {
    auto *keys = new QHBoxLayout;
    keys->setSpacing(4);
    keys->addStretch(1);
    for (const auto &k : r.first) {
      if (k == "hold" || k == "to") { auto *l = new QLabel(k); l->setObjectName("dim"); keys->addWidget(l); }
      else keys->addWidget(new Keycap(k));
    }
    g->addLayout(keys, n, 0);
    g->addWidget(new QLabel(r.second), n++, 1);
  }
  g->setColumnStretch(1, 1);
  g->setRowStretch(n, 1);
  return g;
}
}

Welcome::Welcome(Study &study, QWidget *parent) : QDialog(parent, Qt::Dialog | Qt::FramelessWindowHint) {
  setAttribute(Qt::WA_DeleteOnClose);
  setWindowTitle("Welcome to Selah");
  const Look l = look();
  QPalette own = QApplication::palette();
  own.setColor(QPalette::Window, l.back);
  own.setColor(QPalette::WindowText, l.text);
  setPalette(own);
  setStyleSheet(QString("QLabel{color:%1} QLabel#dim{color:%2} QLabel#head{color:%3} QCheckBox{color:%1} QFrame#thin{background:%4;border:0}")
    .arg(l.text.name(), l.soft.name(), l.head.name(), l.keyEdge.name()));
  auto *outer = new QVBoxLayout(this);
  outer->setContentsMargins(1, 1, 1, 1);       // room for the outline
  outer->setSpacing(0);

  // The top and bottom always stay in view. Only the middle scrolls, and only on a small screen.
  band = new Band;
  auto *top = new QHBoxLayout(band);
  top->setContentsMargins(26, 14, 12, 14);
  top->setSpacing(14);
  auto *logo = new QLabel;
  logo->setPixmap(Theme::mark(34, parent->devicePixelRatioF()));
  auto *hello = new QLabel("Welcome to Selah");
  hello->setFont(Theme::ui(1.5));
  auto *sub = new QLabel("A few things that make reading easier.");
  sub->setObjectName("dim");
  auto *words = new QVBoxLayout;
  words->setSpacing(2);
  words->addWidget(hello);
  words->addWidget(sub);
  auto *cross = new Cross;
  cross->setObjectName("cross");
  connect(cross, &QAbstractButton::clicked, this, &QDialog::reject);
  top->addWidget(logo);
  top->addLayout(words, 1);
  top->addWidget(cross, 0, Qt::AlignTop);
  outer->addWidget(band);

  middle = new QWidget;
  auto *v = new QVBoxLayout(middle);
  v->setContentsMargins(26, 20, 26, 20);
  v->setSpacing(18);
  lists = new QBoxLayout(QBoxLayout::LeftToRight);
  lists->setSpacing(36);
  lists->addLayout(table("Point at a verse, then press", {
    {{"C"}, "Highlight it. Press again to remove"},
    {{"1", "to", "6"}, "Pick a color. 0 clears it"},
    {{"K"}, "Save your place at this word"},
    {{"M"}, "Bookmark it"},
    {{"I"}, "Write a note"},
    {{"Y", "Y"}, "Copy it with its reference"},
    {{"hold", "E"}, "See it in a modern translation"}}), 1);
  lists->addLayout(table("Get around", {
    {{"Up", "Down"}, "Previous or next verse"},
    {{"Left", "Right"}, "Previous or next chapter"},
    {{"G"}, "Go to a passage, like John 3:16"},
    {{"/"}, "Search the whole Bible"},
    {{"B"}, "Switch between the Bible and your last tab"},
    {{"U"}, "Show or hide commentary and notes"},
    {{"Ctrl", "+"}, "Bigger text. Ctrl and − makes it smaller"}}), 1);
  v->addLayout(lists);
  auto *thin = new QFrame;
  thin->setObjectName("thin");
  thin->setFixedHeight(1);
  v->addWidget(thin);

  auto *know = new QLabel("Good to know");
  know->setFont(Theme::ui(1.05, true));
  know->setObjectName("head");
  tips = new QBoxLayout(QBoxLayout::LeftToRight);
  tips->setSpacing(36);
  auto *left = new QVBoxLayout, *right = new QVBoxLayout;
  for (auto *x : {left, right}) { x->setSpacing(14); tips->addLayout(x, 1); }
  left->addLayout(tip("Selah remembers your place", "Press K on a word to turn it gold. Selah opens there next time, in the same translation. Shift+K takes you back to it, and K on the gold word clears it."));
  left->addLayout(tip("Compare two translations", "Choose a second one from Compare, above the text, and read them together, verse by verse."));
  left->addStretch(1);
  right->addLayout(tip("Your notes save as you type", "They stay on this computer. To keep a copy, choose File, then Save a study backup."));
  right->addLayout(tip("Make it comfortable", "Pick colors in the Theme menu. Font − and + are at the bottom of the window."));
  right->addStretch(1);
  auto *section = new QVBoxLayout;
  section->setSpacing(10);
  section->addWidget(know);
  section->addLayout(tips);
  v->addLayout(section);

  scroll = new QScrollArea;
  scroll->setFrameShape(QFrame::NoFrame);
  scroll->setWidgetResizable(true);
  scroll->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
  scroll->setFocusPolicy(Qt::NoFocus);
  scroll->setWidget(middle);
  outer->addWidget(scroll, 1);

  foot = new QWidget;
  auto *bottom = new QHBoxLayout(foot);
  bottom->setContentsMargins(26, 12, 26, 16);
  auto *never = new QCheckBox("Don’t show this again");
  never->setChecked(!wanted(study));
  // Save as soon as it changes, so it counts however this window is closed.
  connect(never, &QCheckBox::toggled, this, [&study](bool on) { study.setSetting("welcome", on ? "0" : "1"); });
  more = new QLabel("Find this again under Help.");
  more->setObjectName("dim");
  auto *start = new QPushButton("Start reading");
  start->setDefault(true);
  Theme::primary(start);
  start->setMinimumWidth(130);
  connect(start, &QPushButton::clicked, this, &QDialog::accept);
  bottom->addWidget(never);
  bottom->addSpacing(14);
  bottom->addWidget(more, 1);
  bottom->addStretch();
  bottom->addWidget(start);
  outer->addWidget(foot);
  start->setFocus();
  Theme::spread(this);
  for (QWidget *x : std::initializer_list<QWidget *>{middle, scroll, scroll->viewport(), foot}) x->setPalette(own);
  QPalette p = start->palette();
  for (auto g : {QPalette::Active, QPalette::Inactive}) { p.setColor(g, QPalette::Button, l.button); p.setColor(g, QPalette::ButtonText, QColor("#f7f4ec")); }
  start->setPalette(p);
  p = never->palette();
  p.setColor(QPalette::Base, l.key);
  p.setColor(QPalette::WindowText, l.text);
  never->setPalette(p);
  fit();
}
// As large as its words need, but never larger than the screen. One column if two don't fit.
void Welcome::fit() {
  QScreen *on = isVisible() ? screen() : parentWidget()->screen();
  const QRect area = on->availableGeometry().adjusted(12, 12, -12, -12);
  for (auto *x : {lists, tips}) x->setDirection(QBoxLayout::LeftToRight);
  more->show();
  if (middle->sizeHint().width() + 2 > area.width()) for (auto *x : {lists, tips}) x->setDirection(QBoxLayout::TopToBottom);
  if (foot->sizeHint().width() + 2 > area.width()) more->hide();
  int w = std::max({middle->sizeHint().width(), foot->sizeHint().width(), band->sizeHint().width()}) + 2;
  const int fixed = band->sizeHint().height() + foot->sizeHint().height() + 2;
  const auto tall = [&](int width) { middle->layout()->activate(); return middle->layout()->hasHeightForWidth() ? middle->layout()->totalHeightForWidth(width) : middle->sizeHint().height(); };
  int h = fixed + tall(qMin(w, area.width()) - 2);
  if (h > area.height()) {
    w += scroll->verticalScrollBar()->sizeHint().width();
    h = area.height();
  }
  setFixedSize(qMin(w, area.width()), h);
  QRect at(QPoint(), size());
  at.moveCenter(parentWidget()->window()->frameGeometry().center());
  at.moveLeft(qBound(area.left(), at.left(), area.right() + 1 - at.width()));
  at.moveTop(qBound(area.top(), at.top(), area.bottom() + 1 - at.height()));
  move(at.topLeft());
}
void Welcome::keyPressEvent(QKeyEvent *e) {
  static const QHash<int, QAbstractSlider::SliderAction> steps{{Qt::Key_Up, QAbstractSlider::SliderSingleStepSub}, {Qt::Key_Down, QAbstractSlider::SliderSingleStepAdd},
    {Qt::Key_PageUp, QAbstractSlider::SliderPageStepSub}, {Qt::Key_PageDown, QAbstractSlider::SliderPageStepAdd},
    {Qt::Key_Home, QAbstractSlider::SliderToMinimum}, {Qt::Key_End, QAbstractSlider::SliderToMaximum}};
  if (steps.contains(e->key())) scroll->verticalScrollBar()->triggerAction(steps[e->key()]);
  else QDialog::keyPressEvent(e);
}
Welcome::~Welcome() {
  if (shade) shade->deleteLater();
}
void Welcome::showEvent(QShowEvent *e) {
  QDialog::showEvent(e);
  QWidget *under = parentWidget()->window();
  if (!shade) {
    shade = new Shade(under);
    shade->setObjectName("shade");
    under->installEventFilter(this);
  }
  shade->setGeometry(under->rect());
  shade->raise();
  shade->show();
  if (!placed) {
    placed = true;
    connect(windowHandle(), &QWindow::screenChanged, this, [this](QScreen *now) {
      connect(now, &QScreen::availableGeometryChanged, this, &Welcome::fit, Qt::UniqueConnection);
      QTimer::singleShot(0, this, &Welcome::fit);
    });
    connect(screen(), &QScreen::availableGeometryChanged, this, &Welcome::fit, Qt::UniqueConnection);
  }
}
bool Welcome::eventFilter(QObject *o, QEvent *e) {
  if (e->type() == QEvent::Resize && shade) shade->setGeometry(static_cast<QWidget *>(o)->rect());
  return QDialog::eventFilter(o, e);
}
void Welcome::paintEvent(QPaintEvent *) {
  const Look l = look();
  QPainter p(this);
  p.fillRect(rect(), l.edge);
  p.fillRect(rect().adjusted(1, 1, -1, -1), l.back);
}
