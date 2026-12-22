#include "study.h"
#include "sqlite3.h"
#include <QDateTime>
#include <QDir>
#include <QFileInfo>
#include <QJsonDocument>
#include <QJsonObject>
#include <QTimer>
#include <algorithm>

const QStringList Study::colors{"Yellow", "Coral", "Blue", "Purple", "Pink", "Orange"};

namespace {
QString text(sqlite3_stmt *s, int col) {
  return QString::fromUtf8(reinterpret_cast<const char *>(sqlite3_column_text(s, col)), sqlite3_column_bytes(s, col));
}
QString json(const QJsonArray &a) { return QString::fromUtf8(QJsonDocument(a).toJson(QJsonDocument::Compact)); }
QString json(const QJsonObject &o) { return QString::fromUtf8(QJsonDocument(o).toJson(QJsonDocument::Compact)); }
QJsonArray sorted(const QSet<int> &set) {
  QList<int> list(set.begin(), set.end());
  std::sort(list.begin(), list.end());
  QJsonArray a;
  for (int v : list) a << v;
  return a;
}
QString refId(const Ref &r) { return QString("%1:%2:%3").arg(r.b).arg(r.c).arg(r.v); }
Ref refOf(const QString &id) {
  const auto p = id.split(':');
  if (p.size() != 3) return {};
  bool a, b, c;
  Ref r{p[0].toInt(&a), p[1].toInt(&b), p[2].toInt(&c)};
  return a && b && c && r.b > 0 && r.v > 0 && refId(r) == id ? r : Ref{};
}
}

Study::~Study() { sqlite3_close(db); }

bool Study::run(const char *sql, const QVariantList &values) {
  sqlite3_stmt *s = nullptr;
  if (sqlite3_prepare_v2(db, sql, -1, &s, nullptr) != SQLITE_OK) return false;
  for (int i = 0; i < values.size(); i++) {
    int status;
    if (values[i].typeId() == QMetaType::QString) {
      const QByteArray b = values[i].toString().toUtf8();
      status = sqlite3_bind_text64(s, i + 1, b.constData(), b.size(), SQLITE_TRANSIENT, SQLITE_UTF8);
    } else status = sqlite3_bind_int(s, i + 1, values[i].toInt());
    if (status != SQLITE_OK) {
      sqlite3_finalize(s);
      return false;
    }
  }
  const bool ok = sqlite3_step(s) == SQLITE_DONE;
  sqlite3_finalize(s);
  if (!ok) qWarning("Study: %s", sqlite3_errmsg(db));
  return ok;
}

// Everything inside happens, or none of it does. A crash or a full disk in the
// middle leaves the file exactly as it was.
bool Study::write(const std::function<bool()> &steps) {
  if (!run("begin immediate")) return false;
  if (steps() && run("commit")) return true;
  sqlite3_exec(db, "rollback", nullptr, nullptr, nullptr);
  return false;
}
// When a save fails, what you made stays on screen and Selah keeps trying.
void Study::settle(bool ok) {
  // A successful incremental write must also flush any earlier failed writes.
  setSaved(ok && (saved || saveAll()));
}
void Study::setSaved(bool ok) {
  if (saved == ok) return;
  if (!ok && !retry) {
    retry = new QTimer(this);
    retry->setInterval(5000);
    connect(retry, &QTimer::timeout, this, &Study::retryNow);
  }
  if (retry) ok ? retry->stop() : retry->start();
  saved = ok;
  emit savedChanged(ok);
}
bool Study::saveAll() {
  return write([this] {
    bool ok = run("delete from setting") && run("delete from mark") && run("delete from read") && writePassages();
    for (auto it = settings.begin(); ok && it != settings.end(); ++it) ok = run("insert into setting values(?,?)", {it.key(), it.value()});
    for (auto it = marks.begin(); ok && it != marks.end(); ++it)
      ok = run("insert into mark values(?,?,?,?)", {it.key(), it->bookmark ? 1 : 0, it->highlight, it->note});
    const auto keys = chapters.keys();
    for (int key : keys) ok = ok && writeChapter(key);
    return ok;
  });
}
bool Study::writePassages() {
  bool ok = run("delete from passage");
  for (int n = 0; ok && n < passages.size(); n++)
    ok = run("insert into passage values(?,?,?,?,?)", {n, passages[n].b, passages[n].c, passages[n].first, passages[n].last});
  return ok;
}

