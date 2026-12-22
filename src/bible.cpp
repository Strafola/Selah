#include "bible.h"
#include "sqlite3.h"
#include <QJsonDocument>
#include <QJsonObject>
#include <QRegularExpression>
#include <QUrl>
#include <QtEndian>

namespace {
QString text(sqlite3_stmt *s, int col) {
  return QString::fromUtf8(reinterpret_cast<const char *>(sqlite3_column_text(s, col)), sqlite3_column_bytes(s, col));
}
QStringList strings(const QJsonArray &a) {
  QStringList out;
  for (const auto &v : a) out << v.toString();
  return out;
}
QList<QList<int>> table(const QJsonArray &a) {
  QList<QList<int>> out;
  for (const auto &row : a) {
    QList<int> r;
    for (const auto &v : row.toArray()) r << v.toInt();
    out << r;
  }
  return out;
}
QString plain(const QString &s) {
  QString out;
  for (QChar ch : s) if (ch != '.' && !ch.isSpace()) out += ch.toLower();
  return out;
}
bool wordChar(const QString &s, int i) {
  if (i < 0) return false;
  const QChar ch = s.at(i);
  return ch.isLetterOrNumber() || ch.isMark() || ch == '_';
}
}

Bible::~Bible() { sqlite3_close(db); }

bool Bible::open(const QString &path, QString *error) {
  const QByteArray uri = QUrl::fromLocalFile(path).toEncoded() + "?immutable=1";
  if (sqlite3_open_v2(uri.constData(), &db, SQLITE_OPEN_READONLY | SQLITE_OPEN_URI, nullptr) != SQLITE_OK) {
    *error = QString::fromUtf8(sqlite3_errmsg(db));
    return false;
  }
  sqlite3_exec(db, "PRAGMA cache_size=-256", nullptr, nullptr, nullptr);
  QHash<QString, QString> meta;
  const auto incompatible = [error] {
    *error = "This copy of selah.db is incomplete or belongs to a different version. "
             "Extract the entire Selah ZIP into a new folder and open Selah.exe there.";
    return false;
  };
  const auto rows = [this](const char *sql, const auto &read) {
    sqlite3_stmt *s = nullptr;
    if (sqlite3_prepare_v2(db, sql, -1, &s, nullptr) != SQLITE_OK) return false;
    int rc;
    while ((rc = sqlite3_step(s)) == SQLITE_ROW) read(s);
    sqlite3_finalize(s);
    return rc == SQLITE_DONE;
  };
  if (!rows("select key,value from meta", [&](sqlite3_stmt *s) { meta.insert(text(s, 0), text(s, 1)); }))
    return incompatible();
  const auto array = [&](const char *key) { return QJsonDocument::fromJson(meta.value(key).toUtf8()).array(); };
  books = strings(array("books"));
  aliases = strings(array("aliases"));
  counts = table(array("counts"));
  limits = table(array("limits"));
  for (const auto &b : array("sections")) sections << table(b.toArray());
  if (books.size() != 66 || aliases.size() != 66 || counts.size() != 66 ||
      limits.size() != 66 || sections.size() != 66) return incompatible();
  for (int i = 0; i < 66; ++i) {
    if (counts[i].isEmpty() || limits[i].size() != counts[i].size() ||
        sections[i].size() != counts[i].size()) return incompatible();
    for (int c = 0; c < counts[i].size(); ++c) {
      const auto &ends = sections[i][c];
      if (counts[i][c] < 1 || limits[i][c] < counts[i][c] ||
          ends.isEmpty() || ends.last() != counts[i][c]) return incompatible();
    }
  }
  for (const auto &g : array("groups")) {
    const auto o = g.toObject();
    const auto ids = o["books"].toArray();
    const int first = groups.isEmpty() ? 1 : groups.last().last + 1;
    if (ids.isEmpty() || ids.first().toInt() != first ||
        ids.last().toInt() < first || ids.last().toInt() > 66) return incompatible();
    groups << Group{o["name"].toString(), ids.first().toInt(), ids.last().toInt()};
  }
  if (groups.isEmpty() || groups.last().last != 66) return incompatible();
  for (const auto &p : array("promises")) {
    const auto o = p.toObject();
    const auto r = o["ref"].toArray();
    if (r.size() != 4) return incompatible();
    const Range range{r[0].toInt(), r[1].toInt(), r[2].toInt(), r[3].toInt()};
    if (!valid(range)) return incompatible();
    promises << Promise{o["group"].toString(), o["title"].toString(), o["note"].toString(), range};
  }
  paper = meta.value("paper");
  notices = meta.value("notices");
  if (paper.isEmpty() || promises.isEmpty() || notices.isEmpty()) return incompatible();
  if (!rows("select id,name from edition order by n", [this](sqlite3_stmt *s) {
        editions << Edition{text(s, 0), text(s, 1)};
      }) || editions.isEmpty()) return incompatible();
  if (!rows("select id,name,description from author order by n", [this](sqlite3_stmt *s) {
        authors << Author{text(s, 0), text(s, 1), text(s, 2)};
      }) || authors.isEmpty()) return incompatible();
  // Older previews used the same metadata with incompatible book compression.
  // Check one book before opening the study profile. Keep the rest on demand.
  int booksOnDisk = 0;
  if (!rows("select (select count(*) from book) where exists(select 1 from comment)",
            [&](sqlite3_stmt *s) { booksOnDisk = sqlite3_column_int(s, 0); }) ||
      booksOnDisk != editions.size() * 66) return incompatible();
  const auto genesis = blob("select body from book where id=?", 1);
  if (genesis.isEmpty() || genesis.count('\f') + 1 != counts.first().size()) return incompatible();
  return true;
}

