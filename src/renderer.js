'use strict';

const COLORS = {
  butter: { label: '奶油黄', paper: '#f8e7a0', hi: '#fff7c9', deep: '#ead47c' },
  peach: { label: '蜜桃橘', paper: '#ffd8c3', hi: '#fff0e6', deep: '#f1b99f' },
  mint: { label: '薄荷绿', paper: '#d3ead3', hi: '#ecf8eb', deep: '#b2d5b4' },
  lilac: { label: '丁香紫', paper: '#e3d4f7', hi: '#f5edfd', deep: '#c9b6e6' },
  sky: { label: '雾霾蓝', paper: '#d1e9f3', hi: '#edf8fd', deep: '#b1d4e4' },
};
const COLOR_KEYS = Object.keys(COLORS);
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const MAX_ATTACHMENTS = 20;
const MAX_CHECKLIST = 50;
const MAX_BODY_HTML = 200000;
const ATTACHMENT_FILE_RE = /^[0-9a-f-]{36}\.(png|jpg|jpeg|webp|gif|bmp)$/i;
const TEXT_COLORS = [
  { key: 'default', label: '默认字色', value: null },
  { key: 'red', label: '砖红', value: '#b4513d' },
  { key: 'orange', label: '赭橙', value: '#a97522' },
  { key: 'green', label: '松绿', value: '#4f7454' },
  { key: 'blue', label: '雾蓝', value: '#3f6f8f' },
  { key: 'purple', label: '紫藤', value: '#6f568c' },
];
const SORT_STORAGE_KEY = 'sticky.sortMode';
const BOARD_FILTER_STORAGE_KEY = 'sticky.boardFilter';
const BOARD_ALL = 'all';
const BOARD_NONE = 'uncategorized';
const MAX_BOARDS = 30;
const MAX_BOARD_NAME = 30;

const $ = (id) => document.getElementById(id);

const dom = {
  app: $('app'),
  pinBtn: $('pinBtn'),
  collapseBtn: $('collapseBtn'),
  resizeHandles: Array.from(document.querySelectorAll('.resize-handle')),
  newBtn: $('newBtn'),
  menuBtn: $('menuBtn'),
  menuPopover: $('menuPopover'),
  menuPinItem: $('menuPinItem'),
  menuPinCheck: $('menuPinCheck'),
  boardBar: $('boardBar'),
  boardTabs: $('boardTabs'),
  boardAddBtn: $('boardAddBtn'),
  moveBoardBtn: $('moveBoardBtn'),
  boardMenu: $('boardMenu'),
  boardPicker: $('boardPicker'),
  boardPickerList: $('boardPickerList'),
  boardModal: $('boardModal'),
  boardModalBackdrop: $('boardModalBackdrop'),
  boardModalTitle: $('boardModalTitle'),
  boardNameInput: $('boardNameInput'),
  boardColorRow: $('boardColorRow'),
  boardModalCancel: $('boardModalCancel'),
  boardModalConfirm: $('boardModalConfirm'),
  overviewTitleText: $('overviewTitleText'),
  boardSelect: $('boardSelect'),
  noteCard: $('noteCard'),
  noteDate: $('noteDate'),
  saveState: $('saveState'),
  saveText: $('saveText'),
  titleInput: $('titleInput'),
  bodyInput: $('bodyInput'),
  charCount: $('charCount'),
  undoBtn: $('undoBtn'),
  redoBtn: $('redoBtn'),
  swatches: $('swatches'),
  formatBtn: $('formatBtn'),
  formatPopover: $('formatPopover'),
  textColors: $('textColors'),
  highlightBtn: $('highlightBtn'),
  clearFormatBtn: $('clearFormatBtn'),
  checklistPanel: $('checklistPanel'),
  checklistItems: $('checklistItems'),
  checklistCount: $('checklistCount'),
  checklistBtn: $('checklistBtn'),
  checklistAdd: $('checklistAdd'),
  sortSelect: $('sortSelect'),
  attachBtn: $('attachBtn'),
  screenshotBtn: $('screenshotBtn'),
  attachmentPanel: $('attachmentPanel'),
  attachmentCount: $('attachmentCount'),
  attachmentGallery: $('attachmentGallery'),
  attachmentView: $('attachmentView'),
  deleteBtn: $('deleteBtn'),
  layerMid: $('layerMid'),
  layerBack: $('layerBack'),
  stackBtn: $('stackBtn'),
  stackCount: $('stackCount'),
  stackIndex: $('stackIndex'),
  stackSub: $('stackSub'),
  prevBtn: $('prevBtn'),
  nextBtn: $('nextBtn'),
  overviewBtn: $('overviewBtn'),
  overview: $('overview'),
  overviewClose: $('overviewClose'),
  overviewCount: $('overviewCount'),
  overviewHint: $('overviewHint'),
  overviewNew: $('overviewNew'),
  searchInput: $('searchInput'),
  noteGrid: $('noteGrid'),
  confirmModal: $('confirmModal'),
  confirmBackdrop: $('confirmBackdrop'),
  confirmTitle: $('confirmTitle'),
  confirmText: $('confirmText'),
  confirmCancel: $('confirmCancel'),
  confirmDelete: $('confirmDelete'),
  lightbox: $('lightbox'),
  lightboxBackdrop: $('lightboxBackdrop'),
  lightboxName: $('lightboxName'),
  lightboxMeta: $('lightboxMeta'),
  lightboxImage: $('lightboxImage'),
  lightboxImageWrap: document.querySelector('.lightbox-image-wrap'),
  lightboxCounter: $('lightboxCounter'),
  lightboxPrev: $('lightboxPrev'),
  lightboxNext: $('lightboxNext'),
  lightboxClose: $('lightboxClose'),
  lightboxRemove: $('lightboxRemove'),
  toast: $('toast'),
};

let state = { notes: [], activeId: null, boards: [] };
let seeded = false;
let pinned = true;
let menuOpen = false;
let overviewOpen = false;
let confirmKind = 'note';
let confirmTargetId = null;
let confirmAttachmentId = null;
let previousFocus = null;
let attachmentView =
  window.localStorage.getItem('sticky.attachmentView') === 'full' ? 'full' : 'thumb';
let attachmentBusy = false;
let lightboxOpen = false;
let lightboxIndex = 0;
let previousLightboxFocus = null;
let formatOpen = false;
let savedEditorRange = null;
let sortMode = window.localStorage.getItem(SORT_STORAGE_KEY) || 'manual';
let saveTimer = null;
let saveGeneration = 0;
let saveQueue = Promise.resolve();
let toastTimer = null;
let switchAnimationTimer = null;
let confirmingDelete = false;
let boardFilter = BOARD_ALL;
let boardEmpty = false;
let boardMenuTargetId = null;
let boardModalMode = 'create';
let boardModalTargetId = null;
let boardModalColor = 'butter';
let boardPickerOpen = false;
const history = {
  noteId: null,
  past: [],
  future: [],
  lastHtml: '',
  lastAt: 0,
  applying: false,
  mutating: false,
  ignoreInputUntil: 0,
};
const HISTORY_LIMIT = 80;
const HISTORY_COALESCE_MS = 700;
const EDITOR_LINE_CLASS = 'editor-line';
const INLINE_TAGS = new Set([
  'SPAN',
  'FONT',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'A',
]);

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneNotes(notes) {
  return notes.map((note) => ({
    ...note,
    checklist: (note.checklist || []).map((item) => ({ ...item })),
    attachments: (note.attachments || []).map((attachment) => ({ ...attachment })),
  }));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textToHtml(text) {
  const escaped = escapeHtml(String(text || ''));
  return escaped ? escaped.replace(/\n/g, '<br>') : '';
}

function sanitizeEditorHtml(html) {
  if (!html) return '';
  const template = document.createElement('template');
  template.innerHTML = String(html).slice(0, MAX_BODY_HTML);
  const allowedTags = new Set([
    'DIV',
    'P',
    'BR',
    'SPAN',
    'FONT',
    'B',
    'STRONG',
    'I',
    'EM',
    'U',
    'S',
    'STRIKE',
    'UL',
    'OL',
    'LI',
    'BLOCKQUOTE',
  ]);
  const blockedTags = new Set([
    'SCRIPT',
    'STYLE',
    'IFRAME',
    'OBJECT',
    'EMBED',
    'IMG',
    'VIDEO',
    'AUDIO',
    'LINK',
    'META',
    'SVG',
    'MATH',
    'FORM',
    'INPUT',
    'BUTTON',
  ]);
  const allowedStyles = new Set([
    'color',
    'background-color',
    'font-size',
    'font-weight',
    'font-style',
    'text-decoration',
  ]);
  const colorPattern =
    /^(#[0-9a-f]{3,8}|rgba?\([\d\s,.%]+\)|hsla?\([\d\s,.%]+\)|transparent|inherit|[a-zA-Z]+)$/i;
  const sizePattern = /^(xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|\d+(\.\d+)?(px|pt|em|rem|%))$/i;
  const weightPattern = /^(normal|bold|bolder|lighter|[1-9]00)$/i;
  const stylePattern = /^(normal|italic|oblique)$/i;
  const decorationPattern = /^(none|underline|line-through|underline line-through|line-through underline)$/i;

  const cleanStyle = (style) => {
    const parts = [];
    for (const declaration of String(style || '').split(';')) {
      const colon = declaration.indexOf(':');
      if (colon < 0) continue;
      const prop = declaration.slice(0, colon).trim().toLowerCase();
      const value = declaration.slice(colon + 1).trim();
      if (!allowedStyles.has(prop)) continue;
      if ((prop === 'color' || prop === 'background-color') && !colorPattern.test(value)) continue;
      if (prop === 'font-size' && !sizePattern.test(value)) continue;
      if (prop === 'font-weight' && !weightPattern.test(value)) continue;
      if (prop === 'font-style' && !stylePattern.test(value)) continue;
      if (prop === 'text-decoration' && !decorationPattern.test(value)) continue;
      parts.push(`${prop}: ${value}`);
    }
    return parts.join('; ');
  };

  const cleanNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue);
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const tag = node.tagName;
    if (blockedTags.has(tag)) return null;
    if (!allowedTags.has(tag)) {
      const fragment = document.createDocumentFragment();
      for (const child of Array.from(node.childNodes)) {
        const cleaned = cleanNode(child);
        if (cleaned) fragment.appendChild(cleaned);
      }
      return fragment;
    }
    if (tag === 'BR') return document.createElement('br');

    const element = document.createElement(tag.toLowerCase());
    const allowedClasses =
      tag === 'DIV'
        ? new Set(['inline-todo', 'is-done', EDITOR_LINE_CLASS])
        : tag === 'SPAN'
          ? new Set(['inline-checkbox', 'inline-todo-text'])
          : null;
    if (allowedClasses) {
      const classes = String(node.getAttribute('class') || '')
        .split(/\s+/)
        .filter((name) => allowedClasses.has(name));
      if (classes.length) element.className = classes.join(' ');
    }
    if (tag === 'FONT') {
      const color = node.getAttribute('color');
      const size = node.getAttribute('size');
      if (color && colorPattern.test(color)) element.setAttribute('color', color);
      if (size && /^[1-7]$/.test(size)) element.setAttribute('size', size);
    } else {
      const style = cleanStyle(node.getAttribute('style'));
      if (style) element.setAttribute('style', style);
    }
    for (const child of Array.from(node.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) element.appendChild(cleaned);
    }
    return element;
  };

  const container = document.createElement('div');
  for (const child of Array.from(template.content.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  }
  return container.innerHTML.slice(0, MAX_BODY_HTML);
}

function normalizeChecklist(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(0, MAX_CHECKLIST)
    .map((item, index) => ({
      id: String(item.id || `todo-${index}`).slice(0, 80),
      text: String(item.text || '').slice(0, 500),
      done: Boolean(item.done),
    }));
}

function normalizeAttachments(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(0, MAX_ATTACHMENTS)
    .map((item, index) => {
      const file = String(item.file || '');
      if (!ATTACHMENT_FILE_RE.test(file)) return null;
      const ext = file.split('.').pop().toLowerCase();
      const mime =
        { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' }[
          ext
        ] || 'image/png';
      return {
        id: String(item.id || file.split('.')[0] || `attachment-${index}`).slice(0, 80),
        file,
        name: String(item.name || file).slice(0, 200),
        mime,
        width: Math.max(0, Math.min(20000, Number(item.width) || 0)),
        height: Math.max(0, Math.min(20000, Number(item.height) || 0)),
        size: Math.max(0, Math.min(50 * 1024 * 1024, Number(item.size) || 0)),
        kind: item.kind === 'screenshot' ? 'screenshot' : 'upload',
        createdAt: Number.isNaN(Date.parse(item.createdAt))
          ? new Date().toISOString()
          : item.createdAt,
      };
    })
    .filter(Boolean);
}

function normalizeBoards(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const boards = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || boards.length >= MAX_BOARDS) continue;
    let id = String(item.id || `board-${boards.length + 1}`).slice(0, 80);
    while (seen.has(id)) id = `${id}-${boards.length}`;
    seen.add(id);
    boards.push({
      id,
      name: String(item.name || '未命名板块').slice(0, MAX_BOARD_NAME),
      color: COLOR_KEYS.includes(item.color) ? item.color : 'butter',
      order: Number.isFinite(item.order) ? item.order : boards.length,
      createdAt: Number.isNaN(Date.parse(item.createdAt)) ? new Date().toISOString() : item.createdAt,
    });
  }
  boards.sort((a, b) => a.order - b.order);
  return boards;
}

