import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { starterBranch } from './starter-branch.js';

export function openSqliteStore() {
  const dataFile = process.env.LOG_DB || 'data/log-keeper.sqlite';
  mkdirSync(dirname(dataFile), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dataFile);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS branches (id TEXT PRIMARY KEY, config TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS visits (
      code TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id),
      branch_name TEXT NOT NULL, form_name TEXT NOT NULL, answers TEXT NOT NULL,
      arrived TEXT NOT NULL, departed TEXT, checkout INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS visits_pending_checkout ON visits(branch_id) WHERE checkout = 1 AND departed IS NULL;
  `);
  const read = id => {
    const row = db.prepare('SELECT config FROM branches WHERE id = ?').get(id);
    return row && JSON.parse(row.config);
  };
  const save = branch => db.prepare('INSERT INTO branches VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET config = excluded.config')
    .run(branch.id, JSON.stringify(branch));
  db.prepare('INSERT OR IGNORE INTO branches VALUES (?, ?)').run(starterBranch.id, JSON.stringify(starterBranch));
  return {
    read,
    save,
    listBranches() {
      const rows = db.prepare(`
        SELECT config, EXISTS (SELECT 1 FROM visits
          WHERE branch_id = branches.id AND checkout = 1 AND departed IS NULL) AS pending
        FROM branches ORDER BY rowid
      `).all();
      return rows.map(row => {
        const branch = JSON.parse(row.config);
        return { ...branch, canCheckout: branch.checkout || Boolean(row.pending) };
      });
    },
    createVisit(code, visit) {
      db.prepare('INSERT INTO visits VALUES (?, ?, ?, ?, ?, ?, NULL, ?)')
        .run(code, visit.branch_id, visit.branch_name, visit.form_name, JSON.stringify(visit.answers),
          visit.arrived, Number(visit.checkout));
    },
    checkout(code, branch, departed) {
      const result = db.prepare('UPDATE visits SET departed = COALESCE(departed, ?) WHERE code = ? AND branch_id = ? AND checkout = 1')
        .run(departed, code, branch);
      return result.changes > 0;
    },
    listVisits(offset) {
      return db.prepare('SELECT branch_name, form_name, answers, arrived, departed, checkout FROM visits ORDER BY rowid DESC LIMIT 51 OFFSET ?')
        .all(offset).map(row => ({ ...row, answers: JSON.parse(row.answers) }));
    }
  };
}
