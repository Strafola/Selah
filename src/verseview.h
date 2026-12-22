#pragma once
// The page of Scripture. One widget draws every verse itself, and only the
// verses you can see are painted.
#include "study.h"
#include <QAbstractScrollArea>
#include <QTextLayout>
#include <memory>
#include <vector>

class VerseView : public QAbstractScrollArea {
  Q_OBJECT
public:
  struct Column { QString edition; QStringList verses; };
  VerseView(const Bible &bible, Study &study, QWidget *parent = nullptr);

  void show(const Range &range, const Column &main, const Column &other, int verse);
  void setPoints(int points);
  void setFind(const QString &query);

  int current() const { return cur; }
  void setCurrent(int verse, bool center = false, bool scroll = true);
  // The verse a shortcut should act on: under the mouse if it moved last.
  int target() const;
  int targetColumn() const;                // the translation you pointed at, or last clicked
  // The word a shortcut should mark: under the mouse, or the first word of the verse.
  GoldWord wordHere() const;
  QString selectedText() const;
  void selectAll();
  QString overlaps() const;              // for tests: any text drawn over other text
  bool hasOther() const { return !cols[1].edition.isEmpty(); }

signals:
  void widthChanged();
  void currentChanged(int verse);
  void penClicked(int verse);
  void stepped(int direction);
  void menuRequested(int verse, int column, const QPoint &pos);

protected:
  void paintEvent(QPaintEvent *) override;
  void resizeEvent(QResizeEvent *) override;
  void mousePressEvent(QMouseEvent *) override;
  void mouseMoveEvent(QMouseEvent *) override;
  void mouseReleaseEvent(QMouseEvent *) override;
  void mouseDoubleClickEvent(QMouseEvent *) override;
  void leaveEvent(QEvent *) override;
  bool viewportEvent(QEvent *) override;
  void keyPressEvent(QKeyEvent *) override;
  void changeEvent(QEvent *) override;
  void contextMenuEvent(QContextMenuEvent *) override;
  void scrollContentsBy(int dx, int dy) override;

private:
  struct Row {
    int n = 0;
    QString text[2];
    std::unique_ptr<QTextLayout> layout[2];
    qreal y = 0, height = 0, second = 0; // second: where the other translation starts when stacked
  };
  struct Spot {            // a place in the text
    int row = -1, col = 0, at = 0;
    bool onText = false;
    bool operator<(const Spot &o) const { return row != o.row ? row < o.row : at < o.at; }
  };
  void relayout();
  void trackPointer();                  // find what is under the mouse after anything moves
  QPointF layoutPos(const Row &r, int col) const;
  int rowAt(qreal y) const;
  Spot spotAt(const QPoint &pos, bool nearest) const;
  QRectF penRect(const Row &r) const;
  qreal columnX(int col) const;
  void ensureVisible(int row, bool center);
  const Bible &bible;
  Study &study;
  Range range;
  Column cols[2];
  std::vector<Row> rows;
  int points = 13, cur = 1, hover = -1, hoverCol = -1;
  int curCol = 0;
  bool pointer = false, dragging = false, doubled = false, stacked = false;
  QPoint mouse;
  QString find;
  Spot anchor, head;
  qreal gutter = 0, margin = 0, colWidth = 0, gap = 0, header = 0;
};
