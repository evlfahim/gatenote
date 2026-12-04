import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NoteStore } from '../src/storage.js';
import { addScreenshot, screenshotsDir } from '../src/evidence.js';
import type { ReleaseNote } from '../src/schema.js';
import { randomUUID } from 'node:crypto';

let dir: string; let db: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'gate-note-ev-')); db = join(dir, 'test.db'); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

function makeNote(store: NoteStore): ReleaseNote {
  const t = new Date().toISOString();
  const note: ReleaseNote = { id: randomUUID(), title: 'v1', summary: 's', tests: [], screenshots: [], risks: [], rollback: { steps: ['x'], owner: 'o' }, owner: 'alice', decision: null, createdAt: t, updatedAt: t };
  store.create(note);
  return note;
}

describe('screenshot evidence', () => {
  it('copies file into note directory and references by path', () => {
    const store = new NoteStore(db);
    const note = makeNote(store);
    const src = join(dir, 'shot.png');
    writeFileSync(src, 'fake-png-bytes');
    const updated = addScreenshot(store, db, note.id, src, 'hero shot');
    expect(updated.screenshots).toHaveLength(1);
    const shot = updated.screenshots[0];
    expect(shot.caption).toBe('hero shot');
    const abs = join(dir, shot.path);
    expect(existsSync(abs)).toBe(true);
    expect(abs.startsWith(screenshotsDir(db, note.id))).toBe(true);
    store.close();
  });

  it('throws on missing file', () => {
    const store = new NoteStore(db);
    const note = makeNote(store);
    expect(() => addScreenshot(store, db, note.id, join(dir, 'nope.png'))).toThrow(/File not found/);
    store.close();
  });

  it('throws on missing note', () => {
    const store = new NoteStore(db);
    const src = join(dir, 'a.png'); writeFileSync(src, 'x');
    expect(() => addScreenshot(store, db, 'nope', src)).toThrow(/Note not found/);
    store.close();
  });
});
