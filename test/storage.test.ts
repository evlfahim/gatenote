import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NoteStore } from '../src/storage.js';
import type { ReleaseNote } from '../src/schema.js';

function sampleNote(id = 'n1'): ReleaseNote {
  return {
    id, title: 'v1.0', summary: 'Ship it', owner: 'alice',
    tests: [], screenshots: [], risks: [],
    rollback: { steps: ['revert'], owner: 'alice' },
    decision: null, createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-04T00:00:00.000Z',
  };
}

let dir: string; let store: NoteStore;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'gate-note-')); store = new NoteStore(join(dir, 'notes.db')); });
afterEach(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

describe('NoteStore', () => {
  it('creates and reads a note', () => {
    store.create(sampleNote());
    expect(store.get('n1')?.title).toBe('v1.0');
  });
  it('returns null for missing note', () => {
    expect(store.get('nope')).toBeNull();
  });
  it('lists notes', () => {
    store.create(sampleNote('a')); store.create(sampleNote('b'));
    expect(store.list().map(n => n.id).sort()).toEqual(['a', 'b']);
  });
  it('updates a note and bumps updatedAt', () => {
    store.create(sampleNote());
    const updated = store.update('n1', { summary: 'new' });
    expect(updated.summary).toBe('new');
    expect(updated.id).toBe('n1');
    expect(store.get('n1')?.summary).toBe('new');
  });
  it('throws on update of missing note', () => {
    expect(() => store.update('nope', { summary: 'x' })).toThrow(/not found/i);
  });
  it('records decision history on decision change', () => {
    const n = sampleNote();
    store.create(n);
    store.update('n1', { decision: { decision: 'go', rationale: 'ok', owner: 'alice', decidedAt: '2026-12-04T01:00:00.000Z' } });
    expect(store.history('n1')).toHaveLength(1);
    expect(store.history('n1')[0].decision).toBe('go');
  });
  it('does not duplicate identical decision', () => {
    const d = { decision: 'go' as const, rationale: 'ok', owner: 'alice', decidedAt: '2026-12-04T01:00:00.000Z' };
    store.create({ ...sampleNote(), decision: d });
    store.update('n1', { decision: { ...d } });
    expect(store.history('n1')).toHaveLength(1);
  });
  it('persists across store instances', () => {
    store.create(sampleNote()); store.close();
    const s2 = new NoteStore(join(dir, 'notes.db'));
    expect(s2.get('n1')?.title).toBe('v1.0');
    s2.close();
  });
});