function cloneBoards(boards) {
  return (boards || []).map((board) => ({ ...board }));
}

function snapshotState() {
  return {
    version: 1,
    notes: cloneNotes(state.notes),
    activeId: state.activeId,
    boards: cloneBoards(state.boards),
  };
}

function seedState() {
  const now = Date.now();
  const notes = [
    {
      id: uid(),
      title: '今天要记住的事',
      body:
        '· 10:00   和设计对齐新版首页\n' +
        '· 14:30   把季度复盘发到群里\n' +
        '· 下班前  给窗边的绿植浇水\n\n' +
        '小提示：按住窗口顶部可以拖动；\n' +
        '⌘ N 新建便签，⌘ [ / ⌘ ] 翻页。\n' +
        '右下角的相框 / 相机图标，可以添加图片或截屏。',
      color: 'butter',
      bodyHtml: '',
      checklist: [],
      attachments: [],
      boardId: null,
      createdAt: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 7).toISOString(),
    },
    {
      id: uid(),
      title: '灵感收集',
      body:
        '便签应该像桌面上的纸：\n' +
        '随手写、不用保存、不会丢。\n\n' +
        '下次可以试试「随机翻一张」，\n' +
        '让旧想法偶尔回来打个招呼。',
      color: 'peach',
      bodyHtml: '',
      checklist: [],
      attachments: [],
      boardId: null,
      createdAt: new Date(now - 1000 * 60 * 60 * 50).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 60 * 3).toISOString(),
    },
    {
      id: uid(),
      title: '本周清单',
      body: '这周想完成的小事：',
      bodyHtml: '',
      checklist: [
        { id: uid(), text: '整理桌面', done: true },
        { id: uid(), text: '读完《设计中的设计》', done: false },
        { id: uid(), text: '周五前导出一次备份', done: false },
      ],
      color: 'mint',
      attachments: [],
      boardId: null,
      createdAt: new Date(now - 1000 * 60 * 60 * 72).toISOString(),
      updatedAt: new Date(now - 1000 * 60 * 60 * 22).toISOString(),
    },
  ];
  return { version: 1, notes, activeId: notes[0].id, boards: [] };
}

function normalizeState(raw) {
  if (!raw || !Array.isArray(raw.notes) || raw.notes.length === 0) return seedState();
  const boards = normalizeBoards(raw.boards);
  const boardIds = new Set(boards.map((board) => board.id));
  const seen = new Set();
  const notes = raw.notes
    .filter((note) => note && typeof note === 'object')
    .slice(0, 300)
    .map((note, index) => {
      let id = String(note.id || `note-${index}`);
      while (seen.has(id)) id = `${id}-${index}`;
      seen.add(id);
      const createdAt = Number.isNaN(Date.parse(note.createdAt))
        ? new Date().toISOString()
        : note.createdAt;
      const updatedAt = Number.isNaN(Date.parse(note.updatedAt))
        ? createdAt
        : note.updatedAt;
      let body = String(note.body || '').slice(0, 120000);
      let bodyHtml = sanitizeEditorHtml(note.bodyHtml || '');
      if (!bodyHtml && body) bodyHtml = textToHtml(body);
      if (!body && bodyHtml) {
        const temp = document.createElement('div');
        temp.innerHTML = bodyHtml;
        body = (temp.innerText || temp.textContent || '').slice(0, 120000);
      }
      return {
        id,
        title: String(note.title || '').slice(0, 120),
        body,
        bodyHtml,
        color: COLOR_KEYS.includes(note.color) ? note.color : 'butter',
        checklist: normalizeChecklist(note.checklist),
        attachments: normalizeAttachments(note.attachments),
        createdAt,
        updatedAt,
        boardId: boardIds.has(note.boardId) ? note.boardId : null,
      };
    });
  if (notes.length === 0) return seedState();
  const activeId = notes.some((note) => note.id === raw.activeId)
    ? raw.activeId
    : notes[0].id;
  return { version: 1, notes, activeId, boards };
}

function getActiveNote() {
  const list = visibleNotes();
  return list.find((note) => note.id === state.activeId) || list[0] || null;
}

function getActiveIndex() {
  return visibleNotes().findIndex((note) => note.id === state.activeId);
}

function visibleNotes() {
  if (boardFilter === BOARD_ALL) return state.notes;
  if (boardFilter === BOARD_NONE) return state.notes.filter((note) => !note.boardId);
  return state.notes.filter((note) => note.boardId === boardFilter);
}

function boardLabel(filter) {
  if (filter === BOARD_ALL) return '全部';
  if (filter === BOARD_NONE) return '未分类';
  const board = state.boards.find((item) => item.id === filter);
  return board ? board.name : '全部';
}

function boardIdForNewNote() {
  if (boardFilter === BOARD_ALL || boardFilter === BOARD_NONE) return null;
  return boardFilter;
}

function ensureActiveInBoard() {
  const list = visibleNotes();
  if (!list.some((note) => note.id === state.activeId)) {
    state.activeId = list.length ? list[0].id : null;
  }
}

function nextBoardColor() {
  return COLOR_KEYS[state.boards.length % COLOR_KEYS.length];
}

function formatNoteDay(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '刚刚';
  const now = new Date();
  const day = `${date.getMonth() + 1}月${date.getDate()}日 · ${WEEKDAYS[date.getDay()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${date.getFullYear()}年${day}`;
}

