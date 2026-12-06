// Imitación mínima de la API de Cloudflare D1 sobre el SQLite que trae Node,
// para probar el Worker sin cuenta de Cloudflare. Solo cubre lo que usa worker.js.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

class Sentencia {
  constructor(db, sql, params = []) { this.db = db; this.sql = sql; this.params = params; }
  bind(...params) { return new Sentencia(this.db, this.sql, params); }
  async all() { return { results: this.db.prepare(this.sql).all(...this.params) }; }
  async first() { return this.db.prepare(this.sql).get(...this.params) ?? null; }
  runSync() {
    const r = this.db.prepare(this.sql).run(...this.params);
    return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async run() { return this.runSync(); }
}

export function crearD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_eventos.sql', import.meta.url), 'utf8'));
  return {
    prepare: sql => new Sentencia(db, sql),
    // D1 ejecuta el batch en una transacción. Se hace de forma síncrona para que
    // otra petición simultánea no pueda colarse a mitad (como pasa en D1).
    async batch(stmts) {
      db.exec('BEGIN');
      try { const out = stmts.map(s => s.runSync()); db.exec('COMMIT'); return out; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    sqlite: db,
  };
}
