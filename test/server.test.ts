import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.js';
import { NoteStore } from '../src/storage.js';
import type { ReleaseNote } from '../src/schema.js';

let dir: string;
let dbPath: string;
let app: ReturnType<typeof createApp>;
let base: string;

function sampleNote(id: string): ReleaseNote {
  const t = new Date().toISOString();
  return { id, title: 'Release', summary: 's', tests: [], screenshots: [], risks: [], rollback: { steps: ['a'], owner: 'o' }, owner: 'owner', decision: null, createdAt: t, updatedAt: t };
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gate-note-web-'));
  dbPath = join(dir, 'test.db');
  const store = new NoteStore(dbPath);
  store.create(sampleNote('n1'));
  store.close();
  app = createApp({ dbPath });
  const port = await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('web server', () => {
  it('serves index.html', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('GateNote');
  });

  it('lists notes via API', async () => {
    const res = await fetch(`${base}/api/notes`);
    expect(res.status).toBe(200);
    const notes = await res.json();
    expect(notes).toHaveLength(1);
    expect(notes[0].id).toBe('n1');
  });

  it('gets a note and 404s on missing', async () => {
    expect((await fetch(`${base}/api/notes/n1`)).status).toBe(200);
    expect((await fetch(`${base}/api/notes/nope`)).status).toBe(404);
  });

  it('creates a note via POST', async () => {
    const res = await fetch(`${base}/api/notes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'T', summary: 'S', owner: 'O', rollbackOwner: 'R', rollbackSteps: ['x'] }) });
    expect(res.status).toBe(201);
    const note = await res.json();
    expect(note.title).toBe('T');
  });

  it('patches a note', async () => {
    const res = await fetch(`${base}/api/notes/n1`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: 'updated' }) });
    expect(res.status).toBe(200);
    expect((await res.json()).summary).toBe('updated');
  });

  it('records decision and rejects empty rationale', async () => {
    const bad = await fetch(`${base}/api/notes/n1/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'go', rationale: '', owner: 'o' }) });
    expect(bad.status).toBe(400);
    const ok = await fetch(`${base}/api/notes/n1/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'go', rationale: 'r', owner: 'o' }) });
    expect(ok.status).toBe(200);
    const hist = await (await fetch(`${base}/api/notes/n1/history`)).json();
    expect(hist).toHaveLength(1);
  });

  it('serves screenshots', async () => {
    const shotPath = join(dir, 'shot.png');
    writeFileSync(shotPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const store = new NoteStore(dbPath);
    const note = store.get('n1')!;
    const rel = 'notes/n1/screenshots/shot.png';
    const { mkdirSync, copyFileSync } = await import('node:fs');
    mkdirSync(join(dir, 'notes/n1/screenshots'), { recursive: true });
    copyFileSync(shotPath, join(dir, rel));
    store.update('n1', { screenshots: [{ id: 's1', path: rel, addedAt: new Date().toISOString() }] });
    store.close();
    const res = await fetch(`${base}/api/notes/n1/screenshots/s1`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
  });
});
