import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../src/cli.js';

let dir: string;
let db: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'gate-note-cli-')); db = join(dir, 'test.db'); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

const env = () => ({ GATE_NOTE_DB: db } as NodeJS.ProcessEnv);

function newNote(extra: string[] = []) {
  return run(['new', '--db', db, '--title', 'v1.0', '--summary', 'Release', '--owner', 'alice', '--rollback-owner', 'bob', '--rollback-step', 'revert', ...extra], env());
}

describe('gate-note CLI', () => {
  it('new creates a note', async () => {
    const r = await newNote();
    expect(r.code).toBe(0);
    const note = JSON.parse(r.stdout);
    expect(note.title).toBe('v1.0');
    expect(note.decision).toBeNull();
  });

  it('new requires flags', async () => {
    const r = await run(['new', '--db', db, '--title', 'x'], env());
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('--summary');
  });

  it('new lists only the missing flags', async () => {
    const r = await run(['new', '--db', db, '--title', 'x', '--summary', 'y', '--owner', 'a', '--rollback-owner', 'b'], env());
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('--rollback-step');
    expect(r.stderr).not.toContain('--title');
    expect(r.stderr).not.toContain('--summary');
    expect(r.stderr).not.toContain('--owner');
    expect(r.stderr).not.toContain('--rollback-owner');
    expect(r.stderr).toContain('Missing required flag:');
  });

  it('new lists multiple missing flags', async () => {
    const r = await run(['new', '--db', db, '--title', 'x'], env());
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('Missing required flags:');
    expect(r.stderr).toContain('--summary');
    expect(r.stderr).toContain('--owner');
    expect(r.stderr).toContain('--rollback-owner');
    expect(r.stderr).toContain('--rollback-step');
    expect(r.stderr).not.toContain('--title');
  });

  it('add-test appends evidence', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['add-test', '--db', db, '--id', created.id, '--label', 'unit', '--output', 'ok', '--ci-url', 'https://ci'], env());
    expect(r.code).toBe(0);
    const note = JSON.parse(r.stdout);
    expect(note.tests).toHaveLength(1);
    expect(note.tests[0].label).toBe('unit');
    expect(note.tests[0].ciUrl).toBe('https://ci');
  });

  it('add-test errors on missing note', async () => {
    const r = await run(['add-test', '--db', db, '--id', 'nope', '--label', 'x', '--output', 'y'], env());
    expect(r.code).toBe(1);
  });

  it('add-risk appends risk', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['add-risk', '--db', db, '--id', created.id, '--title', 'flaky', '--severity', 'high', '--mitigation', 'retry'], env());
    expect(r.code).toBe(0);
    const note = JSON.parse(r.stdout);
    expect(note.risks).toHaveLength(1);
    expect(note.risks[0].severity).toBe('high');
  });

  it('add-risk rejects invalid severity', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['add-risk', '--db', db, '--id', created.id, '--title', 'x', '--severity', 'bogus', '--mitigation', 'y'], env());
    expect(r.code).toBe(1);
  });

  it('decide records go decision', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['decide', '--db', db, '--id', created.id, '--decision', 'go', '--rationale', 'all green', '--owner', 'alice'], env());
    expect(r.code).toBe(0);
    const note = JSON.parse(r.stdout);
    expect(note.decision.decision).toBe('go');
  });

  it('decide rejects empty rationale for go', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['decide', '--db', db, '--id', created.id, '--decision', 'go', '--rationale', '  ', '--owner', 'alice'], env());
    expect(r.code).toBe(2);
  });

  it('decide rejects invalid decision', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['decide', '--db', db, '--id', created.id, '--decision', 'maybe', '--rationale', 'x', '--owner', 'alice'], env());
    expect(r.code).toBe(2);
  });
});

describe('gate-note add-screenshot', () => {
  it('copies screenshot and records path', async () => {
    const { writeFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const created = JSON.parse((await newNote()).stdout);
    const src = join(dir, 'shot.png');
    writeFileSync(src, 'png');
    const r = await run(['add-screenshot', '--db', db, '--id', created.id, '--file', src, '--caption', 'cap'], env());
    expect(r.code).toBe(0);
    const note = JSON.parse(r.stdout);
    expect(note.screenshots).toHaveLength(1);
    expect(note.screenshots[0].caption).toBe('cap');
  });

  it('errors on missing file', async () => {
    const created = JSON.parse((await newNote()).stdout);
    const r = await run(['add-screenshot', '--db', db, '--id', created.id, '--file', '/nonexistent/x.png'], env());
    expect(r.code).toBe(1);
  });
});

describe('export command', () => {
  it('exports markdown to stdout', async () => {
    const { stdout } = await newNote();
    const id = JSON.parse(stdout).id;
    const r = await run(['export', '--db', db, '--id', id], env());
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('# v1.0');
  });

  it('exports html to file', async () => {
    const { stdout } = await newNote();
    const id = JSON.parse(stdout).id;
    const out = join(dir, 'out.html');
    const r = await run(['export', '--db', db, '--id', id, '--format', 'html', '--out', out], env());
    expect(r.code).toBe(0);
    expect(readFileSync(out, 'utf8')).toContain('<h1>v1.0</h1>');
  });
});

describe('gate-note history', () => {
  it('lists decision history for a note', async () => {
    const created = JSON.parse((await newNote()).stdout);
    await run(['decide', '--db', db, '--id', created.id, '--decision', 'pending'], env());
    await run(['decide', '--db', db, '--id', created.id, '--decision', 'go', '--rationale', 'ok', '--owner', 'alice'], env());
    const r = await run(['history', '--db', db, '--id', created.id], env());
    expect(r.code).toBe(0);
    const hist = JSON.parse(r.stdout);
    expect(hist).toHaveLength(2);
    expect(hist[0].decision).toBe('pending');
    expect(hist[1].decision).toBe('go');
  });

  it('returns 1 for unknown note', async () => {
    const r = await run(['history', '--db', db, '--id', 'nope'], env());
    expect(r.code).toBe(1);
  });

  it('requires --id', async () => {
    const r = await run(['history', '--db', db], env());
    expect(r.code).toBe(2);
  });
});

describe('gate-note list', () => {
  it('lists all notes', async () => {
    await newNote();
    await newNote(['--title', 'v2.0']);
    const r = await run(['list', '--db', db], env());
    expect(r.code).toBe(0);
    const notes = JSON.parse(r.stdout);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toHaveProperty('id');
    expect(notes[0]).toHaveProperty('title');
    expect(notes[0]).toHaveProperty('decision');
  });

  it('lists empty array when no notes', async () => {
    const r = await run(['list', '--db', db], env());
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual([]);
  });
});
