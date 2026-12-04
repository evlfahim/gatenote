import { describe, it, expect } from 'vitest';
import { renderMarkdown, renderHtml, renderExport } from '../src/export.js';
import type { ReleaseNote } from '../src/schema.js';

const note: ReleaseNote = {
  id: 'n1',
  title: 'v1.2.0 Release',
  summary: 'Ship the new <feature> & more',
  tests: [{ id: 't1', label: 'unit', output: '3 passed', ciUrl: 'https://ci.example/1', addedAt: '2026-12-04T00:00:00Z' }],
  screenshots: [{ id: 's1', path: 'notes/n1/screenshots/a.png', caption: 'Home page', addedAt: '2026-12-04T00:00:00Z' }],
  risks: [{ id: 'r1', title: 'Flaky test', severity: 'high', mitigation: 'Re-run CI' }],
  rollback: { steps: ['Revert deploy', 'Notify team'], owner: 'ops' },
  owner: 'alice',
  decision: { decision: 'go', rationale: 'All green', owner: 'alice', decidedAt: '2026-12-04T01:00:00Z' },
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-04T01:00:00Z',
};

describe('renderMarkdown', () => {
  it('renders all sections', () => {
    const md = renderMarkdown(note);
    expect(md).toContain('# v1.2.0 Release');
    expect(md).toContain('**Decision:** GO');
    expect(md).toContain('## Summary');
    expect(md).toContain('Ship the new <feature> & more');
    expect(md).toContain('### unit');
    expect(md).toContain('3 passed');
    expect(md).toContain('CI: https://ci.example/1');
    expect(md).toContain('![Home page](notes/n1/screenshots/a.png)');
    expect(md).toContain('**[HIGH]** Flaky test — Re-run CI');
    expect(md).toContain('1. Revert deploy');
    expect(md).toContain('**GO** by alice');
  });

  it('handles empty sections', () => {
    const empty: ReleaseNote = { ...note, tests: [], screenshots: [], risks: [], decision: null };
    const md = renderMarkdown(empty);
    expect(md).toContain('_No tests recorded._');
    expect(md).toContain('_No screenshots attached._');
    expect(md).toContain('_No risks recorded._');
    expect(md).toContain('_No decision recorded._');
  });
});

describe('renderHtml', () => {
  it('escapes HTML and renders sections', () => {
    const html = renderHtml(note);
    expect(html).toContain('<h1>v1.2.0 Release</h1>');
    expect(html).toContain('Ship the new &lt;feature&gt; &amp; more');
    expect(html).toContain('<pre>3 passed</pre>');
    expect(html).toContain('<img src="notes/n1/screenshots/a.png"');
    expect(html).toContain('severity-high');
    expect(html).toContain('<li>Revert deploy</li>');
    expect(html).toContain('decision-go');
    expect(html).not.toContain('<feature>');
  });
});

describe('renderExport', () => {
  it('dispatches by format', () => {
    expect(renderExport(note, 'markdown')).toContain('# v1.2.0 Release');
    expect(renderExport(note, 'html')).toContain('<h1>');
  });
});

describe('history in export', () => {
  it('renders history section in markdown and html', () => {
    const withHistory = { ...note, history: [
      { decision: 'pending' as const, rationale: 'waiting', owner: 'alice', decidedAt: '2026-12-04T00:30:00Z' },
      { decision: 'go' as const, rationale: 'All green', owner: 'alice', decidedAt: '2026-12-04T01:00:00Z' },
    ] };
    const md = renderMarkdown(withHistory);
    expect(md).toContain('## History');
    expect(md).toContain('**PENDING** by alice');
    expect(md).toContain('**GO** by alice');
    const html = renderHtml(withHistory);
    expect(html).toContain('<h2>History</h2>');
    expect(html).toContain('PENDING');
  });
});

describe('screenshot embedding', () => {
  it('embeds screenshots as data URIs when dbPath is provided', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'gn-export-'));
    const dbPath = join(dir, 'gate-note.db');
    const shotDir = join(dir, 'notes', 'n1', 'screenshots');
    mkdirSync(shotDir, { recursive: true });
    // 1x1 transparent PNG
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    writeFileSync(join(shotDir, 'a.png'), png);
    const md = renderMarkdown(note, { dbPath });
    expect(md).toContain('data:image/png;base64,');
    const html = renderHtml(note, { dbPath });
    expect(html).toContain('src="data:image/png;base64,');
  });

  it('falls back to absolute path when embed=false', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'gn-export-'));
    const dbPath = join(dir, 'gate-note.db');
    const shotDir = join(dir, 'notes', 'n1', 'screenshots');
    mkdirSync(shotDir, { recursive: true });
    writeFileSync(join(shotDir, 'a.png'), Buffer.from('x'));
    const md = renderMarkdown(note, { dbPath, embed: false });
    expect(md).toContain(join(dir, 'notes', 'n1', 'screenshots', 'a.png'));
    expect(md).not.toContain('data:image');
  });
});
