import { describe, it, expect } from 'vitest';
import { validateReleaseNote, type ReleaseNote } from '../src/index.js';

const validNote: ReleaseNote = {
  id: 'rel-1',
  title: 'v1.0.0',
  summary: 'First release',
  tests: [{ id: 't1', label: 'unit', output: 'ok', addedAt: '2026-12-04T00:00:00Z' }],
  screenshots: [{ id: 's1', path: 'shots/a.png', addedAt: '2026-12-04T00:00:00Z' }],
  risks: [{ id: 'r1', title: 'flaky CI', severity: 'medium', mitigation: 'retry' }],
  rollback: { steps: ['redeploy previous'], owner: 'ops' },
  owner: 'alice',
  decision: { decision: 'go', rationale: 'all green', owner: 'alice', decidedAt: '2026-12-04T00:00:00Z' },
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-04T00:00:00Z',
};

describe('validateReleaseNote', () => {
  it('accepts a valid note', () => {
    const r = validateReleaseNote(validNote);
    expect(r.valid).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it('accepts a note with null decision', () => {
    const r = validateReleaseNote({ ...validNote, decision: null });
    expect(r.valid).toBe(true);
  });

  it('rejects missing required fields', () => {
    const r = validateReleaseNote({ id: '', title: '', summary: '', owner: '', tests: [], screenshots: [], risks: [], rollback: { steps: [], owner: '' }, decision: null });
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toMatch(/id/);
    expect(r.errors.join(' ')).toMatch(/title/);
    expect(r.errors.join(' ')).toMatch(/summary/);
    expect(r.errors.join(' ')).toMatch(/owner/);
    expect(r.errors.join(' ')).toMatch(/rollback/);
  });

  it('rejects invalid severity and decision', () => {
    const r = validateReleaseNote({
      ...validNote,
      risks: [{ id: 'r1', title: 'x', severity: 'extreme', mitigation: 'y' }],
      decision: { decision: 'maybe', rationale: 'r', owner: 'o', decidedAt: 't' },
    });
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toMatch(/severity/);
    expect(r.errors.join(' ')).toMatch(/decision/);
  });

  it('rejects empty rollback steps', () => {
    const r = validateReleaseNote({ ...validNote, rollback: { steps: [], owner: 'ops' } });
    expect(r.valid).toBe(false);
  });

  it('rejects non-object input', () => {
    expect(validateReleaseNote(null).valid).toBe(false);
    expect(validateReleaseNote('x').valid).toBe(false);
  });
});
