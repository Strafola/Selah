#pragma once
// Scripture, commentary and the rules for finding a passage. Reads data/selah.db
// and never writes to it. Only the most recently opened books stay in memory.
#include <QHash>
#include <QJsonArray>
#include <QList>
#include <QString>
#include <QStringList>

struct sqlite3;

struct Ref {
  int b = 0, c = 0, v = 0;
  bool ok() const { return b > 0; }
  int key() const { return b * 1000000 + c * 1000 + v; }
  static Ref fromKey(int k) { return {k / 1000000, k / 1000 % 1000, k % 1000}; }
  bool operator==(const Ref &o) const { return key() == o.key(); }
};
struct Range {
  int b = 0, c = 0, first = 0, last = 0;
  bool ok() const { return b > 0; }
  Ref start() const { return {b, c, first}; }
  bool operator==(const Range &o) const { return b == o.b && c == o.c && first == o.first && last == o.last; }
};
struct Edition { QString id, name; };
struct Author { QString id, name, description; };
struct Comment { int first = 0, last = 0; QString text; };
struct Group { QString name; int first = 0, last = 0; };
struct Promise { QString group, title, note; Range range; };
struct Hit { Ref ref; QString text; };

// Finds words the way Selah always has: each word matches from its beginning,
// and "words in quotes" match exactly, as whole words side by side.
class Matcher {
public:
  explicit Matcher(const QString &query);
  bool isEmpty() const { return terms.isEmpty(); }
  bool test(const QString &text) const;
  QList<QPair<int, int>> spans(const QString &text) const;
private:
  static QString fold(QString s);
  struct Term { QString text; bool exact; };
  static int find(const QString &folded, const Term &term, int from, int *length);
  QList<Term> terms;
};

class Bible {
public:
  ~Bible();
  bool open(const QString &path, QString *error);

  QStringList books;              // books[0] is Genesis
  QList<QList<int>> counts;       // verses in each chapter
  QList<Edition> editions;
  QList<Author> authors;
  QList<Group> groups;
  QList<Promise> promises;
  QString paper, notices;

  int editionIndex(const QString &id) const;
  int length(int b, int c) const;      // verses in a chapter, or 0
  int limit(int b, int c) const;       // highest verse number any edition uses
  bool valid(const Ref &r) const;
  bool valid(const Range &r) const;
  QString bookName(int b) const;       // "Psalm", not "Psalms"
  QString label(const Ref &r) const;
  QString label(const Range &r) const;
  Ref reference(const QString &text, int currentBook = 43) const;
  Ref adjacent(int b, int c, int step) const;
  Range section(int b, int c, int v) const;
  const Group *groupOf(int b) const;

  QStringList chapter(int edition, int b, int c);
  QString verse(int edition, const Ref &r);
  QList<Comment> comments(int author, int b, int c);
  static const Comment *commentFor(const QList<Comment> &list, int v);
  enum Scope { Everything = 0, OldTestament = -1, NewTestament = -2 };  // or a book number
  QList<Hit> search(int edition, const QString &query, int scope, int onlyChapter = 0);

private:
  QByteArray blob(const char *sql, int id) const;
  int findBook(const QString &name) const;
  QList<QStringList> loadBook(int edition, int b) const;
  sqlite3 *db = nullptr;
  QStringList aliases;
  QList<QList<int>> limits;
  QList<QList<QList<int>>> sections;
  struct Loaded { int id; QList<QStringList> chapters; };
  QList<Loaded> recent;
};
