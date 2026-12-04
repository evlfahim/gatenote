#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { NoteStore } from './storage.js';
import { addScreenshot } from './evidence.js';
import { renderExport } from './export.js';
import { createApp } from './server.js';
import { buildDecisionRecord } from './decision.js';
import type { ReleaseNote, Severity, Decision } from './schema.js';

export interface CliResult { code: number; stdout: string; stderr: string; }

function parseArgs(argv: string[]): { positional: string[]; flags: Map<string, string[]> } {
  const positional: string[] = [];
  const flags = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        if (!flags.has(key)) flags.set(key, []);
        flags.get(key)!.push(next);
        i++;
      } else {
        if (!flags.has(key)) flags.set(key, []);
      }
    } else positional.push(a);
  }
  return { positional, flags };
}

function flag(flags: Map<string, string[]>, key: string): string | undefined {
  const v = flags.get(key);
  return v && v.length > 0 ? v[v.length - 1] : undefined;
}

function flagAll(flags: Map<string, string[]>, key: string): string[] {
  return flags.get(key) ?? [];
}

function dbPath(flags: Map<string, string[]>, env: NodeJS.ProcessEnv): string {
  return flag(flags, 'db') ?? env.GATE_NOTE_DB ?? 'gate-note.db';
}

function now(): string { return new Date().toISOString(); }

