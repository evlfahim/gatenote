# GateNote

> A local-first go/no-go note for releases that captures tests, screenshots, risks, rollback plan and owner, and ends in an explicit decision.

Task: GateNote: local-first go/no-go note for releases: tests, screenshots, risks, rollback and owner; better than changelogs by ending in a decision #devtools #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- Changelogs that describe what changed but never decide whether to ship
- Release checklists that are static and not tied to evidence
- Spreadsheets/docs that drift out of sync with actual test results

## Features
- Release note template with sections: summary, tests, screenshots, risks, rollback, owner, decision
- Local-first storage (SQLite or JSON files) with no accounts or network required
- Evidence capture: paste test output, attach screenshots, link CI runs
- Risk register with severity and mitigation per release
- Rollback plan with explicit steps and owner
- One-click decision: Go / No-Go / Pending with required rationale
- History of past decisions per release
- Export to Markdown/HTML for sharing
- VS Code extension wrapping the same core logic
- Web UI (local) for browsing and editing notes

## Stack
TypeScript/Node core (CLI + library), SQLite for local storage, plain web UI (no paid services), VS Code extension as thin wrapper

## Becoming a plugin
Core logic lives in a framework-agnostic TypeScript package (gate-note-core) with a CLI and a JSON schema; the VS Code extension and web UI are thin adapters over it, so the plugin can be added by importing the core and calling its API.

## Steps
- [x] 1. Scaffold TypeScript project with package.json, tsconfig, vitest; run `npm test` to verify harness
- [x] 2. Define release note schema (summary, tests, screenshots, risks, rollback, owner, decision) and validate with a test
- [x] 3. Implement local storage layer (SQLite via better-sqlite3 or JSON files) with create/read/update/list tests
- [x] 4. Implement CLI: `gate-note new`, `gate-note add-test`, `gate-note add-risk`, `gate-note decide` with tests
- [x] 5. Add screenshot/evidence capture: copy files into note directory, reference by path, render in export
- [x] 6. Add Markdown/HTML export command and test snapshot output
- [x] 7. Build local web UI (static + tiny server) to list and edit notes; verify with curl
- [x] 8. Add decision gate: require rationale and owner before Go/No-Go is recorded; test rejection of empty rationale
- [x] 9. Add history view: list past decisions per release
- [x] 10. Write VS Code extension manifest and activate command calling gate-note-core; verify with `code --extensionDevelopmentPath`
- [x] 11. Write README with install, run, and plugin-wrapping instructions
- [x] 12. Add a documented `gate-note list` command (and README mention) listing all notes
- [ ] 13. Default `gate-note serve` to a fixed port (e.g. 8080) instead of a random port
- [ ] 14. Make screenshot paths in Markdown/HTML export resolve robustly (absolute path or embedded data URI) so exports work outside the db directory
- [ ] 15. Improve `gate-note new` error message to list only the missing flags