int Bible::editionIndex(const QString &id) const {
  for (int i = 0; i < editions.size(); i++) if (editions[i].id == id) return i;
  return -1;
}
int Bible::length(int b, int c) const { return b > 0 && c > 0 ? counts.value(b - 1).value(c - 1) : 0; }
int Bible::limit(int b, int c) const { return b > 0 && c > 0 ? limits.value(b - 1).value(c - 1) : 0; }
bool Bible::valid(const Ref &r) const { return length(r.b, r.c) && r.v >= 0 && r.v <= limit(r.b, r.c); }
bool Bible::valid(const Range &r) const { return r.first >= 1 && r.first <= r.last && r.last <= length(r.b, r.c); }
QString Bible::bookName(int b) const { return b == 19 ? QStringLiteral("Psalm") : books.value(b - 1); }
QString Bible::label(const Ref &r) const {
  return bookName(r.b) + ' ' + QString::number(r.c) + (r.v ? ':' + QString::number(r.v) : QString());
}
QString Bible::label(const Range &r) const {
  return label(r.start()) + (r.last > r.first ? QStringLiteral("–") + QString::number(r.last) : QString());
}

int Bible::findBook(const QString &name) const {
  static const QHash<QString, int> extra{
    {"ge",1},{"exod",2},{"lv",3},{"dt",5},{"psalm",19},{"psa",19},{"pr",20},{"ec",21},{"sos",22},{"songofsongs",22},
    {"is",23},{"ezk",26},{"da",27},{"matt",40},{"mr",41},{"lu",42},{"joh",43},{"jhn",43},{"ac",44},{"ro",45},
    {"1co",46},{"2co",47},{"ph",50},{"php",50},{"1thess",52},{"2thess",53},{"phm",57},{"jam",59},{"1pe",60},{"2pe",61},{"re",66}};
  const QString key = plain(name);
  if (key.isEmpty()) return 0;
  for (int i = 0; i < 66; i++) if (plain(books[i]) == key || plain(aliases[i]) == key) return i + 1;
  if (extra.contains(key)) return extra[key];
  int found = 0;
  for (int i = 0; i < 66; i++) {
    if (!plain(books[i]).startsWith(key)) continue;
    if (found) return 0;
    found = i + 1;
  }
  return found;
}

