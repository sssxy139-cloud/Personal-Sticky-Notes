'use strict';

const {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  screen,
  systemPreferences,
  Tray,
} = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const {
  Store,
  sanitizeNotesState,
  MAX_ATTACHMENTS,
  ATTACHMENT_FILE_RE,
  ATTACHMENT_MIME,
} = require('./store');

const ROOT = path.join(__dirname, '..');
const ICON_PATH = path.join(ROOT, 'assets', 'icon.png');
const TRAY_ICON_PATH = path.join(ROOT, 'assets', 'trayTemplate.png');
const IS_MAC = process.platform === 'darwin';
const DEFAULT_SIZE = { width: 500, height: 700 };
const MIN_SIZE = { width: 400, height: 560 };
const MAX_SIZE = { width: 780, height: 1000 };
const RESIZE_STEP = { width: 50, height: 70 };

if (process.env.STICKY_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.STICKY_USER_DATA));
}

app.setName('便签栈');
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sticky-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);
app.setAboutPanelOptions({
  applicationName: '便签栈',
  applicationVersion: '1.0.0',
  version: '1.0.0',
  copyright: '一张可以叠放、随手切换的桌面便签',
});

let mainWindow = null;
let tray = null;
let store = null;
let windowState = { ...DEFAULT_SIZE, alwaysOnTop: true };
let isQuitting = false;
let boundsTimer = null;
let attachmentsDir = null;
let resizeTarget = null;
let windowResizeSession = null;

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const ATTACHMENT_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);

const singleInstanceLock =
  process.env.STICKY_SKIP_SINGLE_INSTANCE === '1' || app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function defaultBounds() {
  const area = screen.getPrimaryDisplay().workArea;
  const width = Math.min(DEFAULT_SIZE.width, area.width - 24);
  const height = Math.min(DEFAULT_SIZE.height, area.height - 24);
  return {
    width,
    height,
    x: Math.round(area.x + area.width - width - 30),
    y: Math.round(area.y + 44),
  };
}

function boundsAreVisible(bounds) {
  if (!Number.isFinite(bounds.x) || !Number.isFinite(bounds.y)) return false;
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    const overlapX = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
    const overlapY = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y);
    return overlapX >= 100 && overlapY >= 80;
  });
}

function resolveWindowState(saved) {
  const fallback = defaultBounds();
  let width = clamp(Number(saved.width) || fallback.width, MIN_SIZE.width, MAX_SIZE.width);
  let height = clamp(Number(saved.height) || fallback.height, MIN_SIZE.height, MAX_SIZE.height);
  const display = screen.getPrimaryDisplay().workArea;
  width = Math.min(width, display.width - 16);
  height = Math.min(height, display.height - 16);

  let bounds = {
    width,
    height,
    x: Number.isFinite(saved.x) ? Math.round(saved.x) : fallback.x,
    y: Number.isFinite(saved.y) ? Math.round(saved.y) : fallback.y,
  };
  if (!boundsAreVisible(bounds)) bounds = { ...bounds, x: fallback.x, y: fallback.y };
  return {
    ...bounds,
    alwaysOnTop: typeof saved.alwaysOnTop === 'boolean' ? saved.alwaysOnTop : true,
  };
}

function saveWindowStateSoon() {
  clearTimeout(boundsTimer);
  boundsTimer = setTimeout(saveWindowStateNow, 280);
}

function saveWindowStateNow() {
  clearTimeout(boundsTimer);
  boundsTimer = null;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getBounds();
  windowState = {
    ...windowState,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  };
  try {
    store.saveWindowState(windowState);
  } catch {
    /* A failed bounds save must never block the app. */
  }
}

function applyPinned(value) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  windowState.alwaysOnTop = Boolean(value);
  mainWindow.setAlwaysOnTop(windowState.alwaysOnTop, 'floating');
  if (IS_MAC) {
    try {
      mainWindow.setVisibleOnAllWorkspaces(windowState.alwaysOnTop, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
      });
    } catch {
      /* Older Electron versions may not support this option. */
    }
  }
  try {
    store.saveWindowState({ ...windowState, ...mainWindow.getBounds() });
  } catch {
    /* best effort */
  }
  updateTrayMenu();
  buildApplicationMenu();
}

