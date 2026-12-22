#pragma once
#include "study.h"
#include <QTextBrowser>
#include <QWidget>
class QListWidget;

// A page of text with a comfortable line length, however wide the window is.
class Page : public QTextBrowser {
  Q_OBJECT
public:
  explicit Page(QWidget *parent = nullptr);
  int maximumText = 720;
  int topSpace = 22, bottomSpace = 40;
  bool fitTitle = false;
  QList<int> rules;                 // draw a line above these blocks
signals:
  void sideways(int step);
protected:
  void paintEvent(QPaintEvent *) override;
  void keyPressEvent(QKeyEvent *) override;
  void resizeEvent(QResizeEvent *) override;
};

// What Jesus promises
class Paper : public QWidget {
  Q_OBJECT
public:
  Paper(const Bible &bible, Study &study, QWidget *parent = nullptr);
  void render(int points);
  void focusText();
signals:
  void citation(const Range &range);
  void prayRequested();
  void promisesRequested();
private:
  QString inlineHtml(const QString &text, bool notes = true);
  QString references(const QString &text, const QString &url = {});
  void follow(const QUrl &url);
  void showNote(int n);
  const Bible &bible;
  Study &study;
  Page *page;
  QListWidget *index;
  QWidget *side;
  QMap<int, QString> notes;
  QList<int> headings;   // block numbers
};
void insetRows(QListWidget *list);
QString passageHtml(Bible &bible, int edition, const Range &r);