namespace {
// Runs a query to its end. Anything but SQLITE_OK means some of it was not read.
int each(sqlite3 *db, const char *sql, const std::function<void(sqlite3_stmt *)> &row) {
  sqlite3_stmt *s = nullptr;
  int code = sqlite3_prepare_v2(db, sql, -1, &s, nullptr);
  if (code != SQLITE_OK) return code;
  while ((code = sqlite3_step(s)) == SQLITE_ROW) row(s);
  sqlite3_finalize(s);
  return code == SQLITE_DONE ? SQLITE_OK : code;
}
}

// Reads everything and checks it. Nothing is written over until all of it has been
// read, because saving again from an incomplete picture would lose the rest.
int Study::load(const QString &path) {
  settings.clear(); marks.clear(); chapters.clear(); passages.clear(); damaged.clear();
  int code = sqlite3_open(path.toUtf8().constData(), &db);
  if (code != SQLITE_OK) return code;
  sqlite3_busy_timeout(db, 1500);
  sqlite3_db_config(db, SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, 1, nullptr);   // until we know the file is sound
  code = sqlite3_exec(db, "PRAGMA cache_size=-128; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;"
    "create table if not exists setting(key text primary key, value text not null) without rowid;"
    "create table if not exists mark(ref integer primary key, bookmark int not null, highlight text not null, note text not null);"
    "create table if not exists read(chapter integer primary key, verses text not null);"
    "create table if not exists passage(position int not null, b int not null, c int not null, first int not null, last int not null);"
    , nullptr, nullptr, nullptr);
  if (code != SQLITE_OK) return code;
  const auto keep = [&code](int c) { if (code == SQLITE_OK) code = c; };
  keep(each(db, "select key,value from setting", [this](sqlite3_stmt *s) { settings.insert(text(s, 0), text(s, 1)); }));
  keep(each(db, "select ref,bookmark,highlight,note from mark", [this](sqlite3_stmt *s) {
    const int key = sqlite3_column_int(s, 0);
    const Ref r = Ref::fromKey(key);
    if (bible.valid(r) && r.v) marks.insert(key, {sqlite3_column_int(s, 1) != 0, text(s, 2), text(s, 3)});
    else damaged << Damage{"mark", QString::number(key), json(QJsonArray{sqlite3_column_int(s, 1), text(s, 2), text(s, 3)}), "a note or highlight"};
  }));
  keep(each(db, "select chapter,verses from read", [this](sqlite3_stmt *s) {
    const int key = sqlite3_column_int(s, 0), length = bible.length(key / 1000, key % 1000);
    const QString raw = text(s, 1);
    QJsonParseError parse;
    const auto doc = QJsonDocument::fromJson(raw.toUtf8(), &parse);
    bool sound = length && parse.error == QJsonParseError::NoError && doc.isArray();
    QSet<int> set;
    if (sound) for (const auto &v : doc.array()) {
      const int n = v.toInt(-1);             // -1 for anything that isn't a whole number
      if (n >= 1 && n <= length) set << n; else sound = false;
    }
    if (length && !set.isEmpty()) chapters.insert(key, set);
    if (!sound) damaged << Damage{"read", QString::number(key), raw, length ? bible.label(Ref{key / 1000, key % 1000, 0}) : "an unknown chapter"};
  }));
  keep(each(db, "select b,c,first,last from passage order by position", [this](sqlite3_stmt *s) {
    const Range r{sqlite3_column_int(s, 0), sqlite3_column_int(s, 1), sqlite3_column_int(s, 2), sqlite3_column_int(s, 3)};
    if (bible.valid(r)) passages << r;
    else damaged << Damage{"passage", {}, json(QJsonArray{r.b, r.c, r.first, r.last}), "a saved passage"};
  }));
  return code;
}

