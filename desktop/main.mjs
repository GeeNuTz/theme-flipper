// Theme flipper desktop — the same dashboard in a window.
//
// Starts bin/serve.mjs as a child process and loads its page: one UI, one engine.
//  - library and settings live in the user's profile (app.getPath('userData')/data), passed as
//    THEMEFLIP_DATA, so they survive updates (an installed app's own folder is read-only)
//  - the packaged app finds bin/ and src/ in its resources (electron-builder extraResources)
//  - a free port is used if 8790 is taken, and the window waits until the server answers
//  - the optional Telegram bot runs inside that child, so it lives exactly as long as the window app
import { app, BrowserWindow, shell, dialog } from 'electron';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = [
  join(process.resourcesPath || '', 'app-src', 'bin', 'serve.mjs'),   // packaged
  join(HERE, '..', 'bin', 'serve.mjs'),                                 // npm start from the repo
].find((p) => existsSync(p));

let child = null;
let win = null;
let port = Number(process.env.THEMEFLIP_PORT) || 8790;

function freePort(wanted) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => { const p2 = createServer(); p2.listen(0, '127.0.0.1', () => { const { port: p } = p2.address(); p2.close(() => resolve(p)); }); });
    probe.listen(wanted, '127.0.0.1', () => probe.close(() => resolve(wanted)));
  });
}

async function startServer() {
  port = await freePort(port);
  child = spawn(process.execPath, [SERVER], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      THEMEFLIP_PORT: String(port),
      THEMEFLIP_HOST: '127.0.0.1',
      THEMEFLIP_DATA: process.env.THEMEFLIP_DATA || join(app.getPath('userData'), 'data'),
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${port}/api/status`); if (r.status < 500) return true; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, backgroundColor: '#0b0f19', title: 'Theme flipper',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  await win.loadURL(`http://127.0.0.1:${port}/`);
  win.on('closed', () => { win = null; });
}

app.whenReady().then(async () => {
  if (!SERVER) { dialog.showErrorBox('Theme flipper', 'bin/serve.mjs is missing from this build.'); app.quit(); return; }
  if (!(await startServer())) { dialog.showErrorBox('Theme flipper', 'The converter did not start. Run "node bin/serve.mjs" in a terminal to see why.'); app.quit(); return; }
  await createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});

// one window, one server: a second launch focuses the first instead of starting another bot
if (!app.requestSingleInstanceLock()) app.quit();
else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { try { child?.kill(); } catch { /* already gone */ } });