function formatRelative(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '刚刚';
  const diff = Date.now() - date.getTime();
  if (diff < 60 * 1000) return '刚刚编辑';
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前`;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (startOfDate === startOfToday) {
    return `今天 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  if (startOfToday - startOfDate === 24 * 60 * 60 * 1000) return '昨天';
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日`;
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function countCharacters(value) {
  return Array.from(String(value).replace(/\s/g, '')).length;
}

function touchActiveNote() {
  const note = getActiveNote();
  if (!note) return;
  note.updatedAt = new Date().toISOString();
  dom.noteDate.textContent = formatNoteDay(note.updatedAt);
}

function setSaveState(kind) {
  const saving = kind === 'saving';
  const error = kind === 'error';
  dom.saveState.classList.toggle('is-saving', saving);
  dom.saveText.textContent = saving ? '保存中…' : error ? '保存失败' : '已保存';
}

function enqueueSave({ quiet = false } = {}) {
  const generation = ++saveGeneration;
  const snapshot = snapshotState();
  if (!quiet) setSaveState('saving');

  saveQueue = saveQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await window.sticky.save(snapshot);
        if (generation === saveGeneration) setSaveState('saved');
      } catch {
        if (generation === saveGeneration) setSaveState('error');
        throw new Error('SAVE_FAILED');
      }
    })
    .catch(() => undefined);
  return saveQueue;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  setSaveState('saving');
  saveTimer = setTimeout(() => {
    saveTimer = null;
    enqueueSave();
  }, 360);
}

function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    return enqueueSave();
  }
  return saveQueue;
}

function updateCharCount() {
  const note = getActiveNote();
  dom.charCount.textContent = `${countCharacters(note ? note.body : '')} 字`;
}

function ensureNoteBodyHtml(note) {
  if (!note) return;
  if (!note.bodyHtml && note.body) note.bodyHtml = textToHtml(note.body);
  if (!Array.isArray(note.checklist)) note.checklist = [];
}

function updateEditorEmptyState() {
  const empty =
    dom.bodyInput.innerText.trim() === '' &&
    !dom.bodyInput.querySelector('font, span, b, strong, i, em, u, s, strike');
  dom.bodyInput.classList.toggle('is-empty', empty);
}

function placeCaretAtEnd(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}


const LINE_SKIP_TAGS = new Set(['SCRIPT', 'STYLE']);

function isLineBlockElement(element) {
  return element && element.nodeType === Node.ELEMENT_NODE &&
    (LINE_BLOCK_TAGS.has(element.tagName) || element.classList.contains('inline-todo'));
}

function fragmentText(fragment) {
  return String(fragment.textContent || '').replace(/\u00a0/g, ' ').replace(/\r/g, '');
}

function unwrapLineFragment(fragment) {
  for (const node of Array.from(fragment.querySelectorAll('.inline-checkbox'))) node.remove();
  for (const node of Array.from(fragment.querySelectorAll('.inline-todo, .inline-todo-text'))) {
    node.replaceWith(...Array.from(node.childNodes));
  }
  const blocks = fragment.querySelectorAll('div, p, li, blockquote, h1, h2, h3, h4, h5, h6, section, article');
  for (const node of Array.from(blocks)) node.replaceWith(...Array.from(node.childNodes));
  return fragment;
}

function lineFragmentFromChars(chars) {
  const first = chars[0];
  const last = chars[chars.length - 1];
  if (!first || !last || !first.node || !last.node) return null;
  const range = document.createRange();
  try {
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, last.offset + 1);
  } catch {
    return null;
  }
  return unwrapLineFragment(range.cloneContents());
}

function normalizeEditorDom() {
  const source = dom.bodyInput;
  if (!source) return;
  const sequence = [];
  let pendingEmptyTodo = null;

  const pushBreak = () => {
    if (sequence.length && sequence[sequence.length - 1].ch === '\n') return;
    sequence.push({ ch: '\n', separator: true, todo: null });
  };

  const walk = (node, todo) => {
    if (node.nodeType === Node.TEXT_NODE) {
      for (let index = 0; index < node.data.length; index += 1) {
        const ch = node.data[index];
        if (ch === '\r') continue;
        if (ch === '\n') {
          pushBreak();
          continue;
        }
        sequence.push({ ch, node, offset: index, todo });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.classList.contains('inline-checkbox')) return;
    if (node.tagName === 'BR') {
      pushBreak();
      return;
    }
    if (node.classList.contains('inline-todo')) {
      pushBreak();
      if (!node.textContent.trim()) {
        pendingEmptyTodo = node;
        sequence.push({ emptyTodo: node, ch: '', todo: node });
      } else {
        for (const child of Array.from(node.childNodes)) walk(child, node);
      }
      pushBreak();
      return;
    }
    if (isLineBlockElement(node)) {
      pushBreak();
      for (const child of Array.from(node.childNodes)) walk(child, todo);
      pushBreak();
      return;
    }
    for (const child of Array.from(node.childNodes)) walk(child, todo);
  };

  for (const child of Array.from(source.childNodes)) walk(child, null);
  while (sequence.length && sequence[sequence.length - 1].separator) sequence.pop();

  const lines = [];
  let current = [];
  let currentTodo = null;
  const todoLineCounts = new Map();
  const flush = () => {
    if (!current.length && !currentTodo) return;
    const text = current.map((entry) => entry.ch).join('');
    let todo = null;
    if (currentTodo) {
      const count = todoLineCounts.get(currentTodo) || 0;
      if (count === 0) todo = currentTodo;
      todoLineCounts.set(currentTodo, count + 1);
    }
    lines.push({ chars: current, text, todo });
    current = [];
    currentTodo = null;
  };

  for (const entry of sequence) {
    if (entry.emptyTodo) {
      flush();
      lines.push({ chars: [], text: '', todo: entry.emptyTodo, emptyTodo: true });
      continue;
    }
    if (entry.ch === '\n') {
      flush();
      continue;
    }
    if (!current.length) currentTodo = entry.todo || null;
    current.push(entry);
  }
  flush();

  while (lines.length > 1 && !lines[lines.length - 1].text) lines.pop();
  if (!lines.length) lines.push({ chars: [], text: '', todo: null });

  const fragment = document.createDocumentFragment();
  for (const line of lines) {
    if (line.todo) {
      const todo = createInlineTodoBlock();
      todo.classList.toggle('is-done', line.todo.classList.contains('is-done'));
      const text = todo.querySelector('.inline-todo-text');
      const content = line.chars.length ? lineFragmentFromChars(line.chars) : null;
      if (content) text.appendChild(content);
      fragment.appendChild(todo);
    } else {
      const element = document.createElement('div');
      element.className = EDITOR_LINE_CLASS;
      const content = line.chars.length ? lineFragmentFromChars(line.chars) : null;
      if (content && fragmentText(content).length) element.appendChild(content);
      if (!element.firstChild) element.appendChild(document.createElement('br'));
      fragment.appendChild(element);
    }
  }

  source.replaceChildren(fragment);
  normalizeInlineTodos();
}

function normalizeInlineTodos() {
  for (const block of dom.bodyInput.querySelectorAll('.inline-todo')) {
    let checkbox = block.querySelector(':scope > .inline-checkbox');
    if (!checkbox) {
      checkbox = document.createElement('span');
      checkbox.className = 'inline-checkbox';
      block.prepend(checkbox);
    }
    let text = block.querySelector(':scope > .inline-todo-text');
    if (!text) {
      text = document.createElement('span');
      text.className = 'inline-todo-text';
      for (const child of Array.from(block.childNodes)) {
        if (child !== checkbox) text.appendChild(child);
      }
      block.appendChild(text);
    }
    checkbox.setAttribute('contenteditable', 'false');
    checkbox.setAttribute('role', 'checkbox');
    checkbox.setAttribute('tabindex', '0');
    checkbox.setAttribute('aria-checked', String(block.classList.contains('is-done')));
    checkbox.title = '点击勾选；光标在行首按退格可移除复选框';
  }
  for (const text of dom.bodyInput.querySelectorAll('.inline-todo-text')) {
    if (!text.innerText.trim() && !text.querySelector('font, span')) text.innerHTML = '';
  }
}


function compactLineText(value) {
  return String(value || '').replace(/\s+/g, '');
}

function directTodoText(todo) {
  const text = todo.querySelector(':scope > .inline-todo-text');
  return text ? text.innerText.replace(/\u00a0/g, ' ') : '';
}

function rebuildFromPlainLines(note, expected) {
  const todos = Array.from(dom.bodyInput.querySelectorAll('.inline-todo'));
  const todoAtLine = new Map();
  let searchFrom = 0;
  for (const todo of todos) {
    const target = compactLineText(directTodoText(todo));
    if (!target) continue;
    for (let index = searchFrom; index < expected.length; index += 1) {
      const line = compactLineText(expected[index]);
      if (line && target.startsWith(line)) {
        todoAtLine.set(index, todo);
        searchFrom = index + 1;
        break;
      }
    }
  }

  const fragment = document.createDocumentFragment();
  for (let index = 0; index < expected.length; index += 1) {
    const source = todoAtLine.get(index);
    if (source) {
      const todo = createInlineTodoBlock();
      todo.classList.toggle('is-done', source.classList.contains('is-done'));
      todo.querySelector('.inline-todo-text').textContent = expected[index];
      fragment.appendChild(todo);
    } else {
      const line = document.createElement('div');
      line.className = EDITOR_LINE_CLASS;
      if (expected[index]) line.textContent = expected[index];
      else line.appendChild(document.createElement('br'));
      fragment.appendChild(line);
    }
  }
  const emptyTodos = todos.filter((todo) => !directTodoText(todo).trim()).length;
  for (let index = 0; index < emptyTodos; index += 1) fragment.appendChild(createInlineTodoBlock());
  dom.bodyInput.replaceChildren(fragment);
  normalizeInlineTodos();
}

function renderEditorBody(note) {
  ensureNoteBodyHtml(note);
  dom.bodyInput.innerHTML = note.bodyHtml || textToHtml(note.body || '');
  dom.bodyInput.scrollTop = 0;
  normalizeEditorDom();
  const expected = String(note.body || '').split('\n');
  if (expected.length > 1) {
    const actual = Array.from(dom.bodyInput.children)
      .filter((line) => line.classList.contains(EDITOR_LINE_CLASS) || line.classList.contains('inline-todo'))
      .map((line) => {
        const target = editorLineTarget(line);
        return target ? String(target.innerText || '') : '';
      });
    if (actual.join('\n') !== expected.join('\n')) rebuildFromPlainLines(note, expected);
  }
  updateEditorEmptyState();
}

function createInlineTodoBlock() {
  const block = document.createElement('div');
  block.className = 'inline-todo';
  const checkbox = document.createElement('span');
  checkbox.className = 'inline-checkbox';
  checkbox.setAttribute('contenteditable', 'false');
  checkbox.setAttribute('role', 'checkbox');
  checkbox.setAttribute('tabindex', '0');
  checkbox.setAttribute('aria-checked', 'false');
  checkbox.title = '点击勾选；光标在行首按退格可移除复选框';
  const text = document.createElement('span');
  text.className = 'inline-todo-text';
  block.append(checkbox, text);
  return block;
}

function focusInlineTodo(block) {
  const text = block && block.querySelector('.inline-todo-text');
  if (!text) return;
  dom.bodyInput.focus();
  const range = document.createRange();
  range.selectNodeContents(text);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  block.scrollIntoView({ block: 'nearest' });
}

const LINE_BLOCK_TAGS = new Set(['DIV', 'P', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

function nearestLineBlock(node) {
  let element = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  while (element && element !== dom.bodyInput) {
    if (element.classList && element.classList.contains('inline-todo')) {
      return { todo: element, block: null };
    }
    if (LINE_BLOCK_TAGS.has(element.tagName)) {
      return { todo: null, block: element };
    }
    element = element.parentElement;
  }
  return { todo: null, block: null };
}

function currentEditorRange() {
  const selection = window.getSelection();
  if (
    selection &&
    selection.rangeCount > 0 &&
    dom.bodyInput.contains(selection.getRangeAt(0).commonAncestorContainer)
  ) {
    return selection.getRangeAt(0).cloneRange();
  }
  if (savedEditorRange && dom.bodyInput.contains(savedEditorRange.commonAncestorContainer)) {
    return savedEditorRange.cloneRange();
  }
  return null;
}

function finishInlineTodoConversion(todo) {
  normalizeInlineTodos();
  commitEditorAction();
  focusInlineTodo(todo);
}

function wrapTextLineInTodo(textNode, offset) {
  const data = textNode.data;
  const caret = Math.max(0, Math.min(offset, data.length));
  let start;
  let end;

  if (data[caret] === '\n' && caret > 0) {
    // Caret is directly before a newline: convert the line above it.
    end = caret;
    start = data.lastIndexOf('\n', caret - 1) + 1;
  } else {
    start = caret > 0 && data[caret - 1] === '\n'
      ? caret
      : data.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
    end = data.indexOf('\n', caret);
    if (end === -1) end = data.length;
  }

  const afterNode = textNode.splitText(end);
  const lineNode = textNode.splitText(start);
  const parent = lineNode.parentNode;
  if (!parent) return null;

  // The checklist block already ends its own line, so the newline that sat
  // directly after it would show an extra blank line below the checkbox.
  // Keep the newline before it: that newline just ends the previous line,
  // and any additional blank line in the source is preserved.
  if (end < data.length && afterNode.data.startsWith('\n')) {
    afterNode.deleteData(0, 1);
  }

  const todo = createInlineTodoBlock();
  const text = todo.querySelector('.inline-todo-text');
  parent.insertBefore(todo, lineNode);
  text.appendChild(lineNode);
  return { todo, afterNode };
}

function wrapWholeTextNodeInTodo(textNode) {
  const parent = textNode.parentNode;
  if (!parent) return null;
  const todo = createInlineTodoBlock();
  const text = todo.querySelector('.inline-todo-text');
  parent.insertBefore(todo, textNode);
  text.appendChild(textNode);
  return todo;
}

function wrapBlockInTodo(block) {
  if (!block || block === dom.bodyInput) return null;
  const todo = createInlineTodoBlock();
  const text = todo.querySelector('.inline-todo-text');
  while (block.firstChild) text.appendChild(block.firstChild);
  if (!text.textContent.trim() && !text.querySelector('font, span')) text.innerHTML = '';
  block.replaceWith(todo);
  return todo;
}

function firstTextNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return node;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  return walker.nextNode();
}

function lastTextNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return node;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let last = null;
  let current = walker.nextNode();
  while (current) {
    last = current;
    current = walker.nextNode();
  }
  return last;
}

function resolveTextPosition(node, offset) {
  if (node.nodeType === Node.TEXT_NODE) return { node, offset };
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const children = Array.from(node.childNodes);
  for (let index = offset; index < children.length; index += 1) {
    const text = firstTextNode(children[index]);
    if (text) return { node: text, offset: 0 };
  }
  for (let index = Math.min(offset, children.length) - 1; index >= 0; index -= 1) {
    const text = lastTextNode(children[index]);
    if (text) return { node: text, offset: text.data.length };
  }
  return null;
}

function convertCaretLineToTodo() {
  const range = currentEditorRange();
  if (!range) return false;

  let node = range.startContainer;
  let offset = range.startOffset;
  if (node.nodeType !== Node.TEXT_NODE) {
    const position = resolveTextPosition(node, offset);
    if (position) {
      node = position.node;
      offset = position.offset;
    }
  }

  const { todo: activeTodo, block } = nearestLineBlock(node);
  if (activeTodo) return false;

  if (node.nodeType === Node.TEXT_NODE && node.data.includes('\n')) {
    const result = wrapTextLineInTodo(node, offset);
    if (!result) return false;
    finishInlineTodoConversion(result.todo);
    return true;
  }

  if (block) {
    const todo = wrapBlockInTodo(block);
    if (!todo) return false;
    finishInlineTodoConversion(todo);
    return true;
  }

  if (node.nodeType === Node.TEXT_NODE) {
    const todo = wrapWholeTextNodeInTodo(node);
    if (!todo) return false;
    finishInlineTodoConversion(todo);
    return true;
  }

  const todo = createInlineTodoBlock();
  range.insertNode(todo);
  finishInlineTodoConversion(todo);
  return true;
}

function insertInlineTodo() {
  const note = getActiveNote();
  if (!note) return;
  beginEditorMutation();

  if (convertCaretLineToTodo()) {
    commitEditorAction();
    return;
  }

  const block = createInlineTodoBlock();
  const activeTodo = inlineTodoFromSelection();

  let anchor = activeTodo;
  if (!anchor && savedEditorRange) {
    let node = savedEditorRange.startContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    if (node && node.nodeType === Node.ELEMENT_NODE) {
      anchor = node.closest('.inline-todo, div, p, li, blockquote');
    }
    if (anchor === dom.bodyInput || !anchor || !dom.bodyInput.contains(anchor)) anchor = null;
  }

  if (anchor) {
    anchor.after(block);
  } else if (savedEditorRange) {
    const range = savedEditorRange.cloneRange();
    range.deleteContents();
    range.insertNode(block);
  } else {
    dom.bodyInput.appendChild(block);
  }

  normalizeInlineTodos();
  commitEditorAction();
  focusInlineTodo(block);
}

function toggleInlineTodo(block) {
  if (!block) return;
  beginEditorMutation();
  const isDone = block.classList.toggle('is-done');
  const checkbox = block.querySelector('.inline-checkbox');
  if (checkbox) checkbox.setAttribute('aria-checked', String(isDone));
  commitEditorAction();
}

function inlineTodoFromSelection() {
  let node = null;
  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0 && selection.anchorNode) {
    node = selection.anchorNode;
  } else if (savedEditorRange) {
    node = savedEditorRange.startContainer;
  }
  if (!node || !dom.bodyInput.contains(node)) return null;
  if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return null;
  const block = node.closest('.inline-todo');
  return block && dom.bodyInput.contains(block) ? block : null;
}

function editorLineFromRange(range) {
  if (!range) return null;
  let node = range.startContainer;
  if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.TEXT_NODE) return null;
  let element = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  while (element && element !== dom.bodyInput) {
    if (element.parentElement === dom.bodyInput &&
        (element.classList.contains(EDITOR_LINE_CLASS) || element.classList.contains('inline-todo'))) {
      return element;
    }
    element = element.parentElement;
  }
  return null;
}

function editorLineTarget(line) {
  if (!line) return null;
  return line.classList.contains('inline-todo')
    ? line.querySelector('.inline-todo-text')
    : line;
}

function focusLineStart(line) {
  const target = editorLineTarget(line);
  if (!target) return;
  dom.bodyInput.focus();
  const range = document.createRange();
  range.selectNodeContents(target);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  line.scrollIntoView({ block: 'nearest' });
}

function createEditorLine() {
  const line = document.createElement('div');
  line.className = EDITOR_LINE_CLASS;
  line.appendChild(document.createElement('br'));
  return line;
}

function caretBeforeText(range, target) {
  if (!range || !target) return false;
  const before = document.createRange();
  before.selectNodeContents(target);
  try {
    before.setEnd(range.startContainer, range.startOffset);
  } catch {
    return false;
  }
  return before.toString().replace(/\u200b/g, '') === '';
}

function cleanEditorLines() {
  for (const line of Array.from(dom.bodyInput.children)) {
    const target = editorLineTarget(line);
    if (!target) continue;
    const hasContent = String(target.textContent || '').trim() !== '' ||
      Boolean(target.querySelector('font, span, b, strong, i, em, u, s, strike'));
    const breaks = Array.from(target.querySelectorAll(':scope > br'));
    if (hasContent) {
      for (const br of breaks) br.remove();
    } else if (!breaks.length) {
      target.appendChild(document.createElement('br'));
    }
  }
}

function editorEnter() {
  cleanEditorLines();
  const range = currentEditorRange();
  const line = editorLineFromRange(range);
  if (!line) {
    const appended = createEditorLine();
    dom.bodyInput.appendChild(appended);
    focusLineStart(appended);
    return;
  }
  const isTodo = line.classList.contains('inline-todo');
  const target = editorLineTarget(line);
  if (!target) return;
  if (!target.contains(range.startContainer)) {
    const position = document.createRange();
    position.selectNodeContents(target);
    position.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(position);
  }
  const safeRange = window.getSelection().getRangeAt(0);
  const isEmpty = String(target.innerText || '').trim() === '' && !target.querySelector('font, span, b, strong, i, em, u, s, strike');

  if (isTodo && isEmpty) {
    const paragraph = createEditorLine();
    line.replaceWith(paragraph);
    focusLineStart(paragraph);
    return;
  }

  if (!isTodo && caretBeforeText(safeRange, target)) {
    const before = createEditorLine();
    line.parentNode.insertBefore(before, line);
    focusLineStart(before);
    return;
  }

  const after = document.createRange();
  after.selectNodeContents(target);
  try {
    after.setStart(safeRange.startContainer, safeRange.startOffset);
  } catch {
    after.selectNodeContents(target);
    after.collapse(false);
  }
  const fragment = after.extractContents();

  if (isTodo) {
    const next = createInlineTodoBlock();
    const nextText = next.querySelector('.inline-todo-text');
    if (fragmentText(fragment).length) nextText.appendChild(fragment);
    line.after(next);
    focusLineStart(next);
    return;
  }

  const next = createEditorLine();
  if (fragmentText(fragment).length) {
    next.replaceChildren(fragment);
  }
  line.after(next);
  focusLineStart(next);
}

function removeTodoCheckbox(line) {
  if (!line || !line.classList.contains('inline-todo')) return false;
  const target = line.querySelector('.inline-todo-text');
  if (!target) return false;
  const normal = createEditorLine();
  normal.replaceChildren();
  while (target.firstChild) normal.appendChild(target.firstChild);
  if (!normal.firstChild) normal.appendChild(document.createElement('br'));
  line.replaceWith(normal);
  focusLineStart(normal);
  return true;
}

function editorBackspace() {
  const range = currentEditorRange();
  const line = editorLineFromRange(range);
  if (!line || !range || !range.collapsed) return false;
  const target = editorLineTarget(line);
  if (!target || !caretBeforeText(range, target)) return false;
  const previous = line.previousElementSibling;
  const isEmpty = String(target.innerText || '').trim() === '' && !target.querySelector('font, span, b, strong, i, em, u, s, strike');

  if (line.classList.contains('inline-todo')) {
    if (isEmpty && previous) {
      line.remove();
      placeCaretAtEnd(previous);
      return true;
    }
    return removeTodoCheckbox(line);
  }

  if (!previous) return false;

  if (isEmpty) {
    line.remove();
    placeCaretAtEnd(previous);
    return true;
  }

  if (previous.classList.contains('inline-todo')) {
    return true;
  }

  const previousTarget = editorLineTarget(previous);
  const caret = document.createRange();
  caret.selectNodeContents(previousTarget);
  caret.collapse(false);
  while (line.firstChild) previousTarget.appendChild(line.firstChild);
  if (!previousTarget.firstChild) previousTarget.appendChild(document.createElement('br'));
  line.remove();
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(caret);
  return true;
}

function editorDelete() {
  const range = currentEditorRange();
  const line = editorLineFromRange(range);
  if (!line || !range || !range.collapsed) return false;
  const target = editorLineTarget(line);
  if (!target) return false;
  const after = document.createRange();
  after.selectNodeContents(target);
  try {
    after.setStart(range.startContainer, range.startOffset);
  } catch {
    return false;
  }
  after.collapse(true);
  if (after.toString().length) return false;
  const next = line.nextElementSibling;
  if (!next) return false;
  if (line.classList.contains('inline-todo') || next.classList.contains('inline-todo')) return true;
  const nextTarget = editorLineTarget(next);
  while (nextTarget.firstChild) target.appendChild(nextTarget.firstChild);
  if (!target.firstChild) target.appendChild(document.createElement('br'));
  next.remove();
  return true;
}

function insertPlainTextAtSelection(text) {
  const normalized = String(text || '').replace(/\r\n?/g, '\n');
  if (!normalized) return;
  const parts = normalized.split('\n');
  document.execCommand('insertText', false, parts[0]);
  for (let i = 1; i < parts.length; i += 1) {
    editorEnter();
    document.execCommand('insertText', false, parts[i]);
  }
  cleanEditorLines();
  handleEditorInput();
}

function inlineTodoKeydown(event) {
  if (event.isComposing) return;
  const modifier = event.metaKey || event.ctrlKey;
  if (modifier && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) redoEditor();
    else undoEditor();
    return;
  }
  if (modifier && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    redoEditor();
    return;
  }

  const checkbox = event.target.closest && event.target.closest('.inline-checkbox');
  if (checkbox) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleInlineTodo(checkbox.closest('.inline-todo'));
    }
    return;
  }

  if (event.key === 'Enter' && !modifier && !event.altKey) {
    event.preventDefault();
    beginEditorMutation();
    editorEnter();
    commitEditorAction();
    return;
  }

  if (event.key === 'Backspace' && !modifier && !event.altKey) {
    if (editorBackspace()) {
      event.preventDefault();
      beginEditorMutation();
      commitEditorAction();
    }
    return;
  }

  if (event.key === 'Delete' && !modifier && !event.altKey) {
    if (editorDelete()) {
      event.preventDefault();
      beginEditorMutation();
      commitEditorAction();
    }
  }
}

function syncEditorFromDom() {
  const note = getActiveNote();
  if (!note) return;
  const lineElements = Array.from(dom.bodyInput.children).filter(
    (child) => child.classList.contains(EDITOR_LINE_CLASS) || child.classList.contains('inline-todo')
  );
  const text = lineElements
    .map((line) => {
      const target = editorLineTarget(line);
      return target ? String(target.innerText || '').replace(/\u00a0/g, ' ').replace(/\n/g, '') : '';
    })
    .join('\n')
    .replace(/\n+$/, '');
  const empty = text.trim() === '' && !dom.bodyInput.querySelector('font, span, b, strong, i, em, u, s, strike');
  if (empty) {
    note.body = '';
    note.bodyHtml = '';
    if (!dom.bodyInput.children.length) {
      const line = document.createElement('div');
      line.className = EDITOR_LINE_CLASS;
      line.appendChild(document.createElement('br'));
      dom.bodyInput.appendChild(line);
    }
  } else {
    note.body = text.slice(0, 120000);
    note.bodyHtml = sanitizeEditorHtml(dom.bodyInput.innerHTML);
  }
  updateEditorEmptyState();
  touchActiveNote();
  updateCharCount();
  scheduleSave();
}

function updateUndoButtons() {
  if (!dom.undoBtn || !dom.redoBtn) return;
  dom.undoBtn.disabled = history.past.length === 0;
  dom.redoBtn.disabled = history.future.length === 0;
}

function resetEditorHistory(note) {
  history.noteId = note ? note.id : null;
  history.past = [];
  history.future = [];
  history.lastHtml = dom.bodyInput.innerHTML;
  history.lastAt = Date.now();
  history.applying = false;
  history.mutating = false;
  history.ignoreInputUntil = 0;
  updateUndoButtons();
}

function beginEditorMutation() {
  history.mutating = true;
}

function commitEditorAction() {
  if (!history.mutating) return;
  const note = getActiveNote();
  if (!note) {
    history.mutating = false;
    return;
  }
  const before = history.lastHtml;
  const after = dom.bodyInput.innerHTML;
  if (before !== after && before) {
    history.past.push(before);
    if (history.past.length > HISTORY_LIMIT) history.past.shift();
    history.future = [];
  }
  history.lastHtml = after;
  history.lastAt = Date.now();
  history.mutating = false;
  syncEditorFromDom();
  updateUndoButtons();
}

function handleEditorInput() {
  if (history.applying) return;
  const note = getActiveNote();
  if (!note) return;
  if (history.noteId !== note.id) resetEditorHistory(note);
  const after = dom.bodyInput.innerHTML;
  const now = Date.now();
  if (history.lastHtml && after !== history.lastHtml) {
    if (now - history.lastAt > HISTORY_COALESCE_MS || history.past.length === 0) {
      history.past.push(history.lastHtml);
      if (history.past.length > HISTORY_LIMIT) history.past.shift();
      history.future = [];
    }
    history.lastHtml = after;
    history.lastAt = now;
  }
  cleanEditorLines();
  syncEditorFromDom();
  updateUndoButtons();
}

function applyEditorHistory(direction) {
  const note = getActiveNote();
  if (!note || history.noteId !== note.id) return;
  const source = direction === 'undo' ? history.past : history.future;
  if (!source.length) return;
  const current = dom.bodyInput.innerHTML;
  const html = source.pop();
  if (direction === 'undo') history.future.push(current);
  else history.past.push(current);
  if (history.future.length > HISTORY_LIMIT) history.future.shift();
  if (history.past.length > HISTORY_LIMIT) history.past.shift();
  history.applying = true;
  dom.bodyInput.innerHTML = html;
  normalizeInlineTodos();
  history.applying = false;
  history.lastHtml = dom.bodyInput.innerHTML;
  history.lastAt = Date.now();
  savedEditorRange = null;
  cleanEditorLines();
  syncEditorFromDom();
  updateUndoButtons();
  dom.bodyInput.focus();
  placeCaretAtEnd(dom.bodyInput);
}

function undoEditor() {
  applyEditorHistory('undo');
}

function redoEditor() {
  applyEditorHistory('redo');
}

function checklistStats(note) {
  const items = (note && note.checklist) || [];
  return {
    total: items.length,
    done: items.filter((item) => item.done).length,
  };
}

function updateChecklistCount() {
  const note = getActiveNote();
  const { total, done } = checklistStats(note);
  dom.checklistCount.textContent = `${done}/${total}`;
}

function commitChecklistChange() {
  const note = getActiveNote();
  if (!note) return;
  touchActiveNote();
  updateChecklistCount();
  scheduleSave();
}

function focusChecklistItem(id) {
  requestAnimationFrame(() => {
    const row = dom.checklistItems.querySelector(`[data-task-id="${CSS.escape(id)}"]`);
    const input = row && row.querySelector('.task-text');
    if (input) {
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }
  });
}

function renderChecklist() {
  const note = getActiveNote();
  if (!note) return;
  const items = note.checklist || [];
  dom.checklistPanel.hidden = items.length === 0;
  updateChecklistCount();
  dom.checklistItems.replaceChildren();
  dom.checklistItems.scrollTop = 0;

  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'checklist-item';
    row.dataset.taskId = item.id;
    row.classList.toggle('is-done', item.done);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task-checkbox';
    checkbox.checked = item.done;
    checkbox.setAttribute('aria-label', `待办：${item.text || '未命名'}`);
    checkbox.addEventListener('change', () => {
      item.done = checkbox.checked;
      row.classList.toggle('is-done', item.done);
      commitChecklistChange();
    });

    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'task-text';
    text.value = item.text;
    text.placeholder = '待办事项';
    text.maxLength = 500;
    text.setAttribute('aria-label', '待办内容');
    text.addEventListener('input', () => {
      item.text = text.value.slice(0, 500);
      commitChecklistChange();
    });
    text.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addChecklistItem({ afterId: item.id, focus: true });
      } else if (
        event.key === 'Backspace' &&
        text.value === '' &&
        text.selectionStart === 0 &&
        text.selectionEnd === 0
      ) {
        event.preventDefault();
        removeChecklistItem(item.id);
      }
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'task-remove';
    remove.title = '删除待办';
    remove.setAttribute('aria-label', `删除待办：${item.text || '未命名'}`);
    remove.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-close"></use></svg>';
    remove.addEventListener('click', () => removeChecklistItem(item.id));

    row.append(checkbox, text, remove);
    dom.checklistItems.appendChild(row);
  });
}

function addChecklistItem({ afterId = null, focus = true } = {}) {
  const note = getActiveNote();
  if (!note) return;
  note.checklist = note.checklist || [];
  if (note.checklist.length >= MAX_CHECKLIST) {
    showToast(`每张便签最多添加 ${MAX_CHECKLIST} 条待办`, 2600);
    return;
  }
  const item = { id: uid(), text: '', done: false };
  if (afterId) {
    const index = note.checklist.findIndex((entry) => entry.id === afterId);
    if (index >= 0) note.checklist.splice(index + 1, 0, item);
    else note.checklist.push(item);
  } else {
    note.checklist.push(item);
  }
  touchActiveNote();
  renderChecklist();
  scheduleSave();
  if (focus) focusChecklistItem(item.id);
}

function removeChecklistItem(id) {
  const note = getActiveNote();
  if (!note) return;
  const index = (note.checklist || []).findIndex((item) => item.id === id);
  if (index < 0) return;
  const nextFocus =
    (note.checklist[index - 1] && note.checklist[index - 1].id) ||
    (note.checklist[index + 1] && note.checklist[index + 1].id) ||
    null;
  note.checklist.splice(index, 1);
  touchActiveNote();
  renderChecklist();
  scheduleSave();
  if (nextFocus) focusChecklistItem(nextFocus);
  else dom.bodyInput.focus();
}

function applySortOrder(mode, { notify = false, persist = true } = {}) {
  const validModes = new Set(['manual', 'updated', 'created', 'title']);
  sortMode = validModes.has(mode) ? mode : 'manual';
  if (persist) window.localStorage.setItem(SORT_STORAGE_KEY, sortMode);
  if (dom.sortSelect) dom.sortSelect.value = sortMode;

  if (sortMode !== 'manual') {
    const sorted = [...state.notes].sort((a, b) => {
      if (sortMode === 'updated') {
        const delta = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
        return delta || a.title.localeCompare(b.title, 'zh-Hans-CN');
      }
      if (sortMode === 'created') {
        const delta = Date.parse(b.createdAt) - Date.parse(a.createdAt);
        return delta || a.title.localeCompare(b.title, 'zh-Hans-CN');
      }
      const aTitle = a.title.trim() || '无标题便签';
      const bTitle = b.title.trim() || '无标题便签';
      return aTitle.localeCompare(bTitle, 'zh-Hans-CN');
    });
    state.notes = sorted;
    updateRail();
    updateLayers(getActiveNote());
  }

  if (overviewOpen) renderOverview();
  if (notify) {
    const labels = { updated: '最近编辑', created: '创建时间', title: '标题', manual: '叠放顺序' };
    showToast(`已按「${labels[sortMode]}」排序`, 1800);
  }
}

function updateSwatches(activeColor) {
  for (const button of dom.swatches.querySelectorAll('.swatch')) {
    button.setAttribute('aria-checked', String(button.dataset.swatch === activeColor));
  }
}

function attachmentUrl(file) {
  return `sticky-media://files/${file}`;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function updateAttachmentViewButtons() {
  for (const button of dom.attachmentView.querySelectorAll('.view-choice')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === attachmentView));
  }
  dom.attachmentGallery.dataset.view = attachmentView;
}

