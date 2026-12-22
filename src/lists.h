#pragma once
// Compact lists that draw their own rows: books, chapters, search results and saved items.
#include "study.h"
#include <QListView>
#include <functional>
#include <QStyledItemDelegate>

class BookList : public QListView {
  Q_OBJECT
public:
  BookList(const Bible &bible, const Study &study, QWidget *parent = nullptr);
  void setBook(int b);
  bool byKey = false;               // chosen with Enter rather than the mouse
signals:
  void chosen(int book);
  void sideways(int step);
protected:
  void keyPressEvent(QKeyEvent *) override;
  QSize sizeHint() const override { return {158, 400}; }
};
class ChapterList : public QListView {
  Q_OBJECT
public:
  ChapterList(const Bible &bible, const Study &study, QWidget *parent = nullptr);
  void setChapter(int b, int c);
  int book() const { return b; }
signals:
  void chosen(int chapter);
  void sideways(int step);
protected:
  void keyPressEvent(QKeyEvent *) override;
  QSize sizeHint() const override { return {52, 400}; }
private:
  int b = 0;
};

// Two lines: a bold reference with a quiet label, then the text with matches picked out.
struct PassageItem { QString title, tag, text; QColor swatch; QList<QPair<int, int>> spans; Ref ref; QVariant data; };
class PassageList : public QListView {
  Q_OBJECT
public:
  explicit PassageList(QWidget *parent = nullptr);
  void setItems(QList<PassageItem> items);
  const PassageItem *selected() const;
  QString emptyText;
signals:
  void opened(const PassageItem &item);
protected:
  void paintEvent(QPaintEvent *) override;
  void resizeEvent(QResizeEvent *) override;
};
