/* League Office desktop: window, saves on disk, team logos */
const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fss = require('fs');
const { pathToFileURL } = require('url');

const BASE = path.join(app.getPath('documents'), 'League Office');
const SAVES = path.join(BASE, 'saves');
const LOGOS = path.join(BASE, 'logos');
const CUSTOM = path.join(LOGOS, 'custom');
const SETTINGS = path.join(app.getPath('userData'), 'settings.json');
const COLS = ['teams', 'leagues', 'games', 'polls', 'seasons', 'meta', 'news', 'arch'];
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams?limit=1000';

const clean = n => String(n || '').replace(/[^\p{L}\p{N} _\-().']/gu, '').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 60);
const exists = p => fs.access(p).then(() => true, () => false);
async function settings() { try { return JSON.parse(await fs.readFile(SETTINGS, 'utf8')) } catch { return {} } }
async function setSetting(k, v) { const s = await settings(); s[k] = v; await fs.mkdir(path.dirname(SETTINGS), { recursive: true }); await fs.writeFile(SETTINGS, JSON.stringify(s)) }
/* write to a temp file first so a crash never leaves half a save */
async function atomic(file, text) { const tmp = file + '.tmp'; await fs.writeFile(tmp, text); await fs.rename(tmp, file) }

/* ---------- saves: Documents\League Office\saves\<name>\<collection>.json ---------- */
ipcMain.handle('fs:list', async () => {
  await fs.mkdir(SAVES, { recursive: true });
  const out = [];
  for (const d of await fs.readdir(SAVES, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    let m = 0;
    for (const f of await fs.readdir(path.join(SAVES, d.name))) { try { m = Math.max(m, (await fs.stat(path.join(SAVES, d.name, f))).mtimeMs) } catch {} }
    out.push({ name: d.name, mtime: m });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
});
ipcMain.handle('fs:create', async (_e, name) => {
  const n = clean(name); if (!n) throw new Error('Give the save a name');
  const dir = path.join(SAVES, n); if (await exists(dir)) throw new Error('A save with that name already exists');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'save.json'), JSON.stringify({ app: 'league-office', v: 1, created: new Date().toISOString() }));
  return n;
});
ipcMain.handle('fs:read', async (_e, name) => {
  const o = {};
  for (const c of COLS) { try { o[c] = await fs.readFile(path.join(SAVES, clean(name), c + '.json'), 'utf8') } catch (e) { if (e.code !== 'ENOENT') throw e } }
  return o;
});
ipcMain.handle('fs:write', async (_e, name, col, text) => {
  if (!COLS.includes(col)) throw new Error('Unknown collection ' + col);
  const dir = path.join(SAVES, clean(name)); await fs.mkdir(dir, { recursive: true });
  await atomic(path.join(dir, col + '.json'), text);
});
ipcMain.handle('fs:trash', async (_e, name) => { await shell.trashItem(path.join(SAVES, clean(name))) });
ipcMain.handle('fs:getLast', async () => (await settings()).last || null);
ipcMain.handle('fs:setLast', async (_e, n) => setSetting('last', n));
ipcMain.handle('fs:reveal', async (_e, n) => { const p = path.join(SAVES, clean(n)); if (n && await exists(p)) shell.openPath(p); else { await fs.mkdir(SAVES, { recursive: true }); shell.openPath(SAVES) } });
ipcMain.handle('fs:base', async () => BASE);
ipcMain.handle('file:save', async (e, name, text) => {
  const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), { defaultPath: path.join(app.getPath('downloads'), name) });
  if (r.canceled || !r.filePath) return 'declined';
  await fs.writeFile(r.filePath, text); return 'saved';
});
ipcMain.handle('file:open', async e => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: 'League Office backup', extensions: ['json', 'txt'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { name: path.basename(r.filePaths[0]), text: await fs.readFile(r.filePaths[0], 'utf8') };
});