function setAttachmentView(view, { persist = true } = {}) {
  if (view !== 'thumb' && view !== 'full') return;
  attachmentView = view;
  if (persist) window.localStorage.setItem('sticky.attachmentView', view);
  updateAttachmentViewButtons();
}

function renderAttachments() {
  const note = getActiveNote();
  const attachments = (note && note.attachments) || [];
  dom.attachmentPanel.hidden = attachments.length === 0;
  dom.attachmentCount.textContent = String(attachments.length);
  updateAttachmentViewButtons();
  dom.attachmentGallery.replaceChildren();

  if (attachments.length === 0) {
    if (lightboxOpen) closeLightbox({ restoreFocus: false });
    return;
  }

  attachments.forEach((attachment, index) => {
    const item = document.createElement('div');
    item.className = 'attachment-item';
    item.dataset.attachmentId = attachment.id;

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'attachment-open';
    open.title = '查看原图';
    open.setAttribute('aria-label', `查看图片：${attachment.name}`);

    const image = document.createElement('img');
    image.alt = attachment.name;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = attachmentUrl(attachment.file);
    image.addEventListener('error', () => {
      image.remove();
      const missing = document.createElement('span');
      missing.className = 'attachment-missing';
      missing.textContent = '图片不可用';
      open.appendChild(missing);
    });
    open.appendChild(image);
    open.addEventListener('click', () => openLightbox(index));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'attachment-remove';
    remove.title = '从便签移除';
    remove.setAttribute('aria-label', `从便签移除图片：${attachment.name}`);
    remove.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-close"></use></svg>';
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      openAttachmentConfirm(attachment.id);
    });

    item.append(open, remove);
    if (attachment.kind === 'screenshot') {
      const badge = document.createElement('span');
      badge.className = 'attachment-badge';
      badge.textContent = '截图';
      item.appendChild(badge);
    }
    dom.attachmentGallery.appendChild(item);
  });
}

