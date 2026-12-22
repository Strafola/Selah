#pragma once
#include <QColor>
#include <QFont>
#include <QIcon>
#include <QList>
#include <QString>
class QWidget;

// Shared colors for the reader, menus and dialogs.
struct Theme {
  bool dark = true;
  QColor window, base, text, dim, faint, line, accent, wash, gold, goldText, onGold;
  QColor heading, subheading, link, number, quote, selection, onSelection, quiet;
  // Book groups share a lightness value.
  QColor group(int index) const;
  QColor highlight(const QString &name) const;       // solid swatch
  QColor highlightWash(const QString &name) const;   // behind a verse

  static const Theme &now();
  struct Choice { QString id, name, about; };
  static const QList<Choice> &choices();             // the first one is the default
  static void apply(const QString &id);
  static QIcon swatch(const QString &id);
  static void primary(QWidget *button);
  // Menu and list fonts scale with the reading font.
  static void setFont(const QString &choice, int points);   // "tahoma", "segoe" or "georgia"
  static void spread(QWidget *root);
  static QFont reading(int points);
  static QFont ui(double scale = 1.0, bool bold = false);
  static QIcon icon(const QString &name);            // drawn in code, follows the theme
  static QPixmap mark(int size, qreal ratio);        // Selah's bookmark and cross
};
