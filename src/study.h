#pragma once
// Everything the reader makes: notes, highlights, bookmarks, saved passages,
// verses read, the gold word and settings. Each change is written straight away.
#include "bible.h"
#include <QMap>
#include <QObject>
#include <QSet>
#include <QVariant>
#include <functional>

class QTimer;
struct sqlite3;

struct Mark {
  bool bookmark = false;
  QString highlight, note;
  bool isEmpty() const { return !bookmark && highlight.isEmpty() && note.isEmpty(); }
};
struct GoldWord {
  QString edition, word;
  Ref ref;
  int at = 0;
  bool ok() const { return ref.ok(); }
};

class Study : public QObject {
  Q_OBJECT
public:
  static const QStringList colors;
  explicit Study(const Bible &bible, QObject *parent = nullptr) : QObject(parent), bible(bible) {}
  ~Study() override;
  bool open(const QString &path, QString *error);
  QString notice;                                   // something to tell the reader once, after opening
  // False while something you made exists only in memory because the disk refused it.
  bool allSaved() const { return saved; }
  void retryNow() { if (!saved) setSaved(saveAll()); }

  QString setting(const QString &key, const QString &fallback = {}) const { return settings.value(key, fallback); }
  void setSetting(const QString &key, const QString &value);

  const QMap<int, Mark> &allMarks() const { return marks; }
  Mark mark(const Ref &r) const { return marks.value(r.key()); }
  void setMark(const Ref &r, const Mark &m);

  // Passages saved with an earlier version or the web Selah. This version has no list for them,
  // but it keeps them in the file and in every backup.
  const QList<Range> &savedPassages() const { return passages; }

  // Verses read
  const QSet<int> read(int b, int c) const { return chapters.value(b * 1000 + c); }
  bool chapterRead(int b, int c) const { return read(b, c).size() >= bible.length(b, c); }
  int chaptersRead(int b) const;
  bool bookStarted(int b) const;
  QList<int> markRead(const Range &r);              // returns only the newly read verses
  void unmarkRead(int b, int c, const QList<int> &verses);
  Ref firstUnread(int b, int c = 0) const;
  Ref nextUnread(int b, int c, int end) const;

  GoldWord gold() const { return word; }
  void setGold(const GoldWord &w);

  QList<Ref> history() const;
  void visit(const Ref &r);

  QByteArray exportBackup() const;
  bool importBackup(const QByteArray &json, QString *error);

signals:
  void marksChanged();
  void progressChanged();
  void goldChanged();
  void savedChanged(bool ok);

private:
  struct Damage { QString source, key, value, name; };
  int load(const QString &path);                    // an SQLite code
  QList<Damage> damaged;
  bool run(const char *sql, const QVariantList &values = {});
  bool write(const std::function<bool()> &steps);   // one transaction, undone if any step fails
  bool saveAll();                                   // write everything again, all or nothing
  void settle(bool ok);
  void setSaved(bool ok);
  QTimer *retry = nullptr;
  bool saved = true;
  bool writeChapter(int key);
  bool writePassages();
  Ref resume(int b) const;
  const Bible &bible;
  sqlite3 *db = nullptr;
  QHash<QString, QString> settings;
  QMap<int, Mark> marks;
  QMap<int, QSet<int>> chapters;    // b*1000+c
  QList<Range> passages;
  GoldWord word;
};
