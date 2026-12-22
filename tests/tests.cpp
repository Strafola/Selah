#include "study.h"
#include <QCoreApplication>
#include <QElapsedTimer>
#include <QDir>
#include <QFile>
#include <QJsonDocument>
#include <QJsonArray>
#include <QJsonObject>
#include <QTemporaryDir>
#include "sqlite3.h"
#ifdef Q_OS_UNIX
#include <csignal>
#include <sys/wait.h>
#include <unistd.h>
#endif
// Another program's view of the file: what is really on the disk.
static QString disk(const QString &path, const char *sql) {
  sqlite3 *db = nullptr;
  sqlite3_open(path.toUtf8().constData(), &db);
  sqlite3_busy_timeout(db, 3000);
  sqlite3_stmt *s = nullptr;
  sqlite3_prepare_v2(db, sql, -1, &s, nullptr);
  const QString out = sqlite3_step(s) == SQLITE_ROW ? QString::fromUtf8(reinterpret_cast<const char *>(sqlite3_column_text(s, 0))) : QString();
  sqlite3_finalize(s);
  sqlite3_close(db);
  return out;
}
static const char *counts = "select (select count(*) from mark)||' '||(select count(*) from read)||' '||(select count(*) from passage)";
static int failures = 0, checks = 0;
static void check(bool ok, const QString &what) { checks++; if (!ok) { failures++; qWarning("FAILED %s", qPrintable(what)); } }
static QString id(const Ref &r) { return !r.ok() ? QString() : r.v ? QString("%1:%2:%3").arg(r.b).arg(r.c).arg(r.v) : QString("%1:%2").arg(r.b).arg(r.c); }
int main(int argc, char **argv) {
  QCoreApplication app(argc, argv);
  if (app.arguments().size() != 3) { qWarning("Usage: selah-tests selah.db fixtures.json"); return 2; }
  QFile f(app.arguments()[2]);
  if (!f.open(QIODevice::ReadOnly)) return 2;
  const auto want = QJsonDocument::fromJson(f.readAll()).object();
  Bible bible;
  QString error;
  if (!bible.open(app.arguments()[1], &error)) { qWarning("%s", qPrintable(error)); return 2; }
  for (const auto &x : want["refs"].toArray()) { const auto a = x.toArray(); const QString got = id(bible.reference(a[0].toString())); check(got == a[1].toString(), a[0].toString() + " gave " + got + ", expected " + a[1].toString()); }
  for (const auto &x : want["searches"].toArray()) {
    const auto a = x.toArray();
    const QString s = a[2].toString();
    const int scope = s == "all" ? int(Bible::Everything) : s == "ot" ? int(Bible::OldTestament) : s == "nt" ? int(Bible::NewTestament) : s.toInt();
    QElapsedTimer t; t.start();
    const auto hits = bible.search(bible.editionIndex(a[0].toString()), a[1].toString(), scope);
    if (scope == 0) qInfo("%s %s: %d verses in %lld ms", qPrintable(a[0].toString()), qPrintable(a[1].toString()), int(hits.size()), t.elapsed());
    check(hits.size() == a[3].toInt(), "search " + a[1].toString() + QString(" gave %1, expected %2").arg(hits.size()).arg(a[3].toInt()));
    const auto first = a[4].toArray();
    for (int i = 0; i < first.size() && i < hits.size(); i++) check(id(hits[i].ref) == first[i].toString(), "search order " + a[1].toString());
    if (!hits.isEmpty()) check(id(hits.last().ref) == a[5].toString(), "last result " + a[1].toString());
  }
  for (const auto &x : want["sections"].toArray()) { const auto a = x.toArray(); const Range r = bible.section(a[0].toInt(), a[1].toInt(), a[2].toInt()); check(r.first == a[3].toInt() && r.last == a[4].toInt(), "section " + bible.label(r)); }
  for (const auto &x : want["comments"].toArray()) {
    const auto a = x.toArray();
    int author = 0;
    for (int i = 0; i < bible.authors.size(); i++) if (bible.authors[i].id == a[0].toString()) author = i;
    const auto list = bible.comments(author, a[1].toInt(), a[2].toInt());
    const Comment *e = Bible::commentFor(list, a[3].toInt());
    check(e ? e->first == a[4].toInt(-1) && e->last == a[5].toInt(-1) && e->text.size() == a[6].toInt() : a[4].isNull(), "comment " + a[0].toString() + QString(" %1:%2:%3").arg(a[1].toInt()).arg(a[2].toInt()).arg(a[3].toInt()));
  }
  QTemporaryDir dir;
  if (!dir.isValid()) return 2;
  {
    // A Preview 3 book has a normal length prefix followed by an SZ1 block.
    // Reproduce the mismatch in a disposable copy, never the bundled file.
    const QString path = dir.filePath("incompatible.db");
    for (const char *change : {"update book set body=x'00000100535A3100' where id=1",
                               "delete from meta where key='aliases'"}) {
      if (!QFile::copy(app.arguments()[1], path)) return 2;
      QFile::setPermissions(path, QFile::permissions(path) | QFile::WriteOwner);
      disk(path, change);
      {
        Bible other;
        QString why;
        check(!other.open(path, &why) && why.contains("different version"), QString("reject incompatible Bible after ") + change);
      }
      if (!QFile::remove(path)) return 2;
    }
  }
  check(!bible.reference("3:16", 0).ok(), "a chapter lookup needs a valid current book");
  const QByteArray backup = QJsonDocument(want["backup"].toObject()).toJson();
  {
    Study study(bible);
    check(study.open(dir.filePath("a.db"), &error), "open study: " + error);
    for (const auto &x : want["next"].toArray()) {
      const auto a = x.toArray();
      const Range r{a[0].toInt(), a[1].toInt(), a[2].toInt(), a[3].toInt()};
      study.markRead(r);
      check(id(study.nextUnread(r.b, r.c, r.last)) == a[4].toString(), "next after " + bible.label(r));
      check(id(study.firstUnread(r.b)) == a[5].toString(), "first unread in " + bible.bookName(r.b));
    }
  }
  {
    Study study(bible);
    check(study.open(dir.filePath("b.db"), &error), "open second study");
    study.setMark({1, 1, 1}, {false, "Blue", "mine"});
    check(study.importBackup(backup, &error), "import: " + error);
    check(study.mark({1, 1, 1}).bookmark && study.mark({1, 1, 1}).highlight == "Blue" && study.mark({1, 1, 1}).note == "mine", "import keeps what is here");
    check(study.mark({43, 3, 16}).highlight == "Coral", "old green becomes coral");
    check(study.mark({43, 3, 16}).note == QString::fromUtf8("God’s love “for me” ❤"), "note text");
    check(study.savedPassages().size() == 2, "saved passages");
    study.setGold({"BSB", "shepherd", {19, 23, 1}, 16});
    const QByteArray beforeBad = study.exportBackup();
    check(!study.importBackup(R"({"selah":1,"marks":{"1:1:3":{"bookmark":true,"note":7}}})", &error),
          "reject an invalid note even when the bookmark is valid");
    check(!study.importBackup(R"({"selah":5,"marks":{},"progress":{"chapters":{}},"passages":[[1,1]]})", &error),
          "reject an incomplete passage");
    check(beforeBad == study.exportBackup(), "invalid backup records change nothing");
    for (const char *bad : {"", "[]", "{}", "{\"selah\":9,\"marks\":{}}", "{\"selah\":5,\"marks\":{\"43:99:1\":{\"bookmark\":true}},\"progress\":{\"chapters\":{}},\"passages\":[]}",
         "{\"selah\":5,\"marks\":{},\"progress\":{\"chapters\":{\"1:1\":[99]}},\"passages\":[]}", "{\"selah\":5,\"marks\":{},\"progress\":{\"chapters\":{}},\"passages\":[[1,1,9,2]]}"})
      check(!study.importBackup(bad, &error), QString("refuse ") + bad);
  }
  {
    // Close, open again: everything is still there, and the backup matches the original format.
    Study study(bible);
    check(study.open(dir.filePath("b.db"), &error), "reopen");
    check(study.gold().word == "shepherd" && study.gold().at == 16, "gold word survives");
    const auto out = QJsonDocument::fromJson(study.exportBackup()).object();
    check(out["progress"] == want["backup"].toObject()["progress"], "progress round trip");
    check(out["passages"] == want["backup"].toObject()["passages"], "passages round trip");
    check(out["marks"].toObject()["66:22:21"] == want["backup"].toObject()["marks"].toObject()["66:22:21"], "marks round trip");
  }
  {
    // A disk that refuses to save: nothing half done, nothing lost, saved once it works again
    const QString path = dir.filePath("c.db");
    Study study(bible);
    check(study.open(path, &error), "open third study");
    study.setMark({1, 1, 1}, {false, "Blue", "mine"});
    disk(path, "create trigger full_mark before insert on mark begin select raise(abort,'disk full'); end");
    study.setMark({1, 1, 2}, {false, {}, "written while the disk was full"});
    check(!study.allSaved(), "a failed save is noticed");
    check(study.mark({1, 1, 2}).note.startsWith("written"), "the note stays on screen");
    check(disk(path, counts) == "1 0 0", "the first note is untouched on disk");
    study.setSetting("points", "15");
    check(!study.allSaved(), "a later save that works doesn't hide the earlier failure");
    check(disk(path, counts) == "1 0 0", "trying again never loses what was there");
    disk(path, "drop trigger full_mark");
    disk(path, "create table writes(ref integer)");
    disk(path, "create trigger count_saves after insert on mark begin insert into writes values(new.ref); end");
    QElapsedTimer t; t.start();
    while (!study.allSaved() && t.elapsed() < 9000) QCoreApplication::processEvents(QEventLoop::AllEvents, 50);
    check(study.allSaved(), "it saves by itself once the disk works");
    check(disk(path, "select count(*) from writes where ref=1001002") == "1", "one retry writes the waiting note only once");
    disk(path, "drop trigger count_saves");
    check(disk(path, "select note from mark where ref=1001002").startsWith("written"), "the waiting note reached the disk");

    // An import that fails at its very last step
    disk(path, "create trigger full_passage before insert on passage begin select raise(abort,'disk full'); end");
    const QString before = disk(path, counts);
    check(!study.importBackup(backup, &error) && error.contains("nothing was changed"), "a failed import says so");
    check(disk(path, counts) == before, "a failed import leaves the disk alone");
    check(study.allMarks().size() == 2 && study.savedPassages().isEmpty(), "a failed import leaves the screen alone");
    check(study.allSaved(), "nothing is waiting after a failed import");
    disk(path, "drop trigger full_passage");
    check(study.importBackup(backup, &error), "the same import works afterwards");
    check(study.mark({1, 1, 1}).note == "mine" && study.savedPassages().size() == 2, "and keeps both");
    const QString now = disk(path, counts);
    for (int part : {10, 40, 75, 99}) check(!study.importBackup(backup.left(backup.trimmed().size() * part / 100), &error), QString("refuse a file cut off at %1%").arg(part));
    check(disk(path, counts) == now, "a cut-off file changes nothing");
  }
  {
    // Long notes: nothing is cut, on screen, on disk, or from an old backup
    const QString path = dir.filePath("long.db"), text = QString(12000, 'a') + "END";
    {
      Study study(bible);
      study.open(path, &error);
      study.setMark({1, 1, 1}, {false, {}, text});
      const QByteArray v1 = QJsonDocument(QJsonObject{{"selah", 1}, {"marks", QJsonObject{{"1:1:2", QJsonObject{{"note", text}}}}}}).toJson();
      check(study.importBackup(v1, &error), "import a version 1 backup");
    }
    Study study(bible);
    study.open(path, &error);
    check(study.mark({1, 1, 1}).note == text, "a long note survives closing");
    check(study.mark({1, 1, 2}).note == text, "a long note survives an old backup");
  }
  for (const QString bad : {"{broken", "[1,2", "[1,99]", "\"x\"", "[1.5]", ""}) {
    // Damaged progress: say so, keep the original, and never let a later save wipe it
    const QString path = dir.filePath("bad.db");
    QFile::remove(path);
    { Study s(bible); s.open(path, &error); s.markRead({1, 1, 1, 5}); s.markRead({1, 2, 1, 3}); s.setMark({1, 1, 1}, {false, {}, "keep me"}); }
    disk(path, "insert into passage values(0,1,1,1,3)");
    disk(path, ("update read set verses='" + bad + "' where chapter=1001").toUtf8().constData());
    const char *kept = "select group_concat(v,'|') from (select verses v from read where chapter=1001 union all select value v from damaged)";
    {
      Study s(bible);
      check(s.open(path, &error), "open with a damaged row");
      check(!s.notice.isEmpty(), "say that something was damaged: " + bad);
      check(s.importBackup("{\"selah\":1,\"marks\":{}}", &error), "import an empty backup");
      s.markRead({1, 1, 2, 2});
      check(s.read(1, 2).size() == 3 && s.mark({1, 1, 1}).note == "keep me" && s.savedPassages().size() == 1, "everything else is still here");
    }
    check(disk(path, kept).split('|').contains(bad), "the damaged original is kept: " + bad);
    { Study s(bible); s.open(path, &error); check(s.notice.isEmpty(), "say it only once"); }
  }
  {
    // The whole file is damaged: put it aside untouched and start again
    const QString folder = dir.filePath("broken"), path = folder + "/study.db";
    QDir().mkpath(folder);
    const QByteArray junk = QByteArray("this is not a database ").repeated(400);
    { QFile f(path); if (f.open(QIODevice::WriteOnly)) f.write(junk); }
    Study s(bible);
    check(s.open(path, &error), "start again beside a broken file");
    check(!s.notice.isEmpty(), "say so");
    bool same = false;
    for (const auto &f : QDir(folder).entryInfoList(QDir::Files)) if (f.fileName() != "study.db") { QFile x(f.filePath()); if (x.open(QIODevice::ReadOnly)) same |= x.readAll() == junk; }
    check(same, "the broken file is kept byte for byte");
    s.setMark({1, 1, 1}, {true, {}, {}});
    check(s.allSaved() && disk(path, counts) == "1 0 0", "and the new one works");
  }
  {
    // Another program has the file locked: don't start with an empty view of it
    const QString path = dir.filePath("locked.db");
    { Study s(bible); s.open(path, &error); s.setMark({1, 1, 1}, {true, {}, {}}); }
    disk(path, "pragma journal_mode=delete");
    sqlite3 *other = nullptr;
    sqlite3_open(path.toUtf8().constData(), &other);
    sqlite3_exec(other, "begin exclusive; insert into passage values(0,1,1,1,1)", nullptr, nullptr, nullptr);
    { Study s(bible); check(!s.open(path, &error) && !error.isEmpty(), "refuse a locked file"); }
    sqlite3_exec(other, "rollback", nullptr, nullptr, nullptr);
    sqlite3_close(other);
    check(disk(path, counts) == "1 0 0" && QDir(dir.path()).entryList({"*damaged*"}).isEmpty(), "and leave it alone");
  }
#ifdef Q_OS_UNIX
  {
    // Kill the program at random moments during a large import. Afterwards: all old, or all new.
    QJsonObject marks, read;
    QJsonArray passages;
    for (int b = 1; b <= 66; b++) for (int c = 1; bible.length(b, c) > 0; c++) {
      QJsonArray verses;
      for (int v = 1; v <= bible.length(b, c); v++) {
        verses << v;
        if (v % 2) marks[QString("%1:%2:%3").arg(b).arg(c).arg(v)] = QJsonObject{{"note", QString("Note %1 ").arg(v).repeated(12)}};
      }
      read[QString("%1:%2").arg(b).arg(c)] = verses;
      passages << QJsonArray{b, c, 1, 1};
    }
    const int total = marks.size();
    const QByteArray big = QJsonDocument(QJsonObject{{"selah", 5}, {"marks", marks}, {"progress", QJsonObject{{"chapters", read}}}, {"passages", passages}}).toJson();
    int old = 0, done = 0, broken = 0, longest = 0;
    for (int round = 0; round < 40; round++) {
      const QString path = dir.filePath(QString("k%1.db").arg(round));
      { Study s(bible); s.open(path, &error); s.setMark({1, 1, 2}, {false, {}, "mine"}); }
      int ready[2];
      if (pipe(ready)) { check(false, "open test pipe"); break; }
      const pid_t child = fork();
      if (child < 0) {
        close(ready[0]); close(ready[1]);
        check(false, "start import test process");
        break;
      }
      if (!child) {
        close(ready[0]);
        Study s(bible);
        QString e;
        if (!s.open(path, &e)) _exit(1);
        const ssize_t sent = ::write(ready[1], "x", 1);
        close(ready[1]);
        _exit(sent == 1 && s.importBackup(big, &e) ? 0 : 1);
      }
      char go;
      QElapsedTimer t; t.start();
      close(ready[1]);
      const bool started = ::read(ready[0], &go, 1) == 1;
      close(ready[0]);
      if (!started) {
        waitpid(child, nullptr, 0);
        check(false, "start test import");
        break;
      }
      if (round) usleep(useconds_t(longest * 1000. * round / 40)); else { waitpid(child, nullptr, 0); longest = int(t.elapsed()); }
      if (round) { kill(child, SIGKILL); waitpid(child, nullptr, 0); }
      const QString left = disk(path, counts);
      // "mine" was on an even verse, so a finished import has one more
      if (left == "1 0 0") old++; else if (left == QString("%1 1189 1189").arg(total + 1)) done++; else { broken++; qWarning("half an import: %s", qPrintable(left)); }
      check(disk(path, "pragma integrity_check") == "ok" && disk(path, "select note from mark where ref=1001002") == "mine", "file is sound after being killed");
    }
    qInfo("killed during a %d-note import (%d ms): %d times nothing changed, %d times it had finished, %d half done", total, longest, old, done, broken);
    check(!broken && old && done && old + done == 40, "never half an import");
  }
#endif
  qInfo("%d checks, %d failures", checks, failures);
  return failures ? 1 : 0;
}
