// Theme flipper desktop — the same converter in a window.
//
// Starts bin/serve.mjs in-process and loads that page: one UI, one module, no second implementation.
import { app, BrowserWindow, shell } from 'electron';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = join(HERE, '..', 'bin', 'serve.mjs');
const PORT = process.env.THEMEFLIP_PORT || '8790';

let child = null;
let win = null;

app.whenReady().then(async () => {
  child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', THEMEFLIP_PORT: PORT },
    stdio: 'ignore',
  });
  await new Promise((r) => setTimeout(r, 800));

  win = new BrowserWindow({
    width: 1200, height: 780, backgroundColor: '#0b0f19', title: 'Theme flipper',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  await win.loadURL(`http://127.0.0.1:${PORT}/`);
  win.on('closed', () => { win = null; });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { try { child?.kill(); } catch {} });