function resizeAppWindow(direction) {
  if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, changed: false };
  const live = mainWindow.getBounds();
  const now = Date.now();
  const recentTarget =
    resizeTarget && now - resizeTarget.at < 800 ? resizeTarget : null;
  const baseWidth = recentTarget ? recentTarget.width : live.width;
  const baseHeight = recentTarget ? recentTarget.height : live.height;
  const centerX = recentTarget
    ? recentTarget.x + recentTarget.width / 2
    : live.x + live.width / 2;
  const centerY = recentTarget
    ? recentTarget.y + recentTarget.height / 2
    : live.y + live.height / 2;

  const area = screen.getDisplayMatching(live).workArea;
  const maxWidth = Math.min(MAX_SIZE.width, Math.max(MIN_SIZE.width, area.width - 20));
  const maxHeight = Math.min(MAX_SIZE.height, Math.max(MIN_SIZE.height, area.height - 20));

  let width = baseWidth;
  let height = baseHeight;

  if (direction === 'shrink') {
    width -= RESIZE_STEP.width;
    height -= RESIZE_STEP.height;
  } else if (direction === 'grow') {
    width += RESIZE_STEP.width;
    height += RESIZE_STEP.height;
  } else if (direction === 'reset') {
    width = DEFAULT_SIZE.width;
    height = DEFAULT_SIZE.height;
  } else {
    return { ok: false, changed: false };
  }

  width = Math.round(clamp(width, MIN_SIZE.width, maxWidth));
  height = Math.round(clamp(height, MIN_SIZE.height, maxHeight));

  if (width === baseWidth && height === baseHeight) {
    const limit = direction === 'shrink' ? 'min' : direction === 'grow' ? 'max' : null;
    return { ok: true, changed: false, limit };
  }

  const x = Math.round(
    clamp(centerX - width / 2, area.x + 8, area.x + area.width - width - 8),
  );
  const y = Math.round(
    clamp(centerY - height / 2, area.y + 8, area.y + area.height - height - 8),
  );

  resizeTarget = { x, y, width, height, at: now };
  mainWindow.setBounds({ x, y, width, height }, false);
  windowState = { ...windowState, x, y, width, height };
  try {
    store.saveWindowState(windowState);
  } catch {
    /* best effort */
  }
  return { ok: true, changed: true, width, height, limit: null };
}

function startWindowResizeSession(payload) {
  if (!mainWindow || mainWindow.isDestroyed() || !payload) return;
  const corner = payload.corner;
  if (!['nw', 'ne', 'sw', 'se'].includes(corner)) return;
  const startX = Number(payload.x);
  const startY = Number(payload.y);
  if (!Number.isFinite(startX) || !Number.isFinite(startY)) return;

  const bounds = mainWindow.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  windowResizeSession = {
    corner,
    startX,
    startY,
    bounds,
    area,
    maxWidth: Math.min(MAX_SIZE.width, area.width - 16),
    maxHeight: Math.min(MAX_SIZE.height, area.height - 16),
  };
}