function openLightbox(index) {
  const note = getActiveNote();
  const attachments = (note && note.attachments) || [];
  if (!attachments.length) return;
  closeMenu();
  closeFormatPopover();
  lightboxOpen = true;
  lightboxIndex = Math.max(0, Math.min(index, attachments.length - 1));
  previousLightboxFocus = document.activeElement;
  dom.lightbox.hidden = false;
  renderLightbox();
  requestAnimationFrame(() => dom.lightboxClose.focus());
}

function renderLightbox() {
  const note = getActiveNote();
  const attachments = (note && note.attachments) || [];
  if (attachments.length === 0) {
    closeLightbox({ restoreFocus: false });
    return;
  }
  lightboxIndex = Math.max(0, Math.min(lightboxIndex, attachments.length - 1));
  const attachment = attachments[lightboxIndex];

  dom.lightboxName.textContent = attachment.name;
  const kindLabel = attachment.kind === 'screenshot' ? '桌面截图' : '上传图片';
  const dimensions =
    attachment.width && attachment.height ? `${attachment.width} × ${attachment.height}` : '';
  const sizeLabel = formatFileSize(attachment.size);
  dom.lightboxMeta.textContent = [kindLabel, dimensions, sizeLabel].filter(Boolean).join(' · ');
  dom.lightboxCounter.textContent = `${lightboxIndex + 1} / ${attachments.length}`;
  dom.lightboxPrev.disabled = attachments.length < 2;
  dom.lightboxNext.disabled = attachments.length < 2;

  dom.lightboxImage.classList.remove('is-loaded', 'is-error');
  dom.lightboxImageWrap.classList.remove('is-error');
  dom.lightboxImage.onload = () => dom.lightboxImage.classList.add('is-loaded');
  dom.lightboxImage.onerror = () => {
    dom.lightboxImage.classList.add('is-error');
    dom.lightboxImageWrap.classList.add('is-error');
  };
  dom.lightboxImage.src = attachmentUrl(attachment.file);
  dom.lightboxImage.alt = attachment.name;
}

function closeLightbox({ restoreFocus = true } = {}) {
  if (!lightboxOpen) return;
  lightboxOpen = false;
  dom.lightbox.hidden = true;
  dom.lightboxImage.onload = null;
  dom.lightboxImage.onerror = null;
  dom.lightboxImage.src = '';
  if (
    restoreFocus &&
    previousLightboxFocus &&
    previousLightboxFocus.isConnected &&
    typeof previousLightboxFocus.focus === 'function'
  ) {
    previousLightboxFocus.focus();
  }
  previousLightboxFocus = null;
}

function moveLightbox(delta) {
  const note = getActiveNote();
  const attachments = (note && note.attachments) || [];
  if (!lightboxOpen || attachments.length < 2) return;
  lightboxIndex = (lightboxIndex + delta + attachments.length) % attachments.length;
  renderLightbox();
}

function addAttachments(records, { source = 'upload', silent = false } = {}) {
  const note = getActiveNote();
  const incoming = normalizeAttachments(records);
  if (!note || incoming.length === 0) return 0;

  note.attachments = note.attachments || [];
  const available = MAX_ATTACHMENTS - note.attachments.length;
  if (available <= 0) {
    window.sticky.deleteAttachments(incoming.map((item) => item.file)).catch(() => undefined);
    if (!silent) showToast(`每张便签最多放 ${MAX_ATTACHMENTS} 张图片`, 3200);
    return 0;
  }

  const added = incoming.slice(0, available);
  const overflow = incoming.slice(available);
  if (overflow.length > 0) {
    window.sticky.deleteAttachments(overflow.map((item) => item.file)).catch(() => undefined);
  }
  note.attachments.push(...added);
  note.updatedAt = new Date().toISOString();
  dom.noteDate.textContent = formatNoteDay(note.updatedAt);
  renderAttachments();
  enqueueSave({ quiet: true });

  if (!silent) {
    if (added.length < incoming.length) {
      showToast(`已添加 ${added.length} 张，达到 ${MAX_ATTACHMENTS} 张上限`, 3200);
    } else {
      showToast(source === 'screenshot' ? '已添加桌面截图' : `已添加 ${added.length} 张图片`);
    }
  }

  requestAnimationFrame(() => {
    dom.attachmentGallery.scrollLeft = dom.attachmentGallery.scrollWidth;
  });
  return added.length;
}

async function pickImages() {
  if (attachmentBusy) return;
  const note = getActiveNote();
  if (!note) return;
  if ((note.attachments || []).length >= MAX_ATTACHMENTS) {
    showToast(`每张便签最多放 ${MAX_ATTACHMENTS} 张图片`, 3000);
    return;
  }

  attachmentBusy = true;
  dom.attachBtn.disabled = true;
  dom.attachBtn.classList.add('is-busy');
  try {
    const result = await window.sticky.pickImages();
    if (!result || !result.ok) {
      showToast((result && result.error) || '添加图片失败，请稍后再试', 3600);
      return;
    }
    const added = addAttachments(result.attachments || [], { source: 'upload', silent: true });
    if (added > 0 && result.skipped && result.skipped.length > 0) {
      showToast(`已添加 ${added} 张，${result.skipped.length} 张未能添加`, 3600);
    } else if (added > 0) {
      showToast(`已添加 ${added} 张图片`);
    } else if (result.skipped && result.skipped.length > 0) {
      showToast(result.skipped[0], 4200);
    }
  } catch {
    showToast('添加图片失败，请稍后再试', 3600);
  } finally {
    attachmentBusy = false;
    dom.attachBtn.disabled = false;
    dom.attachBtn.classList.remove('is-busy');
  }
}

async function captureDesktop() {
  if (attachmentBusy) return;
  const note = getActiveNote();
  if (!note) return;
  if ((note.attachments || []).length >= MAX_ATTACHMENTS) {
    showToast(`每张便签最多放 ${MAX_ATTACHMENTS} 张图片`, 3000);
    return;
  }

  attachmentBusy = true;
  dom.screenshotBtn.disabled = true;
  dom.screenshotBtn.classList.add('is-busy');
  try {
    const result = await window.sticky.captureScreen();
    if (result && result.ok && result.attachment) {
      addAttachments([result.attachment], { source: 'screenshot' });
    } else {
      showToast((result && result.message) || '无法截取桌面，请稍后再试', 4400);
    }
  } catch {
    showToast('无法截取桌面，请稍后再试', 3600);
  } finally {
    attachmentBusy = false;
    dom.screenshotBtn.disabled = false;
    dom.screenshotBtn.classList.remove('is-busy');
  }
}

function updateLayers(note) {
  const list = visibleNotes();
  if (!note || list.length < 2) {
    dom.layerMid.style.visibility = 'hidden';
    dom.layerBack.style.visibility = 'hidden';
    return;
  }
  const index = list.findIndex((item) => item.id === note.id);
  const midNote = list[(index + 1) % list.length];
  dom.layerMid.style.visibility = 'visible';
  dom.layerMid.style.setProperty('--layer-color', COLORS[midNote.color].paper);

  if (list.length > 2) {
    const backNote = list[(index + 2) % list.length];
    dom.layerBack.style.visibility = 'visible';
    dom.layerBack.style.setProperty('--layer-color', COLORS[backNote.color].paper);
  } else {
    dom.layerBack.style.visibility = 'hidden';
  }
}

function updateRail() {
  const list = visibleNotes();
  const count = list.length;
  const index = list.findIndex((note) => note.id === state.activeId);
  dom.stackCount.textContent = String(count);
  dom.stackIndex.textContent = count ? `${index + 1} / ${count}` : '0 / 0';
  dom.stackSub.textContent =
    count === 0 ? '这个板块还没有便签' : count === 1 ? '单张便签 · 点按查看' : '叠放中 · 点按查看全部';
  dom.prevBtn.disabled = count < 2;
  dom.nextBtn.disabled = count < 2;

  const active = getActiveNote();
  if (active && count > 0) {
    dom.stackBtn.title = `查看全部 ${count} 张便签（⌘O）`;
    dom.stackBtn.setAttribute('aria-label', `查看全部 ${count} 张便签，当前第 ${index + 1} 张`);
  }
}

function animateCard(kind) {
  clearTimeout(switchAnimationTimer);
  dom.noteCard.classList.remove('enter-left', 'enter-right', 'enter-up');
  void dom.noteCard.offsetWidth;
  const className =
    kind === 'left' ? 'enter-left' : kind === 'right' ? 'enter-right' : kind === 'up' ? 'enter-up' : '';
  if (!className) return;
  dom.noteCard.classList.add(className);
  switchAnimationTimer = setTimeout(() => {
    dom.noteCard.classList.remove(className);
  }, 340);
}

function renderActive({ enter = 'none', focus = false } = {}) {
  renderBoardBar();
  if (visibleNotes().length === 0) {
    renderEmptyBoard();
    return;
  }
  const note = getActiveNote();
  if (!note) {
    renderEmptyBoard();
    return;
  }

  boardEmpty = false;
  dom.titleInput.disabled = false;
  dom.bodyInput.setAttribute('contenteditable', 'true');
  dom.noteCard.dataset.color = note.color;
  dom.titleInput.value = note.title;
  savedEditorRange = null;
  renderEditorBody(note);
  resetEditorHistory(note);
  dom.noteDate.textContent = formatNoteDay(note.updatedAt);
  document.title = note.title ? `${note.title} · 便签栈` : '便签栈';
  closeFormatPopover({ restoreFocus: false });

  updateCharCount();
  updateSwatches(note.color);
  renderChecklist();
  renderAttachments();
  updateLayers(note);
  updateRail();
  animateCard(enter);

  if (focus) {
    requestAnimationFrame(() => {
      if (!note.title) {
        dom.titleInput.focus();
      } else {
        dom.bodyInput.focus();
        placeCaretAtEnd(dom.bodyInput);
      }
    });
  } else if (document.activeElement === dom.titleInput || document.activeElement === dom.bodyInput) {
    dom.bodyInput.blur();
  }
}

