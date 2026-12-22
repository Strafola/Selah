#include "theme.h"
#include "phantomcolor.h"
#include <QApplication>
#include <QCheckBox>
#include <QHash>
#include <QPainter>
#include <QPainterPath>
#include <QPalette>
#include <QPixmap>
#include <QRadioButton>
#include <QStyleHints>
#include <QToolTip>
#include <QWidget>

using Phantom::Hsl;
using Phantom::lerpQColor;

namespace {
Theme theme;
QColor shift(const QColor &c, qreal lightness) {
  Hsl h = Hsl::ofQColor(c);
  h.l = Phantom::saturate(h.l + lightness);
  return h.toQColor();
}
struct Base { const char *id; bool dark; const char *window, *base, *text, *accent, *selection, *heading, *subheading, *link, *gold; };
const Base bases[] = {
  // Slate blue with amber, its opposite: a lamp in a dark room.
  {"lamplight", true, "#202a33", "#172028", "#e7e4db", "#7fbbe6", "#2d6288", "#f3bd78", "#e79f7f", "#8fc6f0", "#f5c66b"},
  // Olive green with clay red
  {"olive", true, "#232c26", "#19201b", "#e8e6da", "#92cb9c", "#386b48", "#eea68f", "#e2bd85", "#9ccfe0", "#f0c86f"},
  // Plum with soft yellow
  {"vineyard", true, "#2c2532", "#201a25", "#ebe5e6", "#c8a9ea", "#6b4a8c", "#e8d283", "#ec9fb4", "#a9bff4", "#f3cc70"},
  // Cream paper with ink blue
  {"parchment", false, "#eadfc8", "#fbf5e6", "#33291d", "#23608c", "#2f6a96", "#8a4312", "#9a3b2e", "#1c5c90", "#f2c96c"}};
const Base &find(const QString &id) {
  for (const auto &b : bases) if (id == QLatin1String(b.id)) return b;
  return bases[0];
}
Theme make(const Base &b) {
  Theme t;
  t.dark = b.dark;
  t.window = QColor(b.window); t.base = QColor(b.base); t.text = QColor(b.text); t.accent = QColor(b.accent);
  t.selection = QColor(b.selection); t.onSelection = Qt::white;
  t.heading = QColor(b.heading); t.subheading = QColor(b.subheading); t.link = QColor(b.link); t.quote = t.accent;
  t.gold = QColor(b.gold); t.onGold = QColor("#211703");
  t.dim = lerpQColor(t.text, t.base, t.dark ? .52 : .11);
  t.faint = lerpQColor(t.text, t.base, t.dark ? .70 : .14);
  t.goldText = t.dark ? t.gold : QColor("#7f5500");
  t.number = t.goldText;
  t.line = shift(t.window, t.dark ? .10 : -.12);
  t.wash = lerpQColor(t.base, t.accent, t.dark ? .03 : .13);
  t.quiet = lerpQColor(t.base, t.selection, t.dark ? .40 : .22);
  return t;
}
}

const QList<Theme::Choice> &Theme::choices() {
  static const QList<Choice> list{{"lamplight", "Lamplight", "Dark slate blue with warm amber"}, {"olive", "Olive grove", "Dark green with clay red"},
    {"vineyard", "Vineyard", "Dark plum with soft yellow"}, {"parchment", "Parchment", "Light cream with ink blue"}};
  return list;
}
QIcon Theme::swatch(const QString &id) {
  const Base &b = find(id);
  QIcon icon;
  for (qreal ratio : {1.0, 1.5, 2.0}) {
    QPixmap pm(QSize(16, 16) * ratio);
    pm.setDevicePixelRatio(ratio);
    pm.fill(Qt::transparent);
    QPainter p(&pm);
    p.setRenderHint(QPainter::Antialiasing);
    p.setPen(QPen(QColor(b.accent), 1));
    p.setBrush(QColor(b.base));
    p.drawEllipse(QRectF(1.5, 1.5, 13, 13));
    p.setPen(Qt::NoPen);
    p.setBrush(QColor(b.accent));
    p.drawPie(QRectF(3.5, 3.5, 9, 9), 90 * 16, 180 * 16);
    p.setBrush(QColor(b.heading));
    p.drawPie(QRectF(3.5, 3.5, 9, 9), -90 * 16, 180 * 16);
    p.end();
    icon.addPixmap(pm);
  }
  return icon;
}
const Theme &Theme::now() { return theme; }

