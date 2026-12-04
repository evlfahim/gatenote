import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { activate } from '../src/extension.js';
import { NoteStore } from '../../dist/index.js';

const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

describe('extension activate', () => {
  it('activates and registers commands without throwing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-note-ext-'));
    dirs.push(dir);
    const context = { subscriptions: [], globalStorageUri: { fsPath: dir }, globalState: { get: () => undefined } };
    await expect(activate(context)).resolves.not.toThrow();
    expect(context.subscriptions.length).toBe(2);
  });

  it('core path used by the extension works against the same db', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-note-ext-'));
    dirs.push(dir);
    const store = new NoteStore(join(dir, 'gate-note.db'));
    const now = new Date().toISOString();
    store.create({ id: 'n1', title: 't', summary: 's', tests: [], screenshots: [], risks: [], rollback: { steps: ['revert'], owner: 'alice' }, owner: 'alice', decision: null, createdAt: now, updatedAt: now });
    store.update('n1', { decision: { decision: 'go', rationale: 'ok', owner: 'alice', decidedAt: now } });
    expect(store.get('n1')!.history).toHaveLength(1);
    store.close();
  });
});