export async function run(argv: string[], env: NodeJS.ProcessEnv = process.env): Promise<CliResult> {
  const out: string[] = [];
  const err: string[] = [];
  const { positional, flags } = parseArgs(argv);
  const cmd = positional[0];
  const store = new NoteStore(dbPath(flags, env));
  let keepOpen = false;
  try {
    if (cmd === 'new') {
      const title = flag(flags, 'title');
      const summary = flag(flags, 'summary');
      const owner = flag(flags, 'owner');
      const rollbackOwner = flag(flags, 'rollback-owner');
      const steps = flagAll(flags, 'rollback-step');
      const missing: string[] = [];
      if (!title) missing.push('--title');
      if (!summary) missing.push('--summary');
      if (!owner) missing.push('--owner');
      if (!rollbackOwner) missing.push('--rollback-owner');
      if (steps.length === 0) missing.push('--rollback-step');
      if (missing.length) {
        const label = missing.length === 1 ? 'Missing required flag' : 'Missing required flags';
        err.push(`${label}: ${missing.join(', ')}`);
        return { code: 2, stdout: '', stderr: err.join('\n') };
      }
      const t = now();
      const note: ReleaseNote = {
        id: randomUUID(),
        title: title!,
        summary: summary!,
        tests: [],
        screenshots: [],
        risks: [],
        rollback: { steps, owner: rollbackOwner! },
        owner: owner!,
        decision: null,
        createdAt: t,
        updatedAt: t,
      };
      store.create(note);
      out.push(JSON.stringify(note, null, 2));
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }

    if (cmd === 'add-test') {
      const id = flag(flags, 'id');
      const label = flag(flags, 'label');
      const output = flag(flags, 'output');
      if (!id || !label || output === undefined) { err.push('Required flags: --id, --label, --output'); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      const note = store.get(id);
      if (!note) { err.push(`Note not found: ${id}`); return { code: 1, stdout: '', stderr: err.join('\n') }; }
      const ciUrl = flag(flags, 'ci-url');
      const test = { id: randomUUID(), label, output, ...(ciUrl ? { ciUrl } : {}), addedAt: now() };
      const updated = store.update(id, { tests: [...note.tests, test] });
      out.push(JSON.stringify(updated, null, 2));
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }

    if (cmd === 'add-risk') {
      const id = flag(flags, 'id');
      const title = flag(flags, 'title');
      const severity = flag(flags, 'severity') as Severity | undefined;
      const mitigation = flag(flags, 'mitigation');
      if (!id || !title || !severity || !mitigation) { err.push('Required flags: --id, --title, --severity, --mitigation'); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      const note = store.get(id);
      if (!note) { err.push(`Note not found: ${id}`); return { code: 1, stdout: '', stderr: err.join('\n') }; }
      const risk = { id: randomUUID(), title, severity, mitigation };
      const updated = store.update(id, { risks: [...note.risks, risk] });
      out.push(JSON.stringify(updated, null, 2));
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }


    if (cmd === 'add-screenshot') {
      const id = flag(flags, 'id');
      const file = flag(flags, 'file');
      const caption = flag(flags, 'caption');
      if (!id || !file) { err.push('Required flags: --id, --file'); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      try {
        const updated = addScreenshot(store, dbPath(flags, env), id, file, caption);
        out.push(JSON.stringify(updated, null, 2));
        return { code: 0, stdout: out.join('\n'), stderr: '' };
      } catch (e) {
        err.push(e instanceof Error ? e.message : String(e));
        const msg = err[0];
        return { code: msg.startsWith('Note not found') ? 1 : 1, stdout: '', stderr: err.join('\n') };
      }
    }

    if (cmd === 'decide') {
      const id = flag(flags, 'id');
      const decision = flag(flags, 'decision') as Decision | undefined;
      const rationale = flag(flags, 'rationale');
      const owner = flag(flags, 'owner');
      if (!id || !decision) { err.push('Required flags: --id, --decision'); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      if (!['go', 'no-go', 'pending'].includes(decision)) { err.push(`Invalid decision: ${decision}`); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      const note = store.get(id);
      if (!note) { err.push(`Note not found: ${id}`); return { code: 1, stdout: '', stderr: err.join('\n') }; }
      try {
        const updated = store.update(id, { decision: buildDecisionRecord(decision, rationale ?? '', owner ?? '', now()) });
        out.push(JSON.stringify(updated, null, 2));
        return { code: 0, stdout: out.join('\n'), stderr: '' };
      } catch (e) {
        err.push(e instanceof Error ? e.message : String(e));
        return { code: 2, stdout: '', stderr: err.join('\n') };
      }
    }


    if (cmd === 'list') {
      const notes = store.list();
      out.push(JSON.stringify(notes.map(n => ({ id: n.id, title: n.title, owner: n.owner, decision: n.decision?.decision ?? null, updatedAt: n.updatedAt })), null, 2));
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }

    if (cmd === 'history') {
      const id = flag(flags, 'id');
      if (!id) { err.push('Required flags: --id'); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      const note = store.get(id);
      if (!note) { err.push(`Note not found: ${id}`); return { code: 1, stdout: '', stderr: err.join('\n') }; }
      out.push(JSON.stringify(store.history(id), null, 2));
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }

    if (cmd === 'serve') {
      const port = Number(flag(flags, 'port') ?? '8080');
      const host = flag(flags, 'host') ?? '127.0.0.1';
      const app = createApp({ dbPath: dbPath(flags, env), port, host });
      const actualPort = await app.listen(port, host);
      keepOpen = true;
      store.close();
      out.push(`GateNote UI: http://${host}:${actualPort}`);
      // server keeps the event loop alive; do not close store here
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }

    if (cmd === 'export') {
      const id = flag(flags, 'id');
      const format = (flag(flags, 'format') ?? 'markdown') as 'markdown' | 'html';
      const outFile = flag(flags, 'out');
      if (!id) { err.push('Required flags: --id'); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      if (format !== 'markdown' && format !== 'html') { err.push(`Invalid format: ${format}`); return { code: 2, stdout: '', stderr: err.join('\n') }; }
      const note = store.get(id);
      if (!note) { err.push(`Note not found: ${id}`); return { code: 1, stdout: '', stderr: err.join('\n') }; }
      const rendered = renderExport(note, format, { dbPath: dbPath(flags, env) });
      if (outFile) {
        const { writeFileSync } = await import('node:fs');
        writeFileSync(outFile, rendered);
        out.push(`Exported ${format} to ${outFile}`);
      } else {
        out.push(rendered);
      }
      return { code: 0, stdout: out.join('\n'), stderr: '' };
    }

    err.push('Usage: gate-note <list|new|add-test|add-risk|add-screenshot|decide|history|export|serve> [flags]');
    return { code: 2, stdout: '', stderr: err.join('\n') };
  } catch (e) {
    err.push(e instanceof Error ? e.message : String(e));
    return { code: 1, stdout: '', stderr: err.join('\n') };
  } finally {
    if (!keepOpen) store.close();
  }
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const isServe = argv[0] === 'serve';
  run(argv).then(r => {
    if (r.stdout) process.stdout.write(r.stdout + '\n');
    if (r.stderr) process.stderr.write(r.stderr + '\n');
    if (!isServe) process.exit(r.code);
  });
}
