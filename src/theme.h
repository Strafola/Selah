#pragma once
#include <QColor>
#include <QFont>
#include <QIcon>
#include <QList>
#include <QString>
class QWidget;

// Large areas share one hue and differ in lightness, which is what people find most
// pleasant to look at. The opposite hue is kept for small things: titles, verse
// numbers and the gold word. Nothing is pure black or pure white.
struct Theme {
  bool dark = true;
  QColor window, base, text, dim, faint, line, accent, wash, gold, goldText, onGold;
  QColor heading, subheading, link, number, quote, selection, onSelection, quiet;
  // Each part of the Bible has its own hue, all equally bright.
  QColor group(int index) const;
  QColor highlight(const QString &name) const;       // solid swatch
  QColor highlightWash(const QString &name) const;   // behind a verse

  static const Theme &now();
  struct Choice { QString id, name, about; };
  static const QList<Choice> &choices();             // the first one is the default
  static void apply(const QString &id);
  static QIcon swatch(const QString &id);
  static void primary(QWidget *button);              // the one button that matters most
  // One size drives everything: the reading text, and menus and lists in step with it.
  static void setFont(const QString &choice, int points);   // "tahoma", "segoe" or "georgia"
  static void spread(QWidget *root);  // give the current font to everything inside
  static QFont reading(int points);
  static QFont ui(double scale = 1.0, bool bold = false);
  static QIcon icon(const QString &name);            // drawn in code, follows the theme
  static QPixmap mark(int size, qreal ratio);        // Selah's bookmark and cross
};
