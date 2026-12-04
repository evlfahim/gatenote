const listEl = document.getElementById('list');
const detailEl = document.getElementById('detail');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const noteForm = document.getElementById('noteForm');
const newBtn = document.getElementById('newBtn');
const cancelBtn = document.getElementById('cancelBtn');

let editingId = null;

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function badge(note) {
  const d = note.decision?.decision;
  const cls = d ? `badge-${d}` : 'badge-none';
  const label = d ? d.toUpperCase() : 'NO DECISION';
  return `<span class="badge ${cls}">${label}</span>`;
}

async function loadList() {
  const notes = await api('/api/notes');
  listEl.innerHTML = notes.length === 0 ? '<p>No notes yet. Create one.</p>' : notes.map(n => `
    <div class="note-card" data-id="${n.id}">
      <h2>${esc(n.title)} ${badge(n)}</h2>
      <div class="meta">Owner: ${esc(n.owner)} · Updated ${esc(n.updatedAt)}</div>
      <p>${esc(n.summary)}</p>
    </div>`).join('');
  listEl.querySelectorAll('.note-card').forEach(c => c.addEventListener('click', () => showDetail(c.dataset.id)));
}

function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function showDetail(id) {
  const note = await api(`/api/notes/${id}`);
  const history = await api(`/api/notes/${id}/history`).catch(() => []);
  listEl.classList.add('hidden');
  detailEl.classList.remove('hidden');
  detailEl.innerHTML = `
    <button class="secondary" id="backBtn">← Back</button>
    <h2>${esc(note.title)} ${badge(note)}</h2>
    <div class="section edit-form">
      <h3>Edit</h3>
      <label>Title <input id="f-title" value="${esc(note.title)}" /></label>
      <label>Summary <textarea id="f-summary">${esc(note.summary)}</textarea></label>
      <label>Owner <input id="f-owner" value="${esc(note.owner)}" /></label>
      <label>Rollback owner <input id="f-rowner" value="${esc(note.rollback.owner)}" /></label>
      <label>Rollback steps (one per line) <textarea id="f-rsteps">${esc(note.rollback.steps.join('\n'))}</textarea></label>
      <button id="saveBtn">Save changes</button>
      <span id="saveMsg" class="error"></span>
    </div>
    <div class="section"><h3>Tests (${note.tests.length})</h3>${note.tests.map(t => `<div><strong>${esc(t.label)}</strong>${t.ciUrl ? ` <a href="${esc(t.ciUrl)}">CI</a>` : ''}<pre>${esc(t.output)}</pre></div>`).join('') || '<p><em>No tests.</em></p>'}</div>
    <div class="section"><h3>Screenshots (${note.screenshots.length})</h3>${note.screenshots.map(s => `<figure><img class="shot" src="/api/notes/${note.id}/screenshots/${s.id}" alt="${esc(s.caption ?? s.id)}" />${s.caption ? `<figcaption>${esc(s.caption)}</figcaption>` : ''}</figure>`).join('') || '<p><em>No screenshots.</em></p>'}</div>
    <div class="section"><h3>Risks (${note.risks.length})</h3>${note.risks.map(r => `<div class="risk severity-${esc(r.severity)}"><strong>[${esc(r.severity.toUpperCase())}]</strong> ${esc(r.title)} — ${esc(r.mitigation)}</div>`).join('') || '<p><em>No risks.</em></p>'}</div>
    <div class="section"><h3>Rollback</h3><p>Owner: ${esc(note.rollback.owner)}</p><ol>${note.rollback.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
    <div class="section decision-box">
      <h3>Decision</h3>
      ${note.decision ? `<p class="decision-${esc(note.decision.decision)}"><strong>${esc(note.decision.decision.toUpperCase())}</strong> by ${esc(note.decision.owner)} at ${esc(note.decision.decidedAt)}</p><p>${esc(note.decision.rationale)}</p>` : '<p><em>No decision recorded.</em></p>'}
      <form id="decisionForm" class="decision-form">
        <select name="decision"><option value="go">Go</option><option value="no-go">No-Go</option><option value="pending">Pending</option></select>
        <input name="owner" placeholder="Owner" required />
        <input name="rationale" placeholder="Rationale" required />
        <button type="submit">Record decision</button>
      </form>
      <span id="decisionMsg" class="error"></span>
    </div>
    <div class="section"><h3>History</h3>${history.length ? `<ul>${history.map(h => `<li><strong>${esc(h.decision.toUpperCase())}</strong> by ${esc(h.owner)} at ${esc(h.decidedAt)} — ${esc(h.rationale)}</li>`).join('')}</ul>` : '<p><em>No decisions yet.</em></p>'}</div>
  `;
  document.getElementById('backBtn').addEventListener('click', () => { detailEl.classList.add('hidden'); listEl.classList.remove('hidden'); loadList(); });
  document.getElementById('saveBtn').addEventListener('click', async () => {
    const msg = document.getElementById('saveMsg');
    msg.textContent = '';
    try {
      await api(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify({
        title: document.getElementById('f-title').value,
        summary: document.getElementById('f-summary').value,
        owner: document.getElementById('f-owner').value,
        rollbackOwner: document.getElementById('f-rowner').value,
        rollbackSteps: document.getElementById('f-rsteps').value.split('\n').map(s => s.trim()).filter(Boolean),
      })});
      msg.textContent = 'Saved.';
      msg.style.color = '#1e7e34';
      showDetail(id);
    } catch (e) { msg.textContent = e.message; msg.style.color = '#c0392b'; }
  });
  document.getElementById('decisionForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const msg = document.getElementById('decisionMsg');
    msg.textContent = '';
    const fd = new FormData(ev.target);
    try {
      await api(`/api/notes/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision: fd.get('decision'), owner: fd.get('owner'), rationale: fd.get('rationale') }) });
      showDetail(id);
    } catch (e) { msg.textContent = e.message; }
  });
}

function openModal(note = null) {
  editingId = note?.id ?? null;
  modalTitle.textContent = note ? 'Edit note' : 'New note';
  noteForm.title.value = note?.title ?? '';
  noteForm.summary.value = note?.summary ?? '';
  noteForm.owner.value = note?.owner ?? '';
  noteForm.rollbackOwner.value = note?.rollback?.owner ?? '';
  noteForm.rollbackSteps.value = note?.rollback?.steps?.join('\n') ?? '';
  modal.classList.remove('hidden');
}

newBtn.addEventListener('click', () => openModal());
cancelBtn.addEventListener('click', () => modal.classList.add('hidden'));
noteForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const fd = new FormData(noteForm);
  const payload = {
    title: fd.get('title'), summary: fd.get('summary'), owner: fd.get('owner'),
    rollbackOwner: fd.get('rollbackOwner'),
    rollbackSteps: String(fd.get('rollbackSteps')).split('\n').map(s => s.trim()).filter(Boolean),
  };
  try {
    if (editingId) await api(`/api/notes/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
    else await api('/api/notes', { method: 'POST', body: JSON.stringify(payload) });
    modal.classList.add('hidden');
    loadList();
  } catch (e) { alert(e.message); }
});

loadList();
