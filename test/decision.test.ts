import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NoteStore } from '../src/storage.js';
import { assertDecisionGate, buildDecisionRecord } from '../src/decision.js';
import { validateReleaseNote } from '../src/schema.js';

let dir: string;
let store: NoteStore;

function note(overrides: Record<string, unknown> = {}) {
  return { id: 'n1', title: 'T', summary: 's', tests: [], screenshots: [], risks: [], rollback: { steps: ['a'], owner: 'o' }, owner: 'owner', decision: null, createdAt: 't', updatedAt: 't', ...overrides };
}

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'gn-dec-')); store = new NoteStore(join(dir, 't.db')); });
afterEach(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

describe('decision gate', () => {
  it('rejects empty rationale for go', () => {
    expect(() => assertDecisionGate('go', '  ', 'alice')).toThrow(/Rationale/);
  });
  it('rejects empty owner for no-go', () => {
    expect(() => assertDecisionGate('no-go', 'r', '')).toThrow(/Owner/);
  });
  it('allows pending without rationale/owner', () => {
    expect(() => assertDecisionGate('pending', '', '')).not.toThrow();
    const rec = buildDecisionRecord('pending', '', '');
    expect(rec.decision).toBe('pending');
  });
  it('trims rationale/owner in record', () => {
    const rec = buildDecisionRecord('go', '  ok  ', '  bob ');
    expect(rec.rationale).toBe('ok');
    expect(rec.owner).toBe('bob');
  });
  it('store.update rejects go without rationale', () => {
    store.create(note() as never);
    expect(() => store.update('n1', { decision: { decision: 'go', rationale: '', owner: 'a', decidedAt: 't' } })).toThrow(/Rationale/);
  });
  it('schema validation rejects go with empty rationale', () => {
    const r = validateReleaseNote(note({ decision: { decision: 'go', rationale: '', owner: 'a', decidedAt: 't' } }));
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toMatch(/rationale/);
  });
  it('schema validation allows pending with empty rationale', () => {
    const r = validateReleaseNote(note({ decision: { decision: 'pending', rationale: '', owner: '', decidedAt: 't' } }));
    expect(r.valid).toBe(true);
  });
});
