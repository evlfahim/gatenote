import { copyFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, basename, relative } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ReleaseNote, Screenshot } from './schema.js';
import type { NoteStore } from './storage.js';

export function noteDir(dbPath: string, noteId: string): string {
  return join(dirname(dbPath), 'notes', noteId);
}

export function screenshotsDir(dbPath: string, noteId: string): string {
  return join(noteDir(dbPath, noteId), 'screenshots');
}

export function resolveScreenshotPath(dbPath: string, screenshot: Screenshot): string {
  // screenshot.path is stored relative to the db directory
  return join(dirname(dbPath), screenshot.path);
}

export function addScreenshot(
  store: NoteStore,
  dbPath: string,
  noteId: string,
  filePath: string,
  caption?: string,
): ReleaseNote {
  if (!existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
  if (!statSync(filePath).isFile()) throw new Error(`Not a file: ${filePath}`);
  const note = store.get(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);
  const dir = screenshotsDir(dbPath, noteId);
  mkdirSync(dir, { recursive: true });
  const ext = basename(filePath).includes('.') ? basename(filePath).slice(basename(filePath).lastIndexOf('.')) : '';
  const destName = `${randomUUID()}${ext}`;
  const dest = join(dir, destName);
  copyFileSync(filePath, dest);
  const rel = relative(dirname(dbPath), dest);
  const screenshot: Screenshot = { id: randomUUID(), path: rel, ...(caption ? { caption } : {}), addedAt: new Date().toISOString() };
  return store.update(noteId, { screenshots: [...note.screenshots, screenshot] });
}