/* ---------- team logos: Documents\League Office\logos ---------- */
let logoJob = null;
const sendAll = (ch, v) => BrowserWindow.getAllWindows().forEach(w => w.webContents.send(ch, v));
async function logoIndex() { try { return JSON.parse(await fs.readFile(path.join(LOGOS, 'index.json'), 'utf8')) } catch { return null } }
async function fetchIndex() {
  const r = await fetch(ESPN, { headers: { 'User-Agent': 'LeagueOffice/1.0' } });
  if (!r.ok) throw new Error('Logo list request failed (' + r.status + ')');
  const j = await r.json();
  const teams = (j.sports?.[0]?.leagues?.[0]?.teams || []).map(x => x.team).filter(t => t && t.id && t.logos && t.logos.length).map(t => ({
    id: String(t.id), loc: t.location || '', name: t.name || '', disp: t.displayName || '', short: t.shortDisplayName || '', abbr: t.abbreviation || '',
    color: t.color ? '#' + t.color : '', alt: t.alternateColor ? '#' + t.alternateColor : '',
    href: (t.logos.find(l => (l.rel || []).includes('default')) || t.logos[0]).href,
    dark: (t.logos.find(l => (l.rel || []).includes('dark')) || {}).href || ''
  }));
  if (!teams.length) throw new Error('The logo list came back empty');
  const idx = { at: new Date().toISOString(), teams };
  await fs.mkdir(LOGOS, { recursive: true }); await atomic(path.join(LOGOS, 'index.json'), JSON.stringify(idx));
  return idx;
}
async function download(url, file) {
  const r = await fetch(url, { headers: { 'User-Agent': 'LeagueOffice/1.0' } });
  if (!r.ok) throw new Error(String(r.status));
  await atomic(file, Buffer.from(await r.arrayBuffer()));
}
async function syncLogos(force) {
  if (logoJob) return logoJob;
  logoJob = (async () => {
    await fs.mkdir(CUSTOM, { recursive: true });
    let idx = force ? null : await logoIndex();
    if (!idx) { sendAll('logos:progress', { stage: 'index' }); idx = await fetchIndex() }
    const todo = [];
    for (const t of idx.teams) { const f = path.join(LOGOS, t.id + '.png'); if (force || !fss.existsSync(f)) todo.push([t, f]) }
    let done = 0, failed = 0; const total = todo.length;
    const worker = async () => { while (todo.length) { const [t, f] = todo.shift(); try { await download(t.href, f) } catch { failed++ } done++; if (done % 10 === 0 || done === total) sendAll('logos:progress', { stage: 'files', done, total }) } };
    await Promise.all(Array.from({ length: 8 }, worker));
    await setSetting('logosAt', new Date().toISOString());
    const res = { ok: true, count: idx.teams.length, failed };
    sendAll('logos:progress', { stage: 'done', ...res });
    return res;
  })().catch(e => { const res = { ok: false, error: e.message || String(e) }; sendAll('logos:progress', { stage: 'error', ...res }); return res }).finally(() => { logoJob = null });
  return logoJob;
}
ipcMain.handle('logos:info', async () => {
  const idx = await logoIndex();
  let custom = [];
  try { custom = (await fs.readdir(CUSTOM)).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4)) } catch {}
  return { dir: pathToFileURL(LOGOS).href, index: idx ? idx.teams.map(({ href, dark, ...t }) => t) : null, custom, busy: !!logoJob };
});
ipcMain.handle('logos:sync', (_e, force) => syncLogos(!!force));
ipcMain.handle('logos:pick', async (e, key) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  await fs.mkdir(CUSTOM, { recursive: true });
  const k = String(key).replace(/[^\w-]/g, '');
  await fs.copyFile(r.filePaths[0], path.join(CUSTOM, k + '.png'));
  return k;
});
ipcMain.handle('logos:open', async () => { await fs.mkdir(LOGOS, { recursive: true }); shell.openPath(LOGOS) });

/* ---------- window ---------- */
function createWindow() {
  const win = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1040, minHeight: 640, show: false, backgroundColor: '#07090d',
    title: 'League Office', icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#07090d', symbolColor: '#e9edf5', height: 48 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  win.once('ready-to-show', () => { win.maximize(); win.show() });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' } });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url) } });
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F12' || (i.control && i.shift && i.key.toLowerCase() === 'i')) { win.webContents.toggleDevTools(); e.preventDefault() }
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault() }
    if (i.control && (i.key === '=' || i.key === '+')) { win.webContents.setZoomLevel(Math.min(3, win.webContents.getZoomLevel() + .5)); e.preventDefault() }
    if (i.control && i.key === '-') { win.webContents.setZoomLevel(Math.max(-3, win.webContents.getZoomLevel() - .5)); e.preventDefault() }
    if (i.control && i.key === '0') { win.webContents.setZoomLevel(0); e.preventDefault() }
  });
  /* let the page finish writing before the window closes */
  let closing = false;
  win.on('close', e => {
    if (closing) return; e.preventDefault(); closing = true;
    const done = () => { if (!win.isDestroyed()) win.destroy() };
    ipcMain.once('fs:closeReady', done); setTimeout(done, 5000);
    win.webContents.send('fs:flushRequest');
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}
Menu.setApplicationMenu(null);
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
