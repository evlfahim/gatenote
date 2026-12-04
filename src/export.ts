import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import type { ReleaseNote, Screenshot } from './schema.js';

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function decisionLabel(d: ReleaseNote['decision']): string {
  if (!d) return 'Pending';
  return d.decision.toUpperCase();
}

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

export interface ExportOptions {
  /** db path used to resolve screenshot paths; when provided, images are embedded as data URIs */
  dbPath?: string;
  /** embed screenshots as data URIs (default true when dbPath is provided) */
  embed?: boolean;
}

function screenshotSrc(screenshot: Screenshot, opts?: ExportOptions): string {
  if (!opts?.dbPath) return screenshot.path;
  const abs = join(dirname(opts.dbPath), screenshot.path);
  if (!existsSync(abs) || !statSync(abs).isFile()) return screenshot.path;
  const ext = extname(abs).toLowerCase();
  const mime = MIME[ext];
  if (!mime) return abs; // non-image: absolute path fallback
  if (opts.embed === false) return abs;
  const data = readFileSync(abs);
  return `data:${mime};base64,${data.toString('base64')}`;
}

export function renderMarkdown(note: ReleaseNote, opts?: ExportOptions): string {
  const lines: string[] = [];
  lines.push(`# ${note.title}`);
  lines.push('');
  lines.push(`**Decision:** ${decisionLabel(note.decision)}`);
  lines.push(`**Owner:** ${note.owner}`);
  lines.push(`**Created:** ${note.createdAt}`);
  lines.push(`**Updated:** ${note.updatedAt}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(note.summary);
  lines.push('');
  lines.push('## Tests');
  lines.push('');
  if (note.tests.length === 0) lines.push('_No tests recorded._');
  for (const t of note.tests) {
    lines.push(`### ${t.label}`);
    lines.push('');
    lines.push('```');
    lines.push(t.output);
    lines.push('```');
    if (t.ciUrl) lines.push(`CI: ${t.ciUrl}`);
    lines.push('');
  }
  lines.push('## Screenshots');
  lines.push('');
  if (note.screenshots.length === 0) lines.push('_No screenshots attached._');
  for (const s of note.screenshots) {
    lines.push(`![${s.caption ?? s.id}](${screenshotSrc(s, opts)})`);
    if (s.caption) lines.push(`_${s.caption}_`);
    lines.push('');
  }
  lines.push('## Risks');
  lines.push('');
  if (note.risks.length === 0) lines.push('_No risks recorded._');
  for (const r of note.risks) {
    lines.push(`- **[${r.severity.toUpperCase()}]** ${r.title} — ${r.mitigation}`);
  }
  lines.push('');
  lines.push('## Rollback');
  lines.push('');
  lines.push(`Owner: ${note.rollback.owner}`);
  lines.push('');
  note.rollback.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  lines.push('');
  lines.push('## History');
  lines.push('');
  if (!note.history || note.history.length === 0) lines.push('_No decisions recorded._');
  else for (const h of note.history) lines.push(`- **${h.decision.toUpperCase()}** by ${h.owner} at ${h.decidedAt} — ${h.rationale}`);
  lines.push('');
  lines.push('## Decision');
  lines.push('');
  if (!note.decision) {
    lines.push('_No decision recorded._');
  } else {
    lines.push(`**${note.decision.decision.toUpperCase()}** by ${note.decision.owner} at ${note.decision.decidedAt}`);
    lines.push('');
    lines.push(note.decision.rationale);
  }
  lines.push('');
  return lines.join('\n');
}

export function renderHtml(note: ReleaseNote, opts?: ExportOptions): string {
  const esc = escHtml;
  const tests = note.tests.map(t => `
    <div class="test">
      <h3>${esc(t.label)}</h3>
      <pre>${esc(t.output)}</pre>
      ${t.ciUrl ? `<p><a href="${esc(t.ciUrl)}">CI run</a></p>` : ''}
    </div>`).join('');
  const shots = note.screenshots.map(s => `
    <figure>
      <img src="${esc(screenshotSrc(s, opts))}" alt="${esc(s.caption ?? s.id)}" />
      ${s.caption ? `<figcaption>${esc(s.caption)}</figcaption>` : ''}
    </figure>`).join('');
  const risks = note.risks.map(r => `
    <li class="risk severity-${esc(r.severity)}"><strong>[${esc(r.severity.toUpperCase())}]</strong> ${esc(r.title)} — ${esc(r.mitigation)}</li>`).join('');
  const steps = note.rollback.steps.map(s => `<li>${esc(s)}</li>`).join('');
  const decision = note.decision
    ? `<p class="decision decision-${esc(note.decision.decision)}"><strong>${esc(note.decision.decision.toUpperCase())}</strong> by ${esc(note.decision.owner)} at ${esc(note.decision.decidedAt)}</p><p>${esc(note.decision.rationale)}</p>`
    : '<p><em>No decision recorded.</em></p>';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(note.title)}</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 900px; margin: 2rem auto; padding: 0 1rem; color: #1a1a1a; }
  h1 { border-bottom: 2px solid #333; padding-bottom: .5rem; }
  pre { background: #f4f4f4; padding: .75rem; overflow-x: auto; border-radius: 6px; }
  figure { margin: 1rem 0; } img { max-width: 100%; border: 1px solid #ddd; border-radius: 6px; }
  .risk { margin: .5rem 0; }
  .severity-critical { border-left: 4px solid #c0392b; padding-left: .5rem; }
  .severity-high { border-left: 4px solid #e67e22; padding-left: .5rem; }
  .severity-medium { border-left: 4px solid #f1c40f; padding-left: .5rem; }
  .severity-low { border-left: 4px solid #27ae60; padding-left: .5rem; }
  .decision-go { color: #1e7e34; } .decision-no-go { color: #c0392b; } .decision-pending { color: #b58900; }
</style>
</head>
<body>
<h1>${esc(note.title)}</h1>
<p><strong>Decision:</strong> ${esc(decisionLabel(note.decision))} &nbsp; <strong>Owner:</strong> ${esc(note.owner)}</p>
<p><small>Created ${esc(note.createdAt)} · Updated ${esc(note.updatedAt)}</small></p>
<h2>Summary</h2>
<p>${esc(note.summary)}</p>
<h2>Tests</h2>
${tests || '<p><em>No tests recorded.</em></p>'}
<h2>Screenshots</h2>
${shots || '<p><em>No screenshots attached.</em></p>'}
<h2>Risks</h2>
${risks ? `<ul>${risks}</ul>` : '<p><em>No risks recorded.</em></p>'}
<h2>Rollback</h2>
<p>Owner: ${esc(note.rollback.owner)}</p>
<ol>${steps}</ol>
<h2>History</h2>
${note.history && note.history.length ? `<ul>${note.history.map(h => `<li><strong>${esc(h.decision.toUpperCase())}</strong> by ${esc(h.owner)} at ${esc(h.decidedAt)} — ${esc(h.rationale)}</li>`).join('')}</ul>` : '<p><em>No decisions recorded.</em></p>'}
<h2>Decision</h2>
${decision}
</body>
</html>
`;
}

export function renderExport(note: ReleaseNote, format: 'markdown' | 'html', opts?: ExportOptions): string {
  return format === 'html' ? renderHtml(note, opts) : renderMarkdown(note, opts);
}