function renderEmptyBoard() {
  boardEmpty = true;
  dom.noteCard.dataset.color = 'butter';
  dom.titleInput.value = '';
  dom.titleInput.disabled = true;
  dom.bodyInput.innerHTML = '';
  dom.bodyInput.setAttribute('contenteditable', 'false');
  dom.bodyInput.classList.remove('is-empty');
  dom.bodyInput.blur();
  dom.noteDate.textContent = '';
  document.title = '便签栈';
  dom.charCount.textContent = '0 字';
  updateSwatches('butter');
  dom.checklistPanel.hidden = true;
  dom.attachmentPanel.hidden = true;
  dom.layerMid.style.visibility = 'hidden';
  dom.layerBack.style.visibility = 'hidden';
  updateRail();
  closeFormatPopover({ restoreFocus: false });
}

function makeNewNote() {
  const index = getActiveIndex();
  const color = COLOR_KEYS[(Math.max(index, 0) + 1) % COLOR_KEYS.length];
  const now = new Date().toISOString();
  return {
    id: uid(),
    title: '',
    body: '',
    bodyHtml: '',
    color,
    checklist: [],
    attachments: [],
    boardId: boardIdForNewNote(),
    createdAt: now,
    updatedAt: now,
  };
}

function switchNote(id, { enter = 'right', focus = false, fromOverview = false } = {}) {
  if (!id || id === state.activeId || !state.notes.some((note) => note.id === id)) {
    if (fromOverview) closeOverview({ focusEditor: false });
    return;
  }
  flushSave();
  closeLightbox({ restoreFocus: false });
  state.activeId = id;
  renderActive({ enter, focus });
  enqueueSave({ quiet: true });
  closeMenu();
  if (fromOverview) closeOverview({ focusEditor: false });
}

function cycleNote(delta) {
  const list = visibleNotes();
  if (list.length < 2) return;
  flushSave();
  closeLightbox({ restoreFocus: false });
  const index = list.findIndex((note) => note.id === state.activeId);
  const next = list[(index + delta + list.length) % list.length];
  state.activeId = next.id;
  renderActive({ enter: delta > 0 ? 'right' : 'left' });
  enqueueSave({ quiet: true });
}

async function createNote({ fromOverview = false } = {}) {
  await flushSave();
  closeLightbox({ restoreFocus: false });
  const note = makeNewNote();
  state.notes.unshift(note);
  state.activeId = note.id;
  renderActive({ enter: 'up', focus: true });
  enqueueSave({ quiet: true });
  closeMenu();
  if (fromOverview) closeOverview({ focusEditor: false });
  if (state.notes.length === 1) toast('新建了一张空白便签');
}

function updatePinUI() {
  dom.pinBtn.setAttribute('aria-pressed', String(pinned));
  dom.pinBtn.title = pinned ? '取消窗口置顶' : '窗口置顶';
  dom.pinBtn.setAttribute('aria-label', pinned ? '取消窗口置顶' : '窗口置顶');
  dom.menuPinItem.setAttribute('aria-checked', String(pinned));
  dom.menuPinCheck.style.opacity = pinned ? '1' : '0';
}

async function setPinned(value, { announce = false } = {}) {
  pinned = Boolean(value);
  updatePinUI();
  try {
    const result = await window.sticky.setPinned(pinned);
    pinned = Boolean(result.alwaysOnTop);
  } catch {
    toast('无法修改窗口置顶状态');
  }
  updatePinUI();
  if (announce) toast(pinned ? '窗口已置顶' : '已取消窗口置顶');
}

function closeMenu({ restoreFocus = false } = {}) {
  if (!menuOpen) return;
  menuOpen = false;
  dom.menuPopover.hidden = true;
  dom.menuBtn.setAttribute('aria-expanded', 'false');
  if (restoreFocus) dom.menuBtn.focus();
}

function openMenu() {
  if (menuOpen) return;
  closeFormatPopover();
  closeOverview({ focusEditor: false });
  updatePinUI();
  menuOpen = true;
  dom.menuPopover.hidden = false;
  dom.menuBtn.setAttribute('aria-expanded', 'true');
}

function renderOverview() {
  const base = visibleNotes();
  const query = dom.searchInput.value.trim().toLowerCase();
  const filtered = query
    ? base.filter(
        (note) =>
          note.title.toLowerCase().includes(query) ||
          note.body.toLowerCase().includes(query) ||
          (note.checklist || []).some((item) => item.text.toLowerCase().includes(query)),
      )
    : base;

  dom.overviewCount.textContent = String(base.length);
  dom.overviewTitleText.textContent = boardFilter === BOARD_ALL ? '所有便签' : boardLabel(boardFilter);
  dom.overviewHint.textContent = query
    ? filtered.length > 0
      ? `找到 ${filtered.length} 张便签`
      : '没有匹配的便签'
    : '点击卡片即可切换';
  dom.noteGrid.replaceChildren();

  const newCard = document.createElement('button');
  newCard.type = 'button';
  newCard.className = 'overview-new-card';
  newCard.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-plus"></use></svg><span>新建便签</span>';
  newCard.addEventListener('click', () => createNote({ fromOverview: true }));
  dom.noteGrid.appendChild(newCard);

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const title = document.createElement('strong');
    title.textContent = '没有找到便签';
    const hint = document.createElement('span');
    hint.textContent = '换一个关键词试试，或者新建一张。';
    empty.append(title, hint);
    dom.noteGrid.appendChild(empty);
    return;
  }

  for (const note of filtered) {
    const card = document.createElement('article');
    card.className = 'overview-card';
    card.classList.toggle('is-current', note.id === state.activeId);
    card.dataset.noteId = note.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute(
      'aria-label',
      `${note.title || '无标题便签'}，${note.id === state.activeId ? '当前便签，' : ''}点击切换`,
    );
    card.style.setProperty('--card-color', COLORS[note.color].paper);

    const title = document.createElement('div');
    title.className = 'overview-card-title';
    title.textContent = note.title || '无标题便签';

    const body = document.createElement('div');
    body.className = 'overview-card-body';
    body.textContent = note.body.trim() ? note.body.trim().replace(/\s+/g, ' ') : '空白便签，等待落笔。';

    const foot = document.createElement('div');
    foot.className = 'overview-card-foot';
    if (note.id === state.activeId) {
      const dot = document.createElement('span');
      dot.className = 'current-dot';
      dot.setAttribute('aria-hidden', 'true');
      foot.appendChild(dot);
      const current = document.createElement('span');
      current.textContent = '当前 · ';
      foot.appendChild(current);
    }
    const date = document.createElement('span');
    const imageCount = (note.attachments || []).length;
    const checklist = note.checklist || [];
    const doneCount = checklist.filter((item) => item.done).length;
    const parts = [];
    if (boardFilter === BOARD_ALL && note.boardId) {
      const boardName = boardLabel(note.boardId);
      if (boardName) parts.push(boardName);
    }
    if (checklist.length) parts.push(`${doneCount}/${checklist.length} 待办`);
    if (imageCount) parts.push(`${imageCount} 图`);
    parts.push(formatRelative(note.updatedAt));
    date.textContent = parts.join(' · ');
    foot.appendChild(date);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'card-delete';
    del.title = '删除这张便签';
    del.setAttribute('aria-label', `删除${note.title || '无标题便签'}`);
    del.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-trash"></use></svg>';
    del.addEventListener('click', (event) => {
      event.stopPropagation();
      openConfirm(note.id);
    });

    const open = () => switchNote(note.id, { enter: 'up', focus: true, fromOverview: true });
    card.addEventListener('click', open);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });

    card.append(title, body, foot, del);
    dom.noteGrid.appendChild(card);
  }
}

function renderBoardBar() {
  const tabs = [{ id: BOARD_ALL, label: '全部', isBoard: false }, { id: BOARD_NONE, label: '未分类', isBoard: false }];
  for (const board of state.boards) {
    tabs.push({ id: board.id, label: board.name, isBoard: true, color: board.color });
  }
  dom.boardTabs.replaceChildren();
  for (const tab of tabs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'board-tab';
    button.dataset.boardId = tab.id;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(boardFilter === tab.id));
    if (boardFilter === tab.id) button.classList.add('is-active');
    if (tab.isBoard) {
      const dot = document.createElement('span');
      dot.className = 'board-dot';
      dot.style.setProperty('--dot-color', COLORS[tab.color].paper);
      dot.setAttribute('aria-hidden', 'true');
      button.appendChild(dot);
    }
    const label = document.createElement('span');
    label.className = 'board-tab-label';
    label.textContent = tab.label;
    button.appendChild(label);
    button.addEventListener('click', () => setBoardFilter(tab.id));
    if (tab.isBoard) {
      button.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        openBoardMenu(tab.id, button);
      });
    }
    dom.boardTabs.appendChild(button);
  }
}

function setBoardFilter(filter, { persist = true } = {}) {
  if (
    filter !== BOARD_ALL &&
    filter !== BOARD_NONE &&
    !state.boards.some((board) => board.id === filter)
  ) {
    filter = BOARD_ALL;
  }
  if (filter === boardFilter) return;
  flushSave();
  boardFilter = filter;
  if (persist) window.localStorage.setItem(BOARD_FILTER_STORAGE_KEY, boardFilter);
  ensureActiveInBoard();
  closeBoardMenu();
  closeBoardPicker();
  renderActive({ enter: 'up' });
  if (overviewOpen) renderOverview();
  syncBoardSelect();
  enqueueSave({ quiet: true });
}

function syncBoardSelect() {
  if (!dom.boardSelect) return;
  dom.boardSelect.replaceChildren();
  const options = [{ value: BOARD_ALL, label: '所有便签' }, { value: BOARD_NONE, label: '未分类' }];
  for (const board of state.boards) options.push({ value: board.id, label: board.name });
  for (const option of options) {
    const el = document.createElement('option');
    el.value = option.value;
    el.textContent = option.label;
    dom.boardSelect.appendChild(el);
  }
  dom.boardSelect.value = boardFilter;
}

function openBoardModal(mode, boardId = null) {
  closeBoardMenu();
  boardModalMode = mode;
  boardModalTargetId = boardId;
  boardModalColor = boardId
    ? (state.boards.find((board) => board.id === boardId) || {}).color || 'butter'
    : nextBoardColor();
  const board = boardId ? state.boards.find((item) => item.id === boardId) : null;
  dom.boardModalTitle.textContent = mode === 'rename' ? '编辑板块' : '新建板块';
  dom.boardNameInput.value = mode === 'rename' && board ? board.name : '';
  renderBoardColorRow();
  dom.boardModal.hidden = false;
  requestAnimationFrame(() => {
    dom.boardNameInput.focus();
    dom.boardNameInput.select();
  });
}

function renderBoardColorRow() {
  dom.boardColorRow.replaceChildren();
  for (const color of COLOR_KEYS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'board-color-swatch';
    button.dataset.color = color;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(boardModalColor === color));
    button.style.setProperty('--swatch-color', COLORS[color].paper);
    if (boardModalColor === color) button.classList.add('is-active');
    button.addEventListener('click', () => {
      boardModalColor = color;
      renderBoardColorRow();
    });
    dom.boardColorRow.appendChild(button);
  }
}

function closeBoardModal() {
  dom.boardModal.hidden = true;
  boardModalTargetId = null;
}

async function confirmBoardModal() {
  const name = dom.boardNameInput.value.trim();
  if (!name) {
    showToast('请输入板块名称');
    dom.boardNameInput.focus();
    return;
  }
  if (boardModalMode === 'create') {
    if (state.boards.length >= MAX_BOARDS) {
      showToast('板块数量已达上限');
      return;
    }
    const board = {
      id: uid(),
      name: name.slice(0, MAX_BOARD_NAME),
      color: boardModalColor,
      order: state.boards.length,
      createdAt: new Date().toISOString(),
    };
    state.boards.push(board);
    closeBoardModal();
    setBoardFilter(board.id);
    await createNote();
    showToast(`已新建板块「${board.name}」`);
  } else {
    const board = state.boards.find((item) => item.id === boardModalTargetId);
    if (!board) {
      closeBoardModal();
      return;
    }
    board.name = name.slice(0, MAX_BOARD_NAME);
    board.color = boardModalColor;
    closeBoardModal();
    renderBoardBar();
    syncBoardSelect();
    if (overviewOpen) renderOverview();
    enqueueSave({ quiet: true });
    showToast('板块已更新');
  }
}