bool Study::open(const QString &path, QString *error) {
  const auto fail = [&](const QString &why) {
    *error = db ? why + "\n\n" + QString::fromUtf8(sqlite3_errmsg(db)) : why;
    sqlite3_close(db);
    db = nullptr;
    return false;
  };
  int code = load(path) & 0xff;
  if (code == SQLITE_CORRUPT || code == SQLITE_NOTADB) {
    // The file itself is broken. Put it aside whole, then go on with whatever could be read.
    const auto s = settings; const auto m = marks; const auto c = chapters; const auto p = passages;
    sqlite3_close(db);
    db = nullptr;
    const QFileInfo f(path);
    const QString name = f.completeBaseName() + " damaged " + QDateTime::currentDateTime().toString("yyyy-MM-dd HHmmss") + ".db", aside = f.dir().filePath(name);
    // Never attach an old journal to a newly created study. If moving one
    // part fails, put the others back before returning the error.
    QStringList moved;
    for (const QString suffix : {"-shm", "-wal", "-journal", ""}) {
      if (!suffix.isEmpty() && !QFileInfo::exists(path + suffix)) continue;
      if (!QFile::rename(path + suffix, aside + suffix)) {
        for (const auto &x : moved) QFile::rename(aside + x, path + x);
        return fail("Selah couldn’t move all parts of the damaged study file. No new study was created. "
                    "Keep all the files in " + QDir::toNativeSeparators(f.dir().path()) + " together for recovery.");
      }
      moved.prepend(suffix);
    }
    if (load(path) != SQLITE_OK) return fail("The file with your notes is damaged. It’s still in " + f.dir().path() + " as “" + name + "”.");
    settings = s; marks = m; chapters = c; passages = p;
    if (!saveAll()) return fail("The file with your notes is damaged. It’s still in " + f.dir().path() + " as “" + name + "”.");
    notice = "The file with your notes was damaged, so Selah started a new one" + QString(m.isEmpty() && c.isEmpty() && p.isEmpty() ? "." : " with everything it could still read.") +
      "\n\nThe old file wasn’t deleted. It’s in " + QDir::toNativeSeparators(f.dir().path()) + " as “" + name + "”.\n\nIf you have a study backup, choose File, then Bring in a study backup.";
  } else if (code != SQLITE_OK) {
    return fail("Another program may be using the file with your notes, or Selah can’t read it right now. Nothing was changed.");
  } else if (!damaged.isEmpty()) {
    // Single entries make no sense. Move the originals to their own table, in one step.
    QStringList names;
    for (const auto &d : damaged) if (!names.contains(d.name)) names << d.name;
    const bool ok = write([this] {
      bool good = run("create table if not exists damaged(source text not null, key text not null, value text not null, found text not null)");
      const QString now = QDateTime::currentDateTime().toString(Qt::ISODate);
      for (const auto &d : damaged) {
        good = good && run("insert into damaged values(?,?,?,?)", {d.source, d.key, d.value, now});
        if (d.source == "read") good = good && writeChapter(d.key.toInt());
        if (d.source == "mark") good = good && run("delete from mark where ref=?", {d.key.toInt()});
      }
      return good && writePassages();
    });
    if (!ok) return fail("Some of your saved study is damaged, and Selah couldn’t put it aside safely. Nothing was changed.");
    const QString what = names.size() > 3 ? QStringList(names.mid(0, 3)).join(", ") + QString(" and %1 more").arg(names.size() - 3) : names.join(", ");
    notice = "Part of your saved study was damaged: " + what + ".\n\nEverything else is here. Selah kept the damaged part aside and didn’t delete it, but it can’t show it, so a chapter may look unread.\n\nIf you have a study backup, choose File, then Bring in a study backup.";
  }
  damaged.clear();
  sqlite3_db_config(db, SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, 0, nullptr);
  const auto g = QJsonDocument::fromJson(setting("gold").toUtf8()).object();
  const GoldWord w{g["edition"].toString(), g["word"].toString(), Ref::fromKey(g["ref"].toInt()), g["at"].toInt()};
  if (bible.valid(w.ref) && w.ref.v && bible.editionIndex(w.edition) >= 0) word = w;
  return true;
}

void Study::setSetting(const QString &key, const QString &value) {
  if (settings.contains(key) && settings[key] == value) return;
  settings[key] = value;
  settle(run("insert or replace into setting values(?,?)", {key, value}));
}

