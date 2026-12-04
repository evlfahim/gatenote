import Database from 'better-sqlite3';
import { assertValidReleaseNote, type DecisionRecord, type ReleaseNote } from './schema.js';
import { assertDecisionGate } from './decision.js';

export class NoteStore {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        owner TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        decision TEXT NOT NULL,
        rationale TEXT NOT NULL,
        owner TEXT NOT NULL,
        decided_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_decisions_note ON decisions(note_id);
    `);
  }

  close(): void { this.db.close(); }

  create(note: ReleaseNote): ReleaseNote {
    assertValidReleaseNote(note);
    const stmt = this.db.prepare(
      'INSERT INTO notes (id, title, owner, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    stmt.run(note.id, note.title, note.owner, JSON.stringify(note), note.createdAt, note.updatedAt);
    if (note.decision) this.insertDecision(note.id, note.decision);
    return note;
  }

  get(id: string): ReleaseNote | null {
    const row = this.db.prepare('SELECT data FROM notes WHERE id = ?').get(id) as { data: string } | undefined;
    if (!row) return null;
    const note = JSON.parse(row.data) as ReleaseNote;
    note.history = this.history(note.id);
    return note;
  }

  update(id: string, patch: Partial<ReleaseNote>): ReleaseNote {
    const existing = this.get(id);
    if (!existing) throw new Error(`Note not found: ${id}`);
    if (patch.decision) assertDecisionGate(patch.decision.decision, patch.decision.rationale, patch.decision.owner);
    const merged: ReleaseNote = { ...existing, ...patch, id: existing.id, createdAt: existing.createdAt, updatedAt: new Date().toISOString() };
    assertValidReleaseNote(merged);
    this.db.prepare('UPDATE notes SET title = ?, owner = ?, data = ?, updated_at = ? WHERE id = ?')
      .run(merged.title, merged.owner, JSON.stringify(merged), merged.updatedAt, id);
    if (patch.decision && JSON.stringify(patch.decision) !== JSON.stringify(existing.decision)) this.insertDecision(id, patch.decision);
    merged.history = this.history(id);
    return merged;
  }

  list(): ReleaseNote[] {
    const rows = this.db.prepare('SELECT data FROM notes ORDER BY updated_at DESC').all() as { data: string }[];
    return rows.map(r => {
      const note = JSON.parse(r.data) as ReleaseNote;
      note.history = this.history(note.id);
      return note;
    });
  }

  history(noteId: string): DecisionRecord[] {
    const rows = this.db.prepare(
      'SELECT decision, rationale, owner, decided_at FROM decisions WHERE note_id = ? ORDER BY id ASC'
    ).all(noteId) as { decision: DecisionRecord['decision']; rationale: string; owner: string; decided_at: string }[];
    return rows.map(r => ({ decision: r.decision, rationale: r.rationale, owner: r.owner, decidedAt: r.decided_at }));
  }

  private insertDecision(noteId: string, d: DecisionRecord): void {
    this.db.prepare('INSERT INTO decisions (note_id, decision, rationale, owner, decided_at) VALUES (?, ?, ?, ?, ?)')
      .run(noteId, d.decision, d.rationale, d.owner, d.decidedAt);
  }
}