function openBoardMenu(boardId, anchor) {
  boardMenuTargetId = boardId;
  closeBoardPicker();
  const rect = anchor.getBoundingClientRect();
  dom.boardMenu.hidden = false;
  dom.boardMenu.style.top = `${Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 140))}px`;
  dom.boardMenu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 160))}px`;
}

function closeBoardMenu() {
  dom.boardMenu.hidden = true;
  boardMenuTargetId = null;
}

function handleBoardMenuAction(action) {
  const boardId = boardMenuTargetId;
  closeBoardMenu();
  if (!state.boards.some((board) => board.id === boardId)) return;
  if (action === 'delete') {
    openBoardDeleteConfirm(boardId);
  } else {
    openBoardModal('rename', boardId);
  }
}

function openBoardDeleteConfirm(boardId) {
  const board = state.boards.find((item) => item.id === boardId);
  if (!board) return;
  confirmKind = 'board';
  confirmTargetId = boardId;
  confirmAttachmentId = null;
  previousFocus = document.activeElement;
  dom.confirmTitle.textContent = '删除这个板块？';
  dom.confirmText.textContent = `「${board.name}」中的便签不会被删除，将移动到「未分类」。`;
  dom.confirmDelete.textContent = '删除';
  dom.confirmModal.hidden = false;
  requestAnimationFrame(() => dom.confirmCancel.focus());
}

function deleteBoardConfirmed() {
  const boardId = confirmTargetId;
  const index = state.boards.findIndex((board) => board.id === boardId);
  if (index < 0) {
    closeConfirm();
    return;
  }
  for (const note of state.notes) {
    if (note.boardId === boardId) note.boardId = null;
  }
  state.boards.splice(index, 1);
  if (boardFilter === boardId) {
    boardFilter = BOARD_NONE;
    window.localStorage.setItem(BOARD_FILTER_STORAGE_KEY, boardFilter);
  }
  closeConfirm({ restoreFocus: false });
  ensureActiveInBoard();
  renderActive({ enter: 'up' });
  syncBoardSelect();
  if (overviewOpen) renderOverview();
  enqueueSave({ quiet: true });
  showToast('板块已删除，便签已移入未分类');
}

function openBoardPicker() {
  if (boardEmpty) {
    showToast('当前没有可移动的便签');
    return;
  }
  closeBoardMenu();
  renderBoardPicker();
  boardPickerOpen = true;
  dom.boardPicker.hidden = false;
  dom.boardPicker.style.top = '64px';
  dom.boardPicker.style.left = `${Math.max(8, (window.innerWidth - 230) / 2)}px`;
}

function renderBoardPicker() {
  dom.boardPickerList.replaceChildren();
  const entries = [{ id: BOARD_NONE, label: '未分类', isBoard: false }];
  for (const board of state.boards) {
    entries.push({ id: board.id, label: board.name, isBoard: true, color: board.color });
  }
  for (const entry of entries) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'board-picker-item';
    button.dataset.boardId = entry.id;
    if (entry.isBoard) {
      const dot = document.createElement('span');
      dot.className = 'board-dot';
      dot.style.setProperty('--dot-color', COLORS[entry.color].paper);
      button.appendChild(dot);
    }
    const label = document.createElement('span');
    label.textContent = entry.label;
    button.appendChild(label);
    dom.boardPickerList.appendChild(button);
  }
}

function moveActiveNoteToBoard(boardId) {
  const note = getActiveNote();
  if (!note || boardEmpty) {
    closeBoardPicker();
    return;
  }
  note.boardId = boardId === BOARD_NONE ? null : boardId;
  closeBoardPicker();
  if (boardFilter !== BOARD_ALL) {
    ensureActiveInBoard();
    renderActive({ enter: 'up' });
  } else {
    renderBoardBar();
  }
  if (overviewOpen) renderOverview();
  enqueueSave({ quiet: true });
  showToast(boardId === BOARD_NONE ? '已移动到未分类' : `已移动到「${boardLabel(boardId)}」`);
}

function closeBoardPicker() {
  boardPickerOpen = false;
  dom.boardPicker.hidden = true;
}

function openOverview({ focusSearch = true } = {}) {
  closeLightbox({ restoreFocus: false });
  closeFormatPopover();
  if (sortMode !== 'manual') applySortOrder(sortMode, { persist: false });
  dom.sortSelect.value = sortMode;
  if (overviewOpen) {
    if (focusSearch) dom.searchInput.focus();
    return;
  }
  closeMenu();
  overviewOpen = true;
  dom.overview.hidden = false;
  renderOverview();
  if (focusSearch) {
    requestAnimationFrame(() => {
      dom.searchInput.focus();
      dom.searchInput.select();
    });
  }
}

function closeOverview({ focusEditor = true } = {}) {
  if (!overviewOpen) return;
  overviewOpen = false;
  dom.overview.hidden = true;
  dom.searchInput.value = '';
  if (focusEditor) {
    requestAnimationFrame(() => {
      const note = getActiveNote();
      if (!note) return;
      if (!note.title) dom.titleInput.focus();
      else dom.bodyInput.focus();
    });
  }
}

function openConfirm(noteId) {
  const note = state.notes.find((item) => item.id === noteId);
  if (!note) return;
  confirmKind = 'note';
  confirmTargetId = noteId;
  confirmAttachmentId = null;
  previousFocus = document.activeElement;
  dom.confirmTitle.textContent = '删除这张便签？';
  dom.confirmText.textContent = `「${note.title || '无标题便签'}」删除后无法恢复${(note.attachments || []).length ? '，便签中的图片也会一起移除' : ''}。`;
  dom.confirmDelete.textContent = '删除';
  dom.confirmModal.hidden = false;
  requestAnimationFrame(() => dom.confirmCancel.focus());
}

function openAttachmentConfirm(attachmentId) {
  const note = getActiveNote();
  const attachment = note && (note.attachments || []).find((item) => item.id === attachmentId);
  if (!note || !attachment) return;
  confirmKind = 'attachment';
  confirmTargetId = note.id;
  confirmAttachmentId = attachmentId;
  previousFocus = document.activeElement;
  dom.confirmTitle.textContent = '移除这张图片？';
  dom.confirmText.textContent = `「${attachment.name}」将从便签中移除，图片文件也会删除。`;
  dom.confirmDelete.textContent = '移除';
  dom.confirmModal.hidden = false;
  requestAnimationFrame(() => dom.confirmCancel.focus());
}

function closeConfirm({ restoreFocus = true } = {}) {
  if (dom.confirmModal.hidden) return;
  confirmingDelete = false;
  dom.confirmDelete.disabled = false;
  dom.confirmDelete.textContent = confirmKind === 'attachment' ? '移除' : '删除';
  dom.confirmModal.hidden = true;
  confirmKind = 'note';
  confirmTargetId = null;
  confirmAttachmentId = null;
  if (restoreFocus && previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
    previousFocus.focus();
  }
  previousFocus = null;
}

async function removeAttachmentConfirmed() {
  const note = getActiveNote();
  const attachment =
    note && (note.attachments || []).find((item) => item.id === confirmAttachmentId);
  if (!note || !attachment) {
    closeConfirm();
    return;
  }

  confirmingDelete = true;
  dom.confirmDelete.disabled = true;
  dom.confirmDelete.textContent = '移除中…';
  await flushSave();

  const index = note.attachments.findIndex((item) => item.id === attachment.id);
  note.attachments.splice(index, 1);
  note.updatedAt = new Date().toISOString();
  dom.noteDate.textContent = formatNoteDay(note.updatedAt);

  if (lightboxOpen) {
    if (note.attachments.length === 0) {
      closeLightbox({ restoreFocus: false });
    } else {
      lightboxIndex = Math.min(index, note.attachments.length - 1);
    }
  }

  renderAttachments();
  if (lightboxOpen) renderLightbox();
  closeConfirm({ restoreFocus: false });
  await enqueueSave({ quiet: true });
  try {
    await window.sticky.deleteAttachments([attachment.file]);
  } catch {
    /* Orphaned image files are harmless. */
  }
  showToast('图片已移除');
  requestAnimationFrame(() => {
    if (lightboxOpen) dom.lightboxClose.focus();
    else dom.bodyInput.focus();
  });
}

async function confirmDeleteAction() {
  if (!confirmTargetId || confirmingDelete) return;
  if (confirmKind === 'attachment') {
    await removeAttachmentConfirmed();
    return;
  }
  if (confirmKind === 'board') {
    await deleteBoardConfirmed();
    return;
  }

  const targetId = confirmTargetId;
  const target = state.notes.find((note) => note.id === targetId);
  if (!target) {
    closeConfirm();
    return;
  }

  confirmingDelete = true;
  dom.confirmDelete.disabled = true;
  dom.confirmDelete.textContent = '删除中…';
  await flushSave();

  const files = (target.attachments || []).map((attachment) => attachment.file);
  const index = state.notes.findIndex((note) => note.id === targetId);
  const wasActive = state.activeId === targetId;
  state.notes.splice(index, 1);

  if (state.notes.length === 0) {
    state.notes.push(makeNewNote());
  }
  ensureActiveInBoard();

  if (lightboxOpen) closeLightbox({ restoreFocus: false });
  closeConfirm({ restoreFocus: false });
  renderActive({ enter: 'up' });
  if (overviewOpen) renderOverview();
  await enqueueSave({ quiet: true });
  if (files.length > 0) {
    try {
      await window.sticky.deleteAttachments(files);
    } catch {
      /* best effort */
    }
  }
  showToast('便签已删除');
  requestAnimationFrame(() => {
    if (!overviewOpen) dom.bodyInput.focus();
  });
}

function showToast(message, duration = 2300) {
  clearTimeout(toastTimer);
  dom.toast.textContent = message;
  dom.toast.classList.add('show');
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('show');
  }, duration);
}

async function exportBackup() {
  await flushSave();
  try {
    const result = await window.sticky.exportBackup(snapshotState());
    if (result.ok) {
      showToast('便签备份已导出（含图片）');
    } else if (!result.canceled) {
      showToast(result.error || '导出失败，请稍后重试');
    }
  } catch {
    showToast('导出失败，请稍后重试');
  }
}

let resizeDrag = null;

function setResizeCursor(corner) {
  const cursor = corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize';
  document.documentElement.style.setProperty('--resize-cursor', cursor);
}

function beginWindowResize(event) {
  if (event.button !== 0 || resizeDrag) return;
  const handle = event.currentTarget;
  const corner = handle && handle.dataset.corner;
  if (!corner) return;

  event.preventDefault();
  event.stopPropagation();
  resizeDrag = {
    corner,
    handle,
    lastX: event.screenX,
    lastY: event.screenY,
    raf: 0,
  };
  setResizeCursor(corner);
  document.documentElement.classList.add('is-resizing');
  handle.classList.add('is-active');
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    /* Window-level listeners still handle the drag. */
  }
  window.sticky.startWindowResize(corner, event.screenX, event.screenY);
}

function moveWindowResize(event) {
  if (!resizeDrag) return;
  resizeDrag.lastX = event.screenX;
  resizeDrag.lastY = event.screenY;
  if (resizeDrag.raf) return;
  resizeDrag.raf = requestAnimationFrame(() => {
    if (!resizeDrag) return;
    resizeDrag.raf = 0;
    window.sticky.dragWindowResize(resizeDrag.lastX, resizeDrag.lastY);
  });
}

function endWindowResize() {
  if (!resizeDrag) return;
  if (resizeDrag.raf) {
    cancelAnimationFrame(resizeDrag.raf);
    resizeDrag.raf = 0;
  }
  window.sticky.dragWindowResize(resizeDrag.lastX, resizeDrag.lastY);
  window.sticky.endWindowResize();
  if (resizeDrag.handle) resizeDrag.handle.classList.remove('is-active');
  document.documentElement.classList.remove('is-resizing');
  document.documentElement.style.removeProperty('--resize-cursor');
  resizeDrag = null;
}

function hideWindow() {
  closeMenu();
  closeOverview({ focusEditor: false });
  closeLightbox({ restoreFocus: false });
  closeFormatPopover();
  window.sticky.hide();
}

function quitApp() {
  try {
    window.sticky.saveSync(snapshotState());
  } catch {
    /* The quit path still proceeds; the latest debounced save likely finished. */
  }
  window.sticky.quit();
}

function handleCommand(command) {
  closeMenu();
  switch (command) {
    case 'new':
      createNote();
      break;
    case 'overview':
      openOverview({ focusSearch: false });
      break;
    case 'move-board':
      openBoardPicker();
      break;
    case 'search':
      openOverview({ focusSearch: true });
      break;
    case 'prev':
      cycleNote(-1);
      break;
    case 'next':
      cycleNote(1);
      break;
    case 'save':
      flushSave().then(() => showToast('已保存'));
      break;
    case 'export':
      exportBackup();
      break;
    case 'hide':
      hideWindow();
      break;
    case 'quit':
      quitApp();
      break;
    case 'undo':
      undoEditor();
      break;
    case 'redo':
      redoEditor();
      break;
    case 'pin':
      setPinned(!pinned, { announce: true });
      break;
    default:
      break;
  }
}

function saveEditorRange() {
  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    if (dom.bodyInput.contains(range.commonAncestorContainer)) {
      savedEditorRange = range.cloneRange();
    }
  }
}

function restoreEditorRange() {
  dom.bodyInput.focus();
  try {
    if (savedEditorRange) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(savedEditorRange);
      return;
    }
  } catch {
    savedEditorRange = null;
  }
  placeCaretAtEnd(dom.bodyInput);
}

function closeFormatPopover({ restoreFocus = false } = {}) {
  if (!formatOpen) return;
  formatOpen = false;
  dom.formatPopover.hidden = true;
  dom.formatBtn.classList.remove('is-active');
  dom.formatBtn.setAttribute('aria-expanded', 'false');
  if (restoreFocus) dom.bodyInput.focus();
}

function openFormatPopover() {
  if (formatOpen) return;
  closeMenu();
  saveEditorRange();
  formatOpen = true;
  dom.formatPopover.hidden = false;
  dom.formatBtn.classList.add('is-active');
  dom.formatBtn.setAttribute('aria-expanded', 'true');
}

function toggleFormatPopover() {
  if (formatOpen) closeFormatPopover();
  else openFormatPopover();
}

function runEditorCommand(command, value = null) {
  const note = getActiveNote();
  if (!note) return;
  restoreEditorRange();
  beginEditorMutation();
  try {
    const cssStyle = command === 'foreColor' || command === 'hiliteColor';
    document.execCommand('styleWithCSS', false, cssStyle);
    document.execCommand(command, false, value);
  } catch {
    /* Formatting commands are best effort inside Chromium. */
  }
  commitEditorAction();
  saveEditorRange();
}

function buildTextColors() {
  for (const color of TEXT_COLORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'text-color';
    button.title = color.label;
    button.setAttribute('aria-label', `字体颜色：${color.label}`);
    if (color.key === 'default') {
      button.classList.add('is-default');
    } else {
      button.style.background = color.value;
    }
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const fallback =
        getComputedStyle(dom.noteCard).getPropertyValue('--ink').trim() || '#3b3322';
      runEditorCommand('foreColor', color.value || fallback);
    });
    dom.textColors.appendChild(button);
  }
}

function buildSwatches() {
  for (const key of COLOR_KEYS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.dataset.swatch = key;
    button.title = COLORS[key].label;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', `便签颜色：${COLORS[key].label}`);
    button.setAttribute('aria-checked', 'false');
    button.addEventListener('click', () => {
      const note = getActiveNote();
      if (!note || note.color === key) return;
      note.color = key;
      note.updatedAt = new Date().toISOString();
      dom.noteCard.dataset.color = key;
      updateSwatches(key);
      updateLayers(note);
      dom.noteDate.textContent = formatNoteDay(note.updatedAt);
      enqueueSave({ quiet: true });
    });
    dom.swatches.appendChild(button);
  }
}

function bindEvents() {
  dom.pinBtn.addEventListener('click', () => setPinned(!pinned));
  dom.collapseBtn.addEventListener('click', hideWindow);
  for (const handle of dom.resizeHandles) {
    handle.addEventListener('pointerdown', beginWindowResize);
  }
  dom.newBtn.addEventListener('click', () => createNote());
  dom.menuBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (menuOpen) closeMenu();
    else openMenu();
  });

  dom.menuPopover.addEventListener('click', (event) => {
    const item = event.target.closest('[data-command]');
    if (!item) return;
    const command = item.dataset.command;
    if (command === 'pin') {
      closeMenu();
      setPinned(!pinned);
      return;
    }
    handleCommand(command);
  });

  dom.titleInput.addEventListener('input', () => {
    const note = getActiveNote();
    if (!note) return;
    note.title = dom.titleInput.value.slice(0, 120);
    touchActiveNote();
    document.title = note.title ? `${note.title} · 便签栈` : '便签栈';
    scheduleSave();
  });

  dom.titleInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      dom.bodyInput.focus();
      placeCaretAtEnd(dom.bodyInput);
    }
  });

  dom.bodyInput.addEventListener('input', handleEditorInput);
  dom.bodyInput.addEventListener('click', (event) => {
    const checkbox = event.target.closest('.inline-checkbox');
    if (!checkbox) return;
    event.preventDefault();
    event.stopPropagation();
    toggleInlineTodo(checkbox.closest('.inline-todo'));
  });
  dom.bodyInput.addEventListener('keydown', inlineTodoKeydown);
  dom.bodyInput.addEventListener('paste', (event) => {
    event.preventDefault();
    const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    insertPlainTextAtSelection(text);
  });
  dom.bodyInput.addEventListener('drop', (event) => event.preventDefault());
  document.addEventListener('selectionchange', saveEditorRange);

  dom.deleteBtn.addEventListener('click', () => {
    if (state.activeId) openConfirm(state.activeId);
  });

  dom.formatBtn.addEventListener('mousedown', (event) => event.preventDefault());
  dom.formatBtn.addEventListener('click', toggleFormatPopover);
  dom.formatPopover.addEventListener('mousedown', (event) => event.preventDefault());
  dom.highlightBtn.addEventListener('click', () => runEditorCommand('hiliteColor', '#ffe27a'));
  dom.clearFormatBtn.addEventListener('click', () => runEditorCommand('removeFormat'));
  for (const button of dom.formatPopover.querySelectorAll('.format-size')) {
    button.addEventListener('click', () => runEditorCommand('fontSize', button.dataset.size));
  }

  dom.undoBtn.addEventListener('click', undoEditor);
  dom.redoBtn.addEventListener('click', redoEditor);

  dom.checklistBtn.addEventListener('mousedown', (event) => event.preventDefault());
  dom.checklistBtn.addEventListener('click', insertInlineTodo);
  dom.checklistAdd.addEventListener('click', () => addChecklistItem());

  dom.sortSelect.addEventListener('change', () => {
    applySortOrder(dom.sortSelect.value, { notify: true });
    enqueueSave({ quiet: true });
  });

  dom.boardAddBtn.addEventListener('click', () => openBoardModal('create'));
  dom.boardMenu.addEventListener('click', (event) => {
    const item = event.target.closest('.board-menu-item');
    if (item) handleBoardMenuAction(item.dataset.boardAction);
  });
  dom.boardModalBackdrop.addEventListener('click', closeBoardModal);
  dom.boardModalCancel.addEventListener('click', closeBoardModal);
  dom.boardModalConfirm.addEventListener('click', confirmBoardModal);
  dom.boardNameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      confirmBoardModal();
    }
  });
  dom.boardPicker.addEventListener('click', (event) => {
    const item = event.target.closest('.board-picker-item');
    if (item) moveActiveNoteToBoard(item.dataset.boardId);
  });
  dom.boardSelect.addEventListener('change', () => setBoardFilter(dom.boardSelect.value));

  dom.attachBtn.addEventListener('click', pickImages);
  dom.screenshotBtn.addEventListener('click', captureDesktop);

  dom.attachmentView.addEventListener('click', (event) => {
    const button = event.target.closest('.view-choice');
    if (!button) return;
    setAttachmentView(button.dataset.view);
  });

  dom.lightboxClose.addEventListener('click', () => closeLightbox());
  dom.lightboxBackdrop.addEventListener('click', () => closeLightbox());
  dom.lightboxPrev.addEventListener('click', () => moveLightbox(-1));
  dom.lightboxNext.addEventListener('click', () => moveLightbox(1));
  dom.lightboxRemove.addEventListener('click', () => {
    const note = getActiveNote();
    const attachment = note && (note.attachments || [])[lightboxIndex];
    if (attachment) openAttachmentConfirm(attachment.id);
  });

  dom.prevBtn.addEventListener('click', () => cycleNote(-1));
  dom.nextBtn.addEventListener('click', () => cycleNote(1));
  dom.stackBtn.addEventListener('click', () => openOverview({ focusSearch: false }));
  dom.overviewBtn.addEventListener('click', () => openOverview({ focusSearch: false }));

  dom.overviewClose.addEventListener('click', () => closeOverview());
  dom.overview.addEventListener('click', (event) => {
    if (event.target === dom.overview) closeOverview();
  });
  dom.searchInput.addEventListener('input', renderOverview);
  dom.overviewNew.addEventListener('click', () => createNote({ fromOverview: true }));

  dom.confirmCancel.addEventListener('click', () => closeConfirm());
  dom.confirmBackdrop.addEventListener('click', () => closeConfirm());
  dom.confirmDelete.addEventListener('click', confirmDeleteAction);

  window.addEventListener('pointermove', moveWindowResize, true);
  window.addEventListener('pointerup', endWindowResize, true);
  window.addEventListener('pointercancel', endWindowResize, true);
  window.addEventListener('blur', endWindowResize);

  document.addEventListener('pointerdown', (event) => {
    if (
      !dom.bodyInput.contains(event.target) &&
      !dom.formatPopover.contains(event.target) &&
      !dom.formatBtn.contains(event.target) &&
      !dom.checklistBtn.contains(event.target)
    ) {
      savedEditorRange = null;
    }
    if (
      formatOpen &&
      !dom.formatPopover.contains(event.target) &&
      !dom.formatBtn.contains(event.target)
    ) {
      closeFormatPopover();
    }
    if (!dom.boardMenu.hidden && !dom.boardMenu.contains(event.target)) {
      closeBoardMenu();
    }
    if (!dom.boardPicker.hidden && !dom.boardPicker.contains(event.target)) {
      closeBoardPicker();
    }
    if (menuOpen && !dom.menuPopover.contains(event.target) && !dom.menuBtn.contains(event.target)) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!dom.boardModal.hidden) {
        event.preventDefault();
        closeBoardModal();
        return;
      }
      if (!dom.boardMenu.hidden) {
        event.preventDefault();
        closeBoardMenu();
        return;
      }
      if (!dom.boardPicker.hidden) {
        event.preventDefault();
        closeBoardPicker();
        return;
      }
      if (!dom.confirmModal.hidden) {
        event.preventDefault();
        closeConfirm();
        return;
      }
      if (lightboxOpen) {
        event.preventDefault();
        closeLightbox();
        return;
      }
      if (formatOpen) {
        event.preventDefault();
        closeFormatPopover({ restoreFocus: true });
        return;
      }
      if (menuOpen) {
        event.preventDefault();
        closeMenu({ restoreFocus: true });
        return;
      }
      if (overviewOpen) {
        event.preventDefault();
        closeOverview();
        return;
      }
      if (document.activeElement === dom.titleInput || document.activeElement === dom.bodyInput) {
        dom.bodyInput.blur();
        dom.titleInput.blur();
      }
      return;
    }

    if (lightboxOpen && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      moveLightbox(event.key === 'ArrowLeft' ? -1 : 1);
      return;
    }

    const modifier = event.metaKey || event.ctrlKey;
    if (!modifier) return;

    // Page content is intentionally fixed; resize the window from the four
    // corner grips instead of letting Chromium zoom the page.
    if (['-', '_', '=', '+', '0'].includes(event.key)) {
      event.preventDefault();
      return;
    }

    if (event.code === 'BracketLeft') {
      event.preventDefault();
      cycleNote(-1);
    } else if (event.code === 'BracketRight') {
      event.preventDefault();
      cycleNote(1);
    }
  });

  window.addEventListener('beforeunload', () => {
    try {
      window.sticky.saveSync(snapshotState());
    } catch {
      /* best effort */
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushSave();
  });

  window.sticky.onCommand(handleCommand);
  window.sticky.onPinChanged((value) => {
    pinned = Boolean(value);
    updatePinUI();
  });
}

async function boot() {
  let loaded = null;
  try {
    loaded = await window.sticky.load();
  } catch {
    loaded = null;
  }

  if (loaded) {
    state = normalizeState(loaded);
  } else {
    state = seedState();
    seeded = true;
  }

  try {
    const windowState = await window.sticky.getWindowState();
    pinned = windowState ? Boolean(windowState.alwaysOnTop) : true;
  } catch {
    pinned = true;
  }

  buildSwatches();
  buildTextColors();
  bindEvents();
  updatePinUI();
  const validSorts = new Set(['manual', 'updated', 'created', 'title']);
  if (!validSorts.has(sortMode)) sortMode = 'manual';
  dom.sortSelect.value = sortMode;
  const storedBoardFilter = window.localStorage.getItem(BOARD_FILTER_STORAGE_KEY);
  boardFilter =
    storedBoardFilter === BOARD_NONE ||
    (storedBoardFilter && state.boards.some((board) => board.id === storedBoardFilter))
      ? storedBoardFilter
      : BOARD_ALL;
  ensureActiveInBoard();
  syncBoardSelect();
  if (sortMode !== 'manual') applySortOrder(sortMode, { persist: false });
  renderActive({ enter: 'up' });
  setSaveState('saved');

  if (seeded || sortMode !== 'manual') enqueueSave({ quiet: true });

  window.setInterval(() => {
    const note = getActiveNote();
    if (note) dom.noteDate.textContent = formatNoteDay(note.updatedAt);
  }, 60 * 1000);
}

boot().catch((error) => {
  console.error(error);
  dom.noteDate.textContent = '加载失败';
  dom.saveText.textContent = '请重新打开';
});
