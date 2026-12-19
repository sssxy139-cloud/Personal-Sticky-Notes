'use strict';

const fs = require('node:fs');
const path = require('node:path');

const COLORS = new Set(['butter', 'peach', 'mint', 'lilac', 'sky']);
const MAX_NOTES = 300;
const MAX_TITLE = 120;
const MAX_BODY = 120000;
const MAX_BODY_HTML = 200000;
const MAX_ATTACHMENTS = 20;
const MAX_CHECKLIST = 50;
const MAX_BOARDS = 30;
const MAX_BOARD_NAME = 30;
const ATTACHMENT_FILE_RE = /^[0-9a-f-]{36}\.(png|jpg|jpeg|webp|gif|bmp)$/i;
const ATTACHMENT_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
};

function clampString(value, max) {
  return String(value == null ? '' : value).slice(0, max);
}

function isIsoDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function sanitizeChecklist(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(0, MAX_CHECKLIST)
    .map((item, index) => ({
      id: clampString(item.id, 80) || `todo-${index}`,
      text: clampString(item.text, 500),
      done: Boolean(item.done),
    }));
}

function sanitizeAttachments(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(0, MAX_ATTACHMENTS)
    .map((item, index) => {
      const file = clampString(item.file, 120);
      if (!ATTACHMENT_FILE_RE.test(file)) return null;
      const ext = file.split('.').pop().toLowerCase();
      return {
        id: clampString(item.id, 80) || file.split('.')[0] || `image-${index}`,
        file,
        name: clampString(item.name, 200) || file,
        mime: ATTACHMENT_MIME[ext] || 'image/png',
        width: Math.max(0, Math.min(20000, Number(item.width) || 0)),
        height: Math.max(0, Math.min(20000, Number(item.height) || 0)),
        size: Math.max(0, Math.min(50 * 1024 * 1024, Number(item.size) || 0)),
        kind: item.kind === 'screenshot' ? 'screenshot' : 'upload',
        createdAt: isIsoDate(item.createdAt) ? item.createdAt : new Date().toISOString(),
      };
    })
    .filter(Boolean);
}

function sanitizeBoards(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const boards = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    if (boards.length >= MAX_BOARDS) break;
    let id = clampString(item.id, 80) || `board-${boards.length + 1}`;
    while (seen.has(id)) id = `${id}-${boards.length}`;
    seen.add(id);
    boards.push({
      id,
      name: clampString(item.name, MAX_BOARD_NAME) || '未命名板块',
      color: COLORS.has(item.color) ? item.color : 'butter',
      order: Number.isFinite(item.order) ? item.order : boards.length,
      createdAt: isIsoDate(item.createdAt) ? item.createdAt : new Date().toISOString(),
    });
  }
  boards.sort((a, b) => a.order - b.order);
  return boards;
}

function sanitizeNotesState(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.notes)) {
    throw new Error('INVALID_STATE');
  }
  if (input.notes.length === 0 || input.notes.length > MAX_NOTES) {
    throw new Error('INVALID_NOTE_COUNT');
  }

  const boards = sanitizeBoards(input.boards);
  const boardIds = new Set(boards.map((board) => board.id));
  const seen = new Set();
  const notes = input.notes.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new Error('INVALID_NOTE');
    let id = clampString(raw.id, 80) || `note-${index}`;
    while (seen.has(id)) id = `${id}-${index}`;
    seen.add(id);

    const now = new Date().toISOString();
    return {
      id,
      title: clampString(raw.title, MAX_TITLE),
      body: clampString(raw.body, MAX_BODY),
      bodyHtml: clampString(raw.bodyHtml, MAX_BODY_HTML),
      color: COLORS.has(raw.color) ? raw.color : 'butter',
      checklist: sanitizeChecklist(raw.checklist),
      attachments: sanitizeAttachments(raw.attachments),
      createdAt: isIsoDate(raw.createdAt) ? raw.createdAt : now,
      updatedAt: isIsoDate(raw.updatedAt) ? raw.updatedAt : now,
      boardId: boardIds.has(raw.boardId) ? raw.boardId : null,
    };
  });

  const activeId = notes.some((note) => note.id === input.activeId)
    ? input.activeId
    : notes[0].id;

  return { version: 1, notes, activeId, boards };
}

function sanitizeWindowState(input) {
  const clean = {};
  if (!input || typeof input !== 'object') return clean;
  for (const key of ['x', 'y', 'width', 'height']) {
    if (Number.isFinite(input[key])) clean[key] = Math.round(input[key]);
  }
  if (typeof input.alwaysOnTop === 'boolean') clean.alwaysOnTop = input.alwaysOnTop;
  return clean;
}

class Store {
  constructor(directory) {
    this.directory = directory;
    this.notesFile = path.join(directory, 'notes.json');
    this.windowFile = path.join(directory, 'window.json');
  }

  ensureDirectory() {
    fs.mkdirSync(this.directory, { recursive: true });
  }

  readJson(file) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      // Keep a damaged file around instead of silently deleting the user's notes.
      try {
        fs.copyFileSync(file, `${file}.corrupt-${Date.now()}`);
      } catch {
        /* best effort */
      }
      return null;
    }
  }

  writeJson(file, data) {
    this.ensureDirectory();
    const temp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(temp, file);
  }

  loadNotes() {
    const raw = this.readJson(this.notesFile);
    if (!raw) return null;
    try {
      return sanitizeNotesState(raw);
    } catch {
      return null;
    }
  }

  saveNotes(raw) {
    const data = sanitizeNotesState(raw);
    this.writeJson(this.notesFile, data);
    return { ok: true, savedAt: new Date().toISOString() };
  }

  loadWindowState() {
    return sanitizeWindowState(this.readJson(this.windowFile));
  }

  saveWindowState(raw) {
    const data = sanitizeWindowState(raw);
    this.writeJson(this.windowFile, data);
  }
}

module.exports = {
  Store,
  sanitizeNotesState,
  sanitizeBoards,
  sanitizeWindowState,
  MAX_BODY,
  MAX_TITLE,
  MAX_ATTACHMENTS,
  MAX_CHECKLIST,
  MAX_BOARDS,
  MAX_BOARD_NAME,
  MAX_BODY_HTML,
  ATTACHMENT_FILE_RE,
  ATTACHMENT_MIME,
};
