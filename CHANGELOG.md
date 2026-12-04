# Changelog

## 0.1.0

Initial release.

- Release note schema: summary, tests, screenshots, risks, rollback, owner, decision
- Local-first SQLite storage (no accounts, no network)
- CLI: `new`, `add-test`, `add-risk`, `add-screenshot`, `decide`, `list`, `history`, `export`, `serve`
- Evidence capture: pasted test output, attached screenshots, CI run links
- Risk register with severity and mitigation
- Rollback plan with explicit steps and owner
- Decision gate: Go / No-Go / Pending with required rationale and owner for Go/No-Go
- Decision history per release
- Markdown/HTML export with embedded screenshots (data URIs)
- Local web UI (static + tiny server) for browsing and editing notes
- VS Code extension wrapping the same core
