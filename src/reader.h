#pragma once
#include <QElapsedTimer>
#include "lists.h"
#include "verseview.h"
#include <QWidget>

class QComboBox;
class QFrame;
class QLabel;
class QLineEdit;
class QPlainTextEdit;
class QPushButton;
class QRadioButton;
class QSplitter;
class QTextBrowser;
class QToolButton;

// Bible reader: books, chapters, the text and an optional study pane.
class Reader : public QWidget {
  Q_OBJECT
public:
  Reader(Bible &bible, Study &study, QWidget *parent = nullptr);
  VerseView *view;

  Ref where() const { return {b, c, view->current()}; }
  int edition() const { return main; }
  QString heading() const;
  void open(const Ref &ref, int edition = -1);
  void openBook(int b);
  void openCitation(const Range &r);
  void step(int direction);
  void setEdition(int e);
  void setCompare(int e);
  void resumeGold();
  void restore();
  void retheme();

  void togglePlace();
  void toggleBookmark();
  void highlight(const QString &color, bool toggle);
  void toggleHighlight();
  void editNote();
  void copyVerse();
  void copyVerse(int verse, int edition);
  bool offersModern() const;               // whether holding E would show something new
  void copySelection();
  void toggleStudy(bool on);
  bool studyShown() const;
  void showFind();
  void findNext(int direction);
  void setPoints(int points);
  int points() const;
  void markRead();

signals:
  void message(const QString &text);
  void moved();
  void backRequested();

protected:
  void keyPressEvent(QKeyEvent *) override;
  void keyReleaseEvent(QKeyEvent *) override;
  void resizeEvent(QResizeEvent *) override;

private:
  void load(int verse);
  void show(const Range &r, int verse);
  void placeStudy();
  void dressStudy();
  void updateStrip();
  void updateStudy();
  void saveNote();
  void verseMenu(int verse, int column, const QPoint &pos);
  QString citation(int verse, int edition);
  Ref targetRef() const { return {b, c, view->target()}; }

  Bible &bible;
  Study &study;
  int b = 0, c = 0, main = 0, other = -1;
  Range shown;
  bool cited = false;
  struct { int b = 0, c = 0; QList<int> verses; } undo;
  GoldWord undoGold;                       // only until you choose another place
  int editionAt(int column) const { return column && other >= 0 ? other : main; }
  Ref noteRef;
  bool savingNote = false;
  qint64 lastY = 0;
  QElapsedTimer heldE;
  Ref lastYRef;
  int lastYEdition = -1;
  QString find;

  BookList *books;
  ChapterList *chapters;
  QSplitter *split, *middle;
  bool narrow = false, narrowStudy = false;
    QLabel *title, *progress, *citeLabel, *studyTitle, *comment, *modern;
  QComboBox *editionBox, *otherBox, *authorBox;
  QRadioButton *wholeBtn, *sectionBtn;
  QToolButton *studyBtn;
  QPushButton *undoBtn, *readBtn, *nextBtn;
  QFrame *citeBar, *findBar;
  QLineEdit *findBox;
  QTextBrowser *commentText;
  QPlainTextEdit *note;
  QWidget *studyPane;
};