Ref Bible::reference(const QString &str, int currentBook) const {
  static const QRegularExpression re(
    "^((?:[1-3]\\s*)?[a-z. ]+)?\\s*(\\d{1,3})(?:\\s*[:.]\\s*(\\d{1,3}))?(?:\\s*[-–—]\\s*(\\d{1,3}))?$",
    QRegularExpression::CaseInsensitiveOption);
  const auto m = re.match(str.trimmed());
  if (!m.hasMatch()) return {};
  const int b = m.captured(1).isEmpty() ? currentBook : findBook(m.captured(1));
  if (b < 1 || b > counts.size()) return {};
  const int first = m.captured(2).toInt(), last = m.captured(4).toInt();
  const bool hasVerse = !m.captured(3).isEmpty(), hasEnd = !m.captured(4).isEmpty();
  // "Jude 4" means verse 4. "Jude 1" is still the chapter.
  const bool shortBook = !hasVerse && counts[b - 1].size() == 1 && (first != 1 || hasEnd);
  Ref r{b, shortBook ? 1 : first, shortBook ? first : hasVerse ? m.captured(3).toInt() : 0};
  if ((shortBook || hasVerse) && r.v == 0) return {};
  if (hasEnd && (!r.v || last < r.v || !valid(Ref{b, r.c, last}))) return {};
  return valid(r) ? r : Ref{};
}

Ref Bible::adjacent(int b, int c, int step) const {
  c += step;
  if (c < 1) { b--; c = counts.value(b - 1).size(); }
  else if (c > counts.value(b - 1).size()) { b++; c = 1; }
  return length(b, c) ? Ref{b, c, 0} : Ref{};
}

Range Bible::section(int b, int c, int v) const {
  const QList<int> ends = sections.value(b - 1).value(c - 1);
  int start = 1;
  for (int end : ends) {
    if (end >= qMin(v, length(b, c))) return {b, c, start, end};
    start = end + 1;
  }
  return {b, c, 1, length(b, c)};
}

const Group *Bible::groupOf(int b) const {
  for (const auto &g : groups) if (b >= g.first && b <= g.last) return &g;
  return nullptr;
}

QByteArray Bible::blob(const char *sql, int id) const {
  sqlite3_stmt *s = nullptr;
  QByteArray out;
  if (sqlite3_prepare_v2(db, sql, -1, &s, nullptr) == SQLITE_OK) {
    sqlite3_bind_int(s, 1, id);
    if (sqlite3_step(s) == SQLITE_ROW) {
      const auto *data = static_cast<const uchar *>(sqlite3_column_blob(s, 0));
      const int size = sqlite3_column_bytes(s, 0);
      // Qt's length prefix is used as an allocation hint. All bundled blocks
      // are under 1 MiB and use zlib, unlike the SZ1 blocks from Preview 3.
      if (data && size > 6 && data[4] == 0x78) {
        const quint32 length = qFromBigEndian<quint32>(data);
        if (length && length <= 1024 * 1024) out = qUncompress(data, size);
        if (out.size() != length) out.clear();
      }
    }
  }
  sqlite3_finalize(s);
  return out;
}

QList<QStringList> Bible::loadBook(int edition, int b) const {
  QList<QStringList> out;
  const QString all = QString::fromUtf8(blob("select body from book where id=?", edition * 100 + b));
  for (const auto &c : all.split('\f')) out << c.split('\n');
  return out;
}

QStringList Bible::chapter(int edition, int b, int c) {
  const int id = edition * 100 + b;
  for (int i = 0; i < recent.size(); i++) {
    if (recent[i].id != id) continue;
    if (i) recent.move(i, 0);
    return recent[0].chapters.value(c - 1);
  }
  recent.prepend({id, loadBook(edition, b)});
  while (recent.size() > 3) recent.removeLast();
  return recent[0].chapters.value(c - 1);
}
QString Bible::verse(int edition, const Ref &r) { return chapter(edition, r.b, r.c).value(r.v - 1); }