function updateWindowResizeSession(payload) {
  const session = windowResizeSession;
  if (!session || !mainWindow || mainWindow.isDestroyed() || !payload) return;
  const x = Number(payload.x);
  const y = Number(payload.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;

  const { bounds, area, maxWidth, maxHeight } = session;
  const dx = x - session.startX;
  const dy = y - session.startY;
  let left = bounds.x;
  let top = bounds.y;
  let right = bounds.x + bounds.width;
  let bottom = bounds.y + bounds.height;

  if (session.corner.includes('e')) {
    right = Math.round(
      clamp(
        bounds.x + bounds.width + dx,
        left + MIN_SIZE.width,
        Math.min(area.x + area.width, left + maxWidth),
      ),
    );
  } else {
    left = Math.round(
      clamp(
        bounds.x + dx,
        Math.max(area.x, right - maxWidth),
        right - MIN_SIZE.width,
      ),
    );
  }

  if (session.corner.includes('s')) {
    bottom = Math.round(
      clamp(
        bounds.y + bounds.height + dy,
        top + MIN_SIZE.height,
        Math.min(area.y + area.height, top + maxHeight),
      ),
    );
  } else {
    top = Math.round(
      clamp(
        bounds.y + dy,
        Math.max(area.y, bottom - maxHeight),
        bottom - MIN_SIZE.height,
      ),
    );
  }

  mainWindow.setBounds({ x: left, y: top, width: right - left, height: bottom - top }, false);
}

function endWindowResizeSession() {
  if (!windowResizeSession) return;
  windowResizeSession = null;
  saveWindowStateNow();
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function hideWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.hide();
}

function sendCommand(command) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  showWindow();
  mainWindow.webContents.send('command', command);
}

function createTrayImage() {
  if (!fs.existsSync(TRAY_ICON_PATH)) return nativeImage.createEmpty();
  const image = nativeImage.createFromPath(TRAY_ICON_PATH);
  if (IS_MAC) image.setTemplateImage(true);
  return image;
}

