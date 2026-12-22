#pragma once
#include "study.h"
#include <QMainWindow>
class Paper;
class QFrame;
class QLabel;
class QLineEdit;
class QPushButton;
class QStackedWidget;
class QTabBar;
class QTimer;
class QToolButton;
class Reader;
class SavedWindow;
class SearchWindow;
class Shelf;
class TitleBar;

class Window : public QMainWindow {
  Q_OBJECT
public:
  Window(Bible &bible, Study &study);
  void setPage(int page);           // 0 promises, 1 reader, 2 bookshelf
  Reader *reader;
  Paper *paper;
  Shelf *shelf;
  void search(const QString &query);
  void saved(int tab);
  void applyTheme();
  void welcome();
protected:
  void closeEvent(QCloseEvent *) override;
  void moveEvent(QMoveEvent *) override;
  void resizeEvent(QResizeEvent *) override;
  bool nativeEvent(const QByteArray &type, void *message, qintptr *result) override;
  bool eventFilter(QObject *, QEvent *) override;
private:
  void rememberSize();
  void menus();
  void jump();
  void go(const Ref &r, int edition = -1);
  void updateStatus();
  void size(int step);
  void importBackup();
  bool exportBackup();
  Bible &bible;
  Study &study;
  TitleBar *bar = nullptr;           // null when you prefer the standard one
  QTabBar *tabs;
  QStackedWidget *pages;
  QLineEdit *box;
  QPushButton *resume;
  QFrame *warning;
  QLabel *place;
  SearchWindow *searchWindow = nullptr;
  SavedWindow *savedWindow = nullptr;
  QList<QAction *> verseActions;
  int lastPage = 0;
  bool theming = false;
  QByteArray normalSize;             // the size to return to after maximizing
  QTimer *settle;
  int pressed = 0, used = 0;         // the key going down, and the one a shortcut used
  QToolButton *smaller, *bigger;
  QAction *glass = nullptr;
  QLabel *modernHint = nullptr;
};
