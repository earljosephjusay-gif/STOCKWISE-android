import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const source = readFileSync("shared/java/stockwise/Host.java", "utf8");
test("SQLite host DDL: uniqueness, transactional rollback and atomic replacement", () => {
  let db = new DatabaseSync(":memory:");
  for (let [, sql] of source.matchAll(
    /db\.execSQL\("((?:CREATE TABLE|INSERT INTO meta)[^"]+)"\)/g,
  ))
    db.exec(sql);
  let insert = db.prepare("INSERT INTO journal(uid,payload) VALUES(?,?)");
  insert.run("base", "{}");
  db.exec("BEGIN;UPDATE meta SET rev=1;");
  insert.run("partial", "{}");
  assert.throws(() => insert.run("base", "{}"));
  db.exec("ROLLBACK");
  assert.equal(db.prepare("SELECT rev FROM meta").get().rev, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM journal").get().n, 1);
  db.exec("BEGIN;DELETE FROM journal");
  assert.throws(() => insert.run("bad", ""));
  db.exec("ROLLBACK");
  assert.equal(db.prepare("SELECT uid FROM journal").get().uid, "base");
  db.close();
});