function updateTrayMenu() {
  if (!tray) return;
  const visible = Boolean(mainWindow && mainWindow.isVisible());
  const menu = Menu.buildFromTemplate([
    { label: visible ? '隐藏便签' : '显示便签', click: () => (visible ? hideWindow() : showWindow()) },
    { type: 'separator' },
    { label: '新建便签', click: () => sendCommand('new') },
    { label: '全部便签', click: () => sendCommand('overview') },
    { type: 'separator' },
    {
      label: '窗口置顶',
      type: 'checkbox',
      checked: windowState.alwaysOnTop,
      click: (item) => {
        applyPinned(item.checked);
        if (mainWindow) mainWindow.webContents.send('pin-changed', item.checked);
      },
    },
    { type: 'separator' },
    {
      label: '退出便签栈',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  try {
    const image = createTrayImage();
    if (image.isEmpty()) console.warn('Tray icon was not found:', TRAY_ICON_PATH);
    tray = new Tray(image);
    tray.setToolTip('便签栈');
    tray.on('double-click', () => showWindow());
    updateTrayMenu();
  } catch {
    tray = null;
  }
}

function buildApplicationMenu() {
  const template = [
    {
      label: '便签栈',
      submenu: [
        { label: '关于便签栈', click: () => app.showAboutPanel() },
        { type: 'separator' },
        { label: '新建便签', accelerator: 'CmdOrCtrl+N', click: () => sendCommand('new') },
        { label: '全部便签', accelerator: 'CmdOrCtrl+O', click: () => sendCommand('overview') },
        { label: '搜索便签', accelerator: 'CmdOrCtrl+F', click: () => sendCommand('search') },
        { type: 'separator' },
        { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => sendCommand('save') },
        { label: '导出备份…', accelerator: 'CmdOrCtrl+Shift+E', click: () => sendCommand('export') },
        { type: 'separator' },
        { label: '隐藏便签', accelerator: 'CmdOrCtrl+W', click: hideWindow },
        { type: 'separator' },
        { role: 'quit', label: '退出便签栈' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => sendCommand('undo') },
        { label: '重做', accelerator: 'CmdOrCtrl+Shift+Z', click: () => sendCommand('redo') },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { label: '缩小窗口', click: () => resizeAppWindow('shrink') },
        { label: '放大窗口', click: () => resizeAppWindow('grow') },
        { label: '恢复默认大小', click: () => resizeAppWindow('reset') },
        { type: 'separator' },
        { label: '上一张便签', click: () => sendCommand('prev') },
        { label: '下一张便签', click: () => sendCommand('next') },
        { type: 'separator' },
        {
          label: '窗口置顶',
          type: 'checkbox',
          checked: windowState.alwaysOnTop,
          click: (item) => {
            applyPinned(item.checked);
            if (mainWindow) mainWindow.webContents.send('pin-changed', item.checked);
          },
        },
        { type: 'separator' },
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function ensureAttachmentsDir() {
  if (!attachmentsDir) attachmentsDir = path.join(app.getPath('userData'), 'attachments');
  fs.mkdirSync(attachmentsDir, { recursive: true });
  return attachmentsDir;
}

function attachmentMime(file) {
  const ext = String(file).split('.').pop().toLowerCase();
  return ATTACHMENT_MIME[ext] || 'application/octet-stream';
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function screenshotName() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `桌面截图 ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}.${pad(now.getMinutes())}.png`;
}

function createAttachmentFromFile(sourcePath, { kind = 'upload', name = '' } = {}) {
  let stat;
  try {
    stat = fs.statSync(sourcePath);
  } catch {
    throw new Error('文件不存在或无法读取');
  }
  if (!stat.isFile()) throw new Error('不是有效的文件');
  if (stat.size > MAX_IMAGE_BYTES) throw new Error(`图片超过 ${formatBytes(MAX_IMAGE_BYTES)}`);

  const ext = path.extname(sourcePath).toLowerCase().replace('.', '');
  if (!ATTACHMENT_EXTENSIONS.has(ext)) throw new Error('不支持的图片格式');

  const image = nativeImage.createFromPath(sourcePath);
  if (image.isEmpty()) throw new Error('无法读取图片内容');
  const size = image.getSize();
  if (!size.width || !size.height) throw new Error('无法识别图片尺寸');

  ensureAttachmentsDir();
  const id = randomUUID();
  const storedExt = ext === 'jpeg' ? 'jpg' : ext;
  const file = `${id}.${storedExt}`;
  const destination = path.join(attachmentsDir, file);
  fs.copyFileSync(sourcePath, destination);

  return {
    id,
    file,
    name: String(name || path.basename(sourcePath)).slice(0, 200),
    mime: attachmentMime(file),
    width: size.width,
    height: size.height,
    size: stat.size,
    kind,
    createdAt: new Date().toISOString(),
  };
}

function saveScreenshot(image) {
  const png = image.toPNG();
  if (!png || png.length === 0) throw new Error('截图内容为空');
  if (png.length > MAX_IMAGE_BYTES) throw new Error(`截图文件超过 ${formatBytes(MAX_IMAGE_BYTES)}`);
  ensureAttachmentsDir();
  const id = randomUUID();
  const file = `${id}.png`;
  fs.writeFileSync(path.join(attachmentsDir, file), png);
  const size = image.getSize();
  return {
    id,
    file,
    name: screenshotName(),
    mime: 'image/png',
    width: size.width,
    height: size.height,
    size: png.length,
    kind: 'screenshot',
    createdAt: new Date().toISOString(),
  };
}

function setupMediaProtocol() {
  ensureAttachmentsDir();
  protocol.handle('sticky-media', async (request) => {
    try {
      const url = new URL(request.url);
      const file = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      if (!ATTACHMENT_FILE_RE.test(file)) {
        return new Response('Not found', { status: 404 });
      }
      const resolved = path.join(attachmentsDir, file);
      if (!resolved.startsWith(`${attachmentsDir}${path.sep}`) || !fs.existsSync(resolved)) {
        return new Response('Not found', { status: 404 });
      }
      const data = fs.readFileSync(resolved);
      return new Response(new Uint8Array(data), {
        headers: {
          'Content-Type': attachmentMime(file),
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function setupIpc() {
  ipcMain.handle('store:load', () => store.loadNotes());

  ipcMain.handle('store:save', (_event, state) => store.saveNotes(state));

  ipcMain.on('store:save-sync', (event, state) => {
    try {
      event.returnValue = store.saveNotes(state);
    } catch {
      event.returnValue = { ok: false };
    }
  });

  ipcMain.handle('window:get-state', () => ({
    alwaysOnTop: windowState.alwaysOnTop,
  }));

  ipcMain.on('window:resize-start', (_event, payload) => startWindowResizeSession(payload));
  ipcMain.on('window:resize-drag', (_event, payload) => updateWindowResizeSession(payload));
  ipcMain.on('window:resize-end', () => endWindowResizeSession());

  ipcMain.handle('window:set-pinned', (_event, value) => {
    applyPinned(Boolean(value));
    return { alwaysOnTop: windowState.alwaysOnTop };
  });

  ipcMain.on('window:hide', () => hideWindow());

  ipcMain.on('app:quit', () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle('attachment:pick', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '添加图片到便签',
      buttonLabel: '添加图片',
      properties: ['openFile', 'multiSelections', 'dontAddToRecent'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: true, attachments: [], skipped: [] };
    }

    const attachments = [];
    const skipped = [];
    for (const sourcePath of result.filePaths.slice(0, MAX_ATTACHMENTS)) {
      try {
        attachments.push(createAttachmentFromFile(sourcePath));
      } catch (error) {
        skipped.push(`${path.basename(sourcePath)}：${error.message}`);
      }
    }
    return { ok: true, attachments, skipped };
  });

  ipcMain.handle('attachment:screenshot', async () => {
    const display =
      screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) || screen.getPrimaryDisplay();
    const wasVisible = Boolean(mainWindow && mainWindow.isVisible());
    if (wasVisible) mainWindow.hide();
    await new Promise((resolve) => setTimeout(resolve, 360));

    let permission = 'granted';
    if (IS_MAC) {
      try {
        permission = systemPreferences.getMediaAccessStatus('screen');
      } catch {
        permission = 'unknown';
      }
    }

    try {
      let width = Math.round(display.size.width * display.scaleFactor);
      let height = Math.round(display.size.height * display.scaleFactor);
      const maxEdge = 3200;
      if (Math.max(width, height) > maxEdge) {
        const ratio = maxEdge / Math.max(width, height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width, height },
        fetchWindowIcons: false,
      });
      const source =
        sources.find((item) => String(item.display_id) === String(display.id)) || sources[0];
      if (!source || source.thumbnail.isEmpty()) throw new Error('EMPTY_CAPTURE');

      return { ok: true, attachment: saveScreenshot(source.thumbnail) };
    } catch {
      let message = '无法截取桌面，请稍后再试。';
      if (permission === 'denied' || permission === 'restricted') {
        message = '无法截取桌面：请在 系统设置 → 隐私与安全性 → 屏幕录制 中允许「便签栈」。';
      } else if (permission === 'not-determined') {
        message = '未能获取屏幕录制权限。请允许「便签栈」录制屏幕后重试。';
      }
      return { ok: false, error: 'SCREENSHOT_FAILED', message };
    } finally {
      if (wasVisible && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });

  ipcMain.handle('attachment:delete', async (_event, files) => {
    const list = Array.isArray(files) ? files : [files];
    const dir = ensureAttachmentsDir();
    let deleted = 0;
    for (const file of new Set(list)) {
      if (typeof file !== 'string' || !ATTACHMENT_FILE_RE.test(file)) continue;
      try {
        fs.rmSync(path.join(dir, file), { force: true });
        deleted += 1;
      } catch {
        /* Removing a missing attachment is harmless. */
      }
    }
    return { ok: true, deleted };
  });

  ipcMain.handle('backup:export', async (_event, state) => {
    let clean;
    try {
      clean = sanitizeNotesState(state);
    } catch {
      return { ok: false, error: '便签数据不完整，暂时无法导出。' };
    }

    const date = new Date();
    const stamp = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出便签备份（含图片）',
      buttonLabel: '导出',
      defaultPath: path.join(app.getPath('documents'), `便签栈备份-${stamp}.zip`),
      filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };

    let targetPath = result.filePath;
    if (!targetPath.toLowerCase().endsWith('.zip')) targetPath += '.zip';

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sticky-stack-backup-'));
    try {
      fs.writeFileSync(
        path.join(tempDir, 'notes.json'),
        JSON.stringify(
          {
            app: '便签栈',
            version: 1,
            exportedAt: new Date().toISOString(),
            notes: clean.notes,
            activeId: clean.activeId,
            boards: clean.boards,
          },
          null,
          2,
        ),
        'utf8',
      );

      const referenced = new Set();
      for (const note of clean.notes) {
        for (const attachment of note.attachments || []) referenced.add(attachment.file);
      }
      if (referenced.size > 0) {
        const sourceDir = ensureAttachmentsDir();
        const targetDir = path.join(tempDir, 'attachments');
        fs.mkdirSync(targetDir, { recursive: true });
        for (const file of referenced) {
          if (!ATTACHMENT_FILE_RE.test(file)) continue;
          const sourcePath = path.join(sourceDir, file);
          if (fs.existsSync(sourcePath)) fs.copyFileSync(sourcePath, path.join(targetDir, file));
        }
      }

      fs.rmSync(targetPath, { force: true });
      execFileSync('/usr/bin/zip', ['-r', '-q', targetPath, '.'], {
        cwd: tempDir,
        stdio: 'ignore',
      });
      return { ok: true, path: targetPath };
    } catch {
      return { ok: false, error: '写入备份文件失败，请换个位置再试。' };
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
}

function setupDevCapture(win) {
  const target = process.env.STICKY_CAPTURE;
  if (app.isPackaged || !target) return;

  win.webContents.once('did-finish-load', async () => {
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    try {
      await pause(Number(process.env.STICKY_CAPTURE_DELAY || 1100));
      if (process.env.STICKY_EVAL) {
        const result = await win.webContents.executeJavaScript(process.env.STICKY_EVAL, true);
        console.log('EVAL_RESULT', JSON.stringify(result));
        await pause(Number(process.env.STICKY_EVAL_DELAY || 500));
      }
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.resolve(target), image.toPNG());
    } catch (error) {
      console.error('CAPTURE_FAILED', error);
    } finally {
      if (process.env.STICKY_CAPTURE_KEEP !== '1') app.exit(0);
    }
  });
}

async function createWindow() {
  const resolved = resolveWindowState(store.loadWindowState());
  windowState = resolved;

  mainWindow = new BrowserWindow({
    width: resolved.width,
    height: resolved.height,
    x: resolved.x,
    y: resolved.y,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    maxWidth: MAX_SIZE.width,
    maxHeight: MAX_SIZE.height,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: true,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    acceptFirstMouse: true,
    title: '便签栈',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  if (IS_MAC && !nativeImage.createFromPath(ICON_PATH).isEmpty()) {
    app.dock.setIcon(ICON_PATH);
  }

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    // The user wants window resizing, not page-content zoom. Reset any zoom
    // that Chromium may have remembered for this origin and disable pinching.
    mainWindow.webContents.setZoomFactor(1);
    try {
      mainWindow.webContents.setVisualZoomLevelLimits(1, 1);
    } catch {
      /* Older runtimes may not expose this API. */
    }
  });

  mainWindow.once('ready-to-show', () => {
    applyPinned(windowState.alwaysOnTop);
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('moved', saveWindowStateSoon);
  mainWindow.on('resized', saveWindowStateSoon);
  mainWindow.on('show', updateTrayMenu);
  mainWindow.on('hide', updateTrayMenu);

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    hideWindow();
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());

  setupDevCapture(mainWindow);
}

if (singleInstanceLock) {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(async () => {
    store = new Store(app.getPath('userData'));
    ensureAttachmentsDir();
    setupMediaProtocol();
    setupIpc();
    buildApplicationMenu();
    await createWindow();
    createTray();

    app.on('activate', () => showWindow());
  });

  app.on('before-quit', () => {
    isQuitting = true;
    saveWindowStateNow();
  });

  app.on('window-all-closed', () => {
    // Keep the app alive in the menu bar; quit is explicit.
  });
}