QList<Comment> Bible::comments(int author, int b, int c) {
  QList<Comment> out;
  const auto doc = QJsonDocument::fromJson(blob("select body from comment where id=?", author * 100 + b));
  for (const auto &e : doc.object()[QString::number(c)].toArray()) {
    const auto a = e.toArray();
    out << Comment{a[0].toInt(), a[1].toInt(), a[2].toString()};
  }
  return out;
}
const Comment *Bible::commentFor(const QList<Comment> &list, int v) {
  // Prefer a precise match over an overlapping range or a chapter summary.
  const Comment *best = nullptr;
  for (const auto &e : list)
    if (e.first > 0 && e.first <= v && v <= e.last && (!best || e.last - e.first < best->last - best->first)) best = &e;
  if (best) return best;
  for (const auto &e : list) if (e.first == 0) return &e;
  return nullptr;
}

QList<Hit> Bible::search(int edition, const QString &query, int scope, int onlyChapter) {
  QList<Hit> out;
  const Matcher m(query);
  if (m.isEmpty()) return out;
  for (int b = 1; b <= 66; b++) {
    if ((scope == OldTestament && b >= 40) || (scope == NewTestament && b < 40) || (scope > 0 && b != scope)) continue;
    const auto chapters = loadBook(edition, b);
    for (int c = 0; c < chapters.size(); c++) {
      if (onlyChapter && c + 1 != onlyChapter) continue;
      for (int v = 0; v < chapters[c].size(); v++)
        if (m.test(chapters[c][v])) out << Hit{{b, c + 1, v + 1}, chapters[c][v]};
    }
  }
  return out;
}

QString Matcher::fold(QString s) {
  s = s.toLower();
  for (QChar &ch : s) {
    if (ch == u'’' || ch == u'‘') ch = '\'';
    else if (ch == u'“' || ch == u'”') ch = '"';
  }
  return s;
}
Matcher::Matcher(const QString &query) {
  static const QRegularExpression re("\"([^\"]+)\"|([^\\s\"]+)");
  auto it = re.globalMatch(fold(query));
  while (it.hasNext()) {
    const auto m = it.next();
    const bool exact = !m.captured(1).isEmpty();
    const QString t = (exact ? m.captured(1) : m.captured(2)).simplified();
    if (!t.isEmpty()) terms << Term{t, exact};
  }
}
// A space in a phrase matches any run of spaces in the verse.
int Matcher::find(const QString &s, const Term &wanted, int from, int *length) {
  const QString &term = wanted.text;
  const int gap = term.indexOf(' ');
  const QString head = gap < 0 ? term : term.left(gap);
  for (int i = s.indexOf(head, from); i >= 0; i = s.indexOf(head, i + 1)) {
    if (wordChar(s, i - 1)) continue;
    int p = i, t = 0;
    while (t < term.size() && p < s.size()) {
      if (term[t] == ' ') {
        if (!s[p].isSpace()) break;
        while (p < s.size() && s[p].isSpace()) p++;
        t++;
      } else if (term[t] == s[p]) { t++; p++; }
      else break;
    }
    if (t < term.size()) continue;
    // "the son" in quotes must not match "the sons" or "the son's".
    if (wanted.exact && wordChar(term, term.size() - 1) && p < s.size() &&
        (wordChar(s, p) || (s[p] == '\'' && p + 1 < s.size() && wordChar(s, p + 1)))) continue;
    *length = p - i;
    return i;
  }
  return -1;
}
bool Matcher::test(const QString &text) const {
  if (text.isEmpty() || terms.isEmpty()) return false;
  const QString s = fold(text);
  int n;
  for (const auto &t : terms) if (find(s, t, 0, &n) < 0) return false;
  return true;
}
QList<QPair<int, int>> Matcher::spans(const QString &text) const {
  QList<QPair<int, int>> out;
  const QString s = fold(text);
  for (const auto &t : terms) {
    int n = 0;
    for (int i = find(s, t, 0, &n); i >= 0; i = find(s, t, i + n, &n)) out << qMakePair(i, n);
  }
  return out;
}
