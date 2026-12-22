#pragma once
#include "lists.h"
#include <QDialog>
class Page;
class QComboBox;
class QLabel;
class QLineEdit;
class QListWidget;
class QPushButton;
class QTabBar;

class SearchWindow : public QDialog {
  Q_OBJECT
public:
  SearchWindow(Bible &bible, Study &study, QWidget *parent);
  void open(const QString &query, int edition, const Ref &where);
signals:
  void chosen(const Ref &ref, int edition);
private:
  void run();
  Bible &bible;
  Study &study;
  Ref where;
  QLineEdit *box;
  QComboBox *scope, *edition;
  QLabel *count;
  PassageList *list;
};

class SavedWindow : public QDialog {
  Q_OBJECT
public:
  SavedWindow(Bible &bible, Study &study, QWidget *parent);
  void open(int tab, int edition);
signals:
  void chosen(const Ref &ref);
private:
  void refresh();
  void removeSelected();
  Bible &bible;
  Study &study;
  int edition = 0;
  QTabBar *tabs;
  QLineEdit *filter;
  PassageList *list;
  QPushButton *undoBtn, *removeBtn, *openBtn;
  std::function<void()> undo;
};

class PrayWindow : public QDialog {
public:
  PrayWindow(Bible &bible, int edition, int points, QWidget *parent);
};
class PromisesWindow : public QDialog {
  Q_OBJECT
public:
  PromisesWindow(Bible &bible, Study &study, int edition, int points, QWidget *parent);
signals:
  void chosen(const Range &range);
private:
  void show(const QString &topic);
  Bible &bible;
  Study &study;
  int edition;
  Page *page;
};
void showHistory(Bible &bible, Study &study, QWidget *parent, const std::function<void(const Ref &)> &go);
void showShortcuts(QWidget *parent);
void showAbout(const Bible &bible, QWidget *parent);
