import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { NoteStore } from './storage.js';
import { buildDecisionRecord } from './decision.js';
import { type ReleaseNote, type Decision } from './schema.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = join(__dirname, '..', 'web');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(data);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 5_000_000) reject(new Error('Body too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export interface ServerOptions {
  dbPath: string;
  port?: number;
  host?: string;
}

export function createApp(opts: ServerOptions) {
  const store = new NoteStore(opts.dbPath);

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname;

      // API routes
      if (path === '/api/notes' && req.method === 'GET') {
        return sendJson(res, 200, store.list());
      }
      if (path === '/api/notes' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        const t = new Date().toISOString();
        const note: ReleaseNote = {
          id: randomUUID(),
          title: String(body.title ?? '').trim(),
          summary: String(body.summary ?? '').trim(),
          tests: [],
          screenshots: [],
          risks: [],
          rollback: { steps: Array.isArray(body.rollbackSteps) ? body.rollbackSteps.map(String) : ['No steps recorded'], owner: String(body.rollbackOwner ?? '').trim() },
          owner: String(body.owner ?? '').trim(),
          decision: null,
          createdAt: t,
          updatedAt: t,
        };
        try {
          store.create(note);
          return sendJson(res, 201, note);
        } catch (e) {
          return sendJson(res, 400, { error: e instanceof Error ? e.message : String(e) });
        }
      }
      const noteMatch = path.match(/^\/api\/notes\/([^/]+)$/);
      if (noteMatch && req.method === 'GET') {
        const note = store.get(noteMatch[1]);
        if (!note) return sendJson(res, 404, { error: 'Note not found' });
        return sendJson(res, 200, note);
      }
      if (noteMatch && req.method === 'PATCH') {
        const id = noteMatch[1];
        const existing = store.get(id);
        if (!existing) return sendJson(res, 404, { error: 'Note not found' });
        const body = JSON.parse(await readBody(req) || '{}');
        const patch: Partial<ReleaseNote> = {};
        if (body.title !== undefined) patch.title = String(body.title).trim();
        if (body.summary !== undefined) patch.summary = String(body.summary).trim();
        if (body.owner !== undefined) patch.owner = String(body.owner).trim();
        if (body.rollbackOwner !== undefined || body.rollbackSteps !== undefined) {
          patch.rollback = {
            owner: body.rollbackOwner !== undefined ? String(body.rollbackOwner).trim() : existing.rollback.owner,
            steps: body.rollbackSteps !== undefined ? (Array.isArray(body.rollbackSteps) ? body.rollbackSteps.map(String) : [String(body.rollbackSteps)]) : existing.rollback.steps,
          };
        }
        try {
          const updated = store.update(id, patch);
          return sendJson(res, 200, updated);
        } catch (e) {
          return sendJson(res, 400, { error: e instanceof Error ? e.message : String(e) });
        }
      }
      const decisionMatch = path.match(/^\/api\/notes\/([^/]+)\/decision$/);
      if (decisionMatch && req.method === 'POST') {
        const id = decisionMatch[1];
        const note = store.get(id);
        if (!note) return sendJson(res, 404, { error: 'Note not found' });
        const body = JSON.parse(await readBody(req) || '{}');
        const decision = String(body.decision ?? '') as Decision;
        const rationale = String(body.rationale ?? '');
        const owner = String(body.owner ?? '');
        if (!['go', 'no-go', 'pending'].includes(decision)) return sendJson(res, 400, { error: 'Invalid decision' });
        let record;
        try {
          record = buildDecisionRecord(decision, rationale, owner, new Date().toISOString());
        } catch (e) {
          return sendJson(res, 400, { error: e instanceof Error ? e.message : String(e) });
        }
        const updated = store.update(id, { decision: record });
        return sendJson(res, 200, updated);
      }
      const historyMatch = path.match(/^\/api\/notes\/([^/]+)\/history$/);
      if (historyMatch && req.method === 'GET') {
        const id = historyMatch[1];
        if (!store.get(id)) return sendJson(res, 404, { error: 'Note not found' });
        return sendJson(res, 200, store.history(id));
      }
      const shotMatch = path.match(/^\/api\/notes\/([^/]+)\/screenshots\/([^/]+)$/);
      if (shotMatch && req.method === 'GET') {
        const note = store.get(shotMatch[1]);
        if (!note) return sendJson(res, 404, { error: 'Note not found' });
        const shot = note.screenshots.find(s => s.id === shotMatch[2]);
        if (!shot) return sendJson(res, 404, { error: 'Screenshot not found' });
        const abs = join(dirname(opts.dbPath), shot.path);
        if (!existsSync(abs)) return sendJson(res, 404, { error: 'Screenshot file missing' });
        const ext = abs.slice(abs.lastIndexOf('.')).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
        res.end(readFileSync(abs));
        return;
      }

      // Static files
      if (req.method === 'GET') {
        let rel = path === '/' ? '/index.html' : path;
        const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
        const filePath = join(WEB_DIR, safe);
        if (!filePath.startsWith(WEB_DIR) || !existsSync(filePath)) {
          return sendJson(res, 404, { error: 'Not found' });
        }
        const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
        res.end(readFileSync(filePath));
        return;
      }
      sendJson(res, 405, { error: 'Method not allowed' });
    } catch (e) {
      sendJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  });

  return {
    server,
    store,
    listen(port = opts.port ?? 8080, host = opts.host ?? '127.0.0.1'): Promise<number> {
      return new Promise((resolve) => {
        server.listen(port, host, () => {
          const addr = server.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      });
    },
    close(): Promise<void> {
      return new Promise((resolve) => { server.close(() => { store.close(); resolve(); }); });
    },
  };
}

export function serve(opts: ServerOptions): Promise<number> {
  const app = createApp(opts);
  return app.listen(opts.port ?? 8080, opts.host ?? '127.0.0.1').then(port => {
    console.log(`GateNote UI: http://127.0.0.1:${port}`);
    return port;
  });
}
