#pragma once
#include "study.h"
#include <QDialog>
#include <QPointer>
class QBoxLayout;
class QLabel;
class QScrollArea;

// Has its own color and outline, and dims the rest, so it is clear where to look.
// Shown when Selah opens, until you tick "Don't show this again".
class Welcome : public QDialog {
  Q_OBJECT
public:
  static bool wanted(const Study &study) { return study.setting("welcome", "1") == "1"; }
  Welcome(Study &study, QWidget *parent);
  ~Welcome() override;
protected:
  void showEvent(QShowEvent *) override;
  void paintEvent(QPaintEvent *) override;
  void keyPressEvent(QKeyEvent *) override;
  bool eventFilter(QObject *, QEvent *) override;
private:
  void fit();
  QWidget *band, *middle, *foot;
  QLabel *more;
  QBoxLayout *lists, *tips;
  QScrollArea *scroll;
  bool placed = false;
  QPointer<QWidget> shade;      // darkens Selah while this is open
};
