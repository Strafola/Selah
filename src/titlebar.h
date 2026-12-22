#pragma once
// Selah's own title bar: icon, menus, title and window buttons in one row.
// Windows still does the real work, so dragging, snapping, double-clicking,
// Alt+Space and the snap layouts behave as they do everywhere else.
#include <QAbstractButton>
#include <QWidget>
class QMainWindow;
class QMenuBar;

class WindowButton : public QAbstractButton {
public:
  enum Kind { Minimize, Maximize, Close };
  WindowButton(Kind kind, QWidget *parent);
  void setHot(bool hover, bool press);     // for the button Windows tracks for us
protected:
  void paintEvent(QPaintEvent *) override;
  void enterEvent(QEnterEvent *) override { update(); }
  void leaveEvent(QEvent *) override { update(); }
private:
  Kind kind;
  bool hot = false, down = false;
};

class TitleBar : public QWidget {
  Q_OBJECT
public:
  static bool available();                 // Windows, or a test that asks for it
  explicit TitleBar(QMainWindow *window);
  QMenuBar *menus;
  void attach();                           // once the window exists
  void retheme();
  bool native(void *message, qintptr *result);
  static void tint(QWidget *window);       // match a normal title bar to the theme
protected:
  void paintEvent(QPaintEvent *) override;
  bool eventFilter(QObject *, QEvent *) override;
  void mouseDoubleClickEvent(QMouseEvent *) override;
private:
  void toggleMaximized();
  void fitFont();
  void refreshMargins();
  bool isCaption(const QPoint &p) const;   // an empty spot you can drag
  QMainWindow *window;
  WindowButton *minimize, *maximize, *close;
};
