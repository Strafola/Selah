#pragma once
#include "study.h"
#include <QWidget>
class QComboBox;
class QLabel;
class QLineEdit;
class QTreeWidget;

// Bookshelf: every book with how many chapters you've read.
class Shelf : public QWidget {
  Q_OBJECT
public:
  Shelf(const Bible &bible, const Study &study, QWidget *parent = nullptr);
  void refresh();
  void focusBooks();
signals:
  void chosen(int book);
protected:
  bool eventFilter(QObject *, QEvent *) override;
private:
  void select(QTreeWidget *tree, int y);
  const Bible &bible;
  const Study &study;
  QLineEdit *search;
  QComboBox *filter;
  QLabel *total, *empty;
  QTreeWidget *halves[2];
};