void Study::setMark(const Ref &r, const Mark &m) {
  if (m.isEmpty()) {
    marks.remove(r.key());
    settle(run("delete from mark where ref=?", {r.key()}));
  } else {
    marks[r.key()] = m;
    settle(run("insert or replace into mark values(?,?,?,?)", {r.key(), m.bookmark ? 1 : 0, m.highlight, m.note}));
  }
  emit marksChanged();
}

int Study::chaptersRead(int b) const {
  int n = 0;
  for (int c = 1; c <= bible.counts[b - 1].size(); c++) n += chapterRead(b, c);
  return n;
}
bool Study::bookStarted(int b) const {
  const auto it = chapters.lowerBound(b * 1000);
  return it != chapters.end() && it.key() / 1000 == b;
}
bool Study::writeChapter(int key) {
  if (chapters.value(key).isEmpty()) {
    chapters.remove(key);
    return run("delete from read where chapter=?", {key});
  }
  return run("insert or replace into read values(?,?)", {key, json(sorted(chapters[key]))});
}
QList<int> Study::markRead(const Range &r) {
  QList<int> added;
  if (!bible.valid(r)) return added;
  auto &set = chapters[r.b * 1000 + r.c];
  for (int v = r.first; v <= r.last; v++) if (!set.contains(v)) { set << v; added << v; }
  settle(writeChapter(r.b * 1000 + r.c));
  emit progressChanged();
  return added;
}
void Study::unmarkRead(int b, int c, const QList<int> &verses) {
  auto &set = chapters[b * 1000 + c];
  for (int v : verses) set.remove(v);
  settle(writeChapter(b * 1000 + c));
  emit progressChanged();
}
Ref Study::firstUnread(int b, int c) const {
  const int n = bible.counts.value(b - 1).size();
  for (int i = c ? c : 1; i <= (c ? c : n); i++) {
    const auto set = read(b, i);
    for (int v = 1; v <= bible.length(b, i); v++) if (!set.contains(v)) return {b, i, v};
  }
  return {};
}
// Finish the other books in the same group before moving on.
Ref Study::resume(int b) const {
  const Group *g = bible.groupOf(b);
  if (!g) return {};
  QList<int> order;
  for (int i = b; i <= g->last; i++) order << i;
  for (int i = g->first; i < b; i++) order << i;
  for (int i = g->last + 1; i <= 66; i++) order << i;
  for (int i = 1; i < g->first; i++) order << i;
  for (int i : order) if (const Ref r = firstUnread(i); r.ok()) return r;
  return {};
}
Ref Study::nextUnread(int b, int c, int end) const {
  const auto set = read(b, c);
  for (int v = end + 1; v <= bible.length(b, c); v++) if (!set.contains(v)) return {b, c, v};
  for (int i = c + 1; i <= bible.counts[b - 1].size(); i++) if (const Ref r = firstUnread(b, i); r.ok()) return r;
  return resume(b);
}

void Study::setGold(const GoldWord &w) {
  word = w;
  setSetting("gold", w.ok() ? json(QJsonObject{{"edition", w.edition}, {"word", w.word}, {"ref", w.ref.key()}, {"at", w.at}}) : QString());
  emit goldChanged();
}

QList<Ref> Study::history() const {
  QList<Ref> out;
  for (const auto &v : QJsonDocument::fromJson(setting("history").toUtf8()).array())
    if (const Ref r = Ref::fromKey(v.toInt()); bible.valid(r)) out << r;
  return out;
}
void Study::visit(const Ref &r) {
  QJsonArray a{r.key()};
  for (const Ref &old : history())
    if (!(old.b == r.b && old.c == r.c) && a.size() < 30) a << old.key();
  setSetting("history", json(a));
}

// The same file the current Selah saves and opens (format 5).
QByteArray Study::exportBackup() const {
  QJsonObject m, read;
  for (auto it = marks.begin(); it != marks.end(); ++it) {
    QJsonObject o;
    if (it->bookmark) o["bookmark"] = true;
    if (!it->highlight.isEmpty()) o["highlight"] = it->highlight;
    if (!it->note.isEmpty()) o["note"] = it->note;
    m[refId(Ref::fromKey(it.key()))] = o;
  }
  for (auto it = chapters.begin(); it != chapters.end(); ++it)
    if (!it->isEmpty()) read[QString("%1:%2").arg(it.key() / 1000).arg(it.key() % 1000)] = sorted(*it);
  QJsonArray p;
  for (const auto &r : passages) p << QJsonArray{r.b, r.c, r.first, r.last};
  return QJsonDocument(QJsonObject{{"selah", 5}, {"marks", m}, {"progress", QJsonObject{{"chapters", read}}}, {"passages", p}}).toJson();
}

