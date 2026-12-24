// Хранение в одном файле SQLite. Встроено в Node.js, ставить ничего не нужно
import { DatabaseSync } from 'node:sqlite';
export function sqliteStore(file) {
  const db = new DatabaseSync(file); db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS offers(token TEXT PRIMARY KEY, deal TEXT UNIQUE, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  const one = (q, ...a) => { const r = db.prepare(q).get(...a); return r ? JSON.parse(r.data) : undefined; };
  return { get: t => one('SELECT data FROM offers WHERE token=?', String(t)), byDeal: d => one('SELECT data FROM offers WHERE deal=?', String(d)), put: o => void db.prepare('INSERT INTO offers VALUES(?,?,?) ON CONFLICT(token) DO UPDATE SET data=excluded.data').run(o.token, o.dealId, JSON.stringify(o)),
    tasks: () => db.prepare('SELECT id, data FROM tasks ORDER BY id').all().map(r => ({ ...JSON.parse(r.data), id: r.id })), addTask: t => void db.prepare('INSERT INTO tasks(data) VALUES(?)').run(JSON.stringify(t)), saveTask: t => void db.prepare('UPDATE tasks SET data=? WHERE id=?').run(JSON.stringify(t), t.id), dropTask: id => void db.prepare('DELETE FROM tasks WHERE id=?').run(id), close: () => db.close() };
}