QColor Theme::group(int i) const {
  static const int hues[] = {135, 45, 5, 285, 325, 190, 25, 245, 95, 12};
  // HSLuv keeps the brightness the same for every hue.
  return Hsl(hues[i % 10], dark ? .52 : .72, dark ? .73 : .42).toQColor();
}
void Theme::primary(QWidget *b) {
  QPalette p = QApplication::palette();
  for (auto g : {QPalette::Active, QPalette::Inactive}) {
    p.setColor(g, QPalette::Button, theme.selection);
    p.setColor(g, QPalette::ButtonText, theme.onSelection);
  }
  b->setPalette(p);
}

QColor Theme::highlight(const QString &name) const {
  static const QHash<QString, QColor> swatches{{"Yellow", "#e4d579"}, {"Coral", "#f99f91"}, {"Blue", "#8da5ef"},
    {"Purple", "#bba0e8"}, {"Pink", "#e294be"}, {"Orange", "#eeae69"}};
  return swatches.value(name);
}
QColor Theme::highlightWash(const QString &name) const {
  return lerpQColor(base, highlight(name), dark ? .075 : .42);
}

void Theme::apply(const QString &id) {
  theme = make(find(id));
#if QT_VERSION >= QT_VERSION_CHECK(6, 8, 0)
  // Tells Windows to draw matching frames and file dialogs.
  QGuiApplication::styleHints()->setColorScheme(theme.dark ? Qt::ColorScheme::Dark : Qt::ColorScheme::Light);
#endif
  const Theme &t = theme;
  QPalette p;
  const QColor button = shift(t.window, t.dark ? .045 : .02);
  p.setColor(QPalette::Window, t.window);
  p.setColor(QPalette::WindowText, t.text);
  p.setColor(QPalette::Base, t.base);
  p.setColor(QPalette::AlternateBase, shift(t.base, t.dark ? .02 : -.02));
  p.setColor(QPalette::Text, t.text);
  p.setColor(QPalette::Button, button);
  p.setColor(QPalette::ButtonText, t.text);
  p.setColor(QPalette::BrightText, Qt::white);
  p.setColor(QPalette::Highlight, t.selection);
  p.setColor(QPalette::HighlightedText, t.onSelection);
  p.setColor(QPalette::Link, t.link);
  p.setColor(QPalette::LinkVisited, t.link);
  p.setColor(QPalette::PlaceholderText, t.dim);
  p.setColor(QPalette::ToolTipBase, shift(t.window, t.dark ? .05 : .06));
  p.setColor(QPalette::ToolTipText, t.text);
  p.setColor(QPalette::Light, shift(t.window, .10));
  p.setColor(QPalette::Midlight, shift(t.window, .05));
  p.setColor(QPalette::Mid, shift(t.window, -.06));
  p.setColor(QPalette::Dark, shift(t.window, -.12));
  p.setColor(QPalette::Shadow, shift(t.window, -.20));
  for (auto role : {QPalette::WindowText, QPalette::Text, QPalette::ButtonText})
    p.setColor(QPalette::Disabled, role, lerpQColor(t.text, t.window, t.dark ? .80 : .62));
  QApplication::setPalette(p);
  QToolTip::setPalette(p);
}