// Check the whole file before changing anything. What is already here wins.
bool Study::importBackup(const QByteArray &data, QString *error) {
  *error = "Choose a valid Selah study backup.";
  const auto root = QJsonDocument::fromJson(data).object();
  const int version = root["selah"].toInt();
  if (version < 1 || version > 5 || !root["marks"].isObject()) return false;
  QMap<int, Mark> newMarks;
  const auto m = root["marks"].toObject();
  for (auto it = m.begin(); it != m.end(); ++it) {
    const Ref r = refOf(it.key());
    if (!r.ok() || !bible.valid(r) || !it->isObject()) return false;
    const auto o = it->toObject();
    if ((o.contains("bookmark") && !o["bookmark"].isBool() && !o["bookmark"].isNull()) ||
        (o.contains("highlight") && !o["highlight"].isString() && !o["highlight"].isNull()) ||
        (o.contains("note") && !o["note"].isString() && !o["note"].isNull())) return false;
    Mark mark;
    mark.bookmark = o["bookmark"].toBool();
    mark.highlight = o["highlight"].toString();
    if (mark.highlight == "Green") mark.highlight = "Coral";   // renamed in an older Selah
    if (!colors.contains(mark.highlight)) mark.highlight.clear();
    mark.note = o["note"].toString().trimmed().isEmpty() ? QString() : o["note"].toString();
    if (mark.isEmpty()) return false;
    newMarks.insert(r.key(), mark);
  }
  QMap<int, QSet<int>> newRead;
  if (version >= 2) {
    if (!root["progress"].toObject()["chapters"].isObject()) return false;
    const auto read = root["progress"].toObject()["chapters"].toObject();
    for (auto it = read.begin(); it != read.end(); ++it) {
      const auto p = it.key().split(':');
      const int b = p.value(0).toInt(), c = p.value(1).toInt();
      if (p.size() != 2 || !bible.length(b, c) || !it->isArray()) return false;
      for (const auto &v : it->toArray()) {
        if (v.toInt() < 1 || v.toInt() > bible.length(b, c)) return false;
        newRead[b * 1000 + c] << v.toInt();
      }
    }
  }
  QList<Range> newPassages;
  if (version >= 3) {
    if (!root["passages"].isArray()) return false;
    for (const auto &v : root["passages"].toArray()) {
      const auto a = v.toArray();
      if (a.size() != 4) return false;
      const Range r{a.at(0).toInt(), a.at(1).toInt(), a.at(2).toInt(), a.at(3).toInt()};
      if (!bible.valid(r)) return false;
      if (!newPassages.contains(r)) newPassages << r;
    }
  }
  // Build the result beside what you have. Swap it in only once it is safely on disk.
  const auto oldMarks = marks;
  const auto oldChapters = chapters;
  const auto oldPassages = passages;
  for (auto it = newMarks.begin(); it != newMarks.end(); ++it) {
    Mark mine = marks.value(it.key());
    mine.bookmark |= it->bookmark;
    if (mine.highlight.isEmpty()) mine.highlight = it->highlight;
    if (mine.note.isEmpty()) mine.note = it->note;
    marks[it.key()] = mine;
  }
  for (auto it = newRead.begin(); it != newRead.end(); ++it) chapters[it.key()].unite(*it);
  for (const auto &r : newPassages) if (!passages.contains(r)) passages << r;
  if (!saveAll()) {
    marks = oldMarks;
    chapters = oldChapters;
    passages = oldPassages;
    *error = "Selah couldn’t save that file to this computer, so nothing was changed. Check that the disk isn’t full, then try again.";
    return false;
  }
  setSaved(true);
  error->clear();
  emit marksChanged();
  emit progressChanged();
  return true;
}
