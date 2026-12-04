// GateNote VS Code extension — thin adapter over gate-note-core.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const here = fileURLToPath(new URL('.', import.meta.url));
const corePath = join(here, '..', '..', 'dist', 'index.js');

// 'vscode' is only available inside the extension host; fall back to a stub for tests.
async function vscode() {
  try {
    return await import('vscode');
  } catch {
    return {
      commands: { registerCommand: () => ({ dispose() {} }) },
      window: {
        showInputBox: async () => undefined,
        showInformationMessage: async () => undefined,
        showWarningMessage: async () => undefined
      }
    };
  }
}

async function loadCore() {
  return import(pathToFileURL(corePath).href);
}

function dbPath(context) {
  const configured = context?.globalState?.get('gate-note.dbPath');
  if (configured) return configured;
  return join(context?.globalStorageUri?.fsPath ?? process.cwd(), 'gate-note.db');
}

export async function activate(context) {
  const vs = await vscode();
  const core = await loadCore();

  context.subscriptions.push(
    vs.commands.registerCommand('gate-note.createNote', async () => {
      const title = await vs.window.showInputBox({ prompt: 'Release note title', ignoreFocusOut: true });
      if (!title) return;
      const owner = await vs.window.showInputBox({ prompt: 'Owner', ignoreFocusOut: true });
      if (!owner) return;
      const summary = await vs.window.showInputBox({ prompt: 'Summary', ignoreFocusOut: true });
      if (!summary) return;
      const rollbackStep = await vs.window.showInputBox({ prompt: 'Rollback step', ignoreFocusOut: true });
      if (!rollbackStep) return;
      const now = new Date().toISOString();
      const note = {
        id: randomUUID(),
        title,
        summary,
        tests: [],
        screenshots: [],
        risks: [],
        rollback: { steps: [rollbackStep], owner },
        owner,
        decision: null,
        createdAt: now,
        updatedAt: now
      };
      const store = new core.NoteStore(dbPath(context));
      try { store.create(note); } finally { store.close(); }
      await vs.window.showInformationMessage(`GateNote: created "${title}" (${note.id})`);
    })
  );

  context.subscriptions.push(
    vs.commands.registerCommand('gate-note.showHistory', async () => {
      const id = await vs.window.showInputBox({ prompt: 'Note id', ignoreFocusOut: true });
      if (!id) return;
      const store = new core.NoteStore(dbPath(context));
      try {
        const note = store.get(id);
        if (!note) {
          await vs.window.showWarningMessage(`GateNote: note not found: ${id}`);
          return;
        }
        const history = note.history ?? [];
        const lines = history.length
          ? history.map(h => `${h.decidedAt}  ${h.decision.toUpperCase()}  ${h.owner} — ${h.rationale}`)
          : ['(no decisions yet)'];
        await vs.window.showInformationMessage(`GateNote: ${note.title}\n${lines.join('\n')}`);
      } finally { store.close(); }
    })
  );
}

export function deactivate() {}