namespace { QString fontChoice = "tahoma"; }
void Theme::setFont(const QString &choice, int points) {
  fontChoice = choice;
  QFont f = QApplication::font();
  f.setFamilies(choice == "segoe" ? QStringList{"Segoe UI", "Selawik", "Tahoma"} : QStringList{"Tahoma", "Segoe UI", "Verdana"});
  f.setPointSizeF(qBound(8, qRound(points * .77), 14));
  if (f != QApplication::font()) QApplication::setFont(f);
}
// Windows keeps its own font for menus, buttons and lists, and brings it back when
// its theme changes. Set ours directly, but leave titles and pages that chose a size.
void Theme::spread(QWidget *root) {
  // Empty boxes and circles need to stand out from a dark window.
  for (auto *b : root->findChildren<QAbstractButton *>()) {
    if (!qobject_cast<QCheckBox *>(b) && !qobject_cast<QRadioButton *>(b)) continue;
    QPalette p = QApplication::palette();
    if (theme.dark) p.setColor(QPalette::Base, shift(theme.window, .22));
    b->setPalette(p);
  }
  QList<QWidget *> all = root->findChildren<QWidget *>();
  all.prepend(root);
  for (auto *w : all) {
    if (w->inherits("QTextBrowser")) continue;
    if (w->testAttribute(Qt::WA_SetFont) && !w->property("selahFont").toBool()) continue;
    w->setProperty("selahFont", true);
    if (w->font() != QApplication::font() || !w->testAttribute(Qt::WA_SetFont)) w->setFont(QApplication::font());
  }
}
QFont Theme::reading(int points) {
  QFont f = QApplication::font();
  if (fontChoice == "georgia") {
    f.setFamilies({"Georgia", "Gelasio", "Tinos", "Liberation Serif"});
    f.setHintingPreference(QFont::PreferNoHinting);
  }
  f.setPointSize(points);
  return f;
}
QFont Theme::ui(double scale, bool bold) {
  QFont f = QApplication::font();
  f.setPointSizeF(f.pointSizeF() * scale);
  if (bold) f.setWeight(QFont::DemiBold);
  return f;
}

QPixmap Theme::mark(int size, qreal ratio) {
  QPixmap pm(QSize(size, size) * ratio);
  pm.setDevicePixelRatio(ratio);
  pm.fill(Qt::transparent);
  QPainter p(&pm);
  p.setRenderHint(QPainter::Antialiasing);
  p.scale(size / 28.0, size / 28.0);
  p.translate(3, 0);
  QPainterPath ribbon;
  ribbon.addPolygon(QPolygonF({{1, 1}, {21, 1}, {21, 27}, {11, 21}, {1, 27}}));
  ribbon.closeSubpath();
  p.fillPath(ribbon, QColor("#b9c5ff"));
  p.setPen(QPen(QColor("#121724"), 2.6));
  p.drawLine(QPointF(11, 5), QPointF(11, 18));
  p.drawLine(QPointF(6, 10), QPointF(16, 10));
  return pm;
}

QIcon Theme::icon(const QString &name) {
  QIcon icon;
  for (qreal ratio : {1.0, 1.25, 1.5, 2.0, 3.0}) for (bool on : {true, false}) {
    QPixmap pm(QSize(16, 16) * ratio);
    pm.setDevicePixelRatio(ratio);
    pm.fill(Qt::transparent);
    QPainter p(&pm);
    p.setRenderHint(QPainter::Antialiasing);
    const QColor ink = on ? theme.text : lerpQColor(theme.text, theme.window, .75);
    p.setPen(QPen(ink, 1.4, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
    if (name == "back" || name == "forward") {
      if (name == "forward") { p.translate(16, 0); p.scale(-1, 1); }
      p.drawPolyline(QPolygonF({{9.5, 3.5}, {5, 8}, {9.5, 12.5}}));
    } else if (name == "study") {
      p.drawRoundedRect(QRectF(2.5, 3, 11, 10), 1.2, 1.2);
      p.drawLine(QPointF(9.5, 3), QPointF(9.5, 13));
    } else if (name == "search") {
      p.drawEllipse(QPointF(7, 7), 4, 4);
      p.drawLine(QPointF(10, 10), QPointF(13.2, 13.2));
    } else if (name == "saved") {
      p.drawPolygon(QPolygonF({{4.5, 2.5}, {11.5, 2.5}, {11.5, 13.5}, {8, 10.8}, {4.5, 13.5}}));
    }
    p.end();
    icon.addPixmap(pm, on ? QIcon::Normal : QIcon::Disabled);
  }
  return icon;
}
