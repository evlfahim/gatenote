# GateNote

A local-first go/no-go note for releases. GateNote captures tests, screenshots, risks, a rollback plan and an owner — and ends in an explicit decision (Go / No-Go / Pending), unlike changelogs that describe what changed but never decide whether to ship.

No accounts, no network. Data lives in a local SQLite database (`gate-note.db` by default).

## Install

```sh
npm install
npm run build
```

This builds the TypeScript core into `dist/` and exposes the `gate-note` CLI (via the `bin` entry). To use the CLI globally:

```sh
npm link
```

## Run

### CLI

```sh
# Create a release note
gate-note new --title "v1.2.0" --summary "..." --owner "alice" \
  --rollback-owner "bob" --rollback-step "redeploy previous tag"

# Add evidence
gate-note add-test --id <id> --label "unit" --output "42 passed" --ci-url https://ci.example/run/1
gate-note add-risk --id <id> --title "DB migration risk" --severity high --mitigation "run migration on staging first"
gate-note add-screenshot --id <id> --file ./shot.png --caption "dashboard"

# Record a decision (rationale + owner required for go/no-go)
gate-note decide --id <id> --decision go --rationale "all green" --owner alice

# List all notes
gate-note list

# History, export, web UI
gate-note history --id <id>
gate-note export --id <id> --format markdown
gate-note export --id <id> --format html --out note.html
gate-note serve
```

Exports embed screenshots as data URIs (resolved from the db directory), so the exported file is self-contained and works outside the db directory.

The database path defaults to `gate-note.db` in the current directory; override with `--db <path>` or the `GATE_NOTE_DB` environment variable.

### Web UI

```sh
gate-note serve
```

Then open http://127.0.0.1:8080 (default port; override with `--port <n>`) — browse, edit notes, record decisions, view history and screenshots.

### VS Code extension

The extension in `extension/` wraps the same core. Open the folder in VS Code and press F5 (or run `code --extensionDevelopmentPath ./extension`), then run the commands **GateNote: New Release Note** and **GateNote: Show Decision History**.

## Plugin wrapping (gate-note-core)

The core is a framework-agnostic TypeScript package. Import it and call its API:

```ts
import { NoteStore, renderMarkdown, renderHtml, createApp, buildDecisionRecord } from 'gate-note-core';

const store = new NoteStore('gate-note.db');
const note = store.create({
  id: 'v1.2.0',
  title: 'v1.2.0',
  summary: '...',
  tests: [],
  screenshots: [],
  risks: [],
  rollback: { steps: ['redeploy previous tag'], owner: 'bob' },
  owner: 'alice',
  decision: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
store.update(note.id, { decision: buildDecisionRecord('go', 'all green', 'alice') });
console.log(renderMarkdown(store.get(note.id)!));
```

The VS Code extension and the web UI are thin adapters over this same core — the plugin can be added to any tool by importing `gate-note-core` and calling its API.

## Development

```sh
npm test        # vitest
npm run build   # tsc
npm run typecheck
```

## Project layout

- `src/` — core: schema, storage (SQLite), evidence, export, decision gate, server, CLI
- `web/` — static web UI served by `src/server.ts`
- `extension/` — VS Code extension (thin wrapper over core)
- `test/` — vitest suites
