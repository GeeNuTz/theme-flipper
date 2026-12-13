#!/usr/bin/env node
// Theme flipper — local dashboard.
//
//   node bin/serve.mjs            http://127.0.0.1:8790
//   THEMEFLIP_PORT=9000 node bin/serve.mjs
//
// Paste or drop a theme, pick a target format, copy the result. One file, no build step, no deps.
import http from 'node:http';
import { convert, detect } from '../src/formats.mjs';

const PORT = Number(process.env.THEMEFLIP_PORT) || 8790;
const HOST = process.env.THEMEFLIP_HOST || '127.0.0.1';

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const body = (req) => new Promise((resolve) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 4e6) req.destroy(); }); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } }); });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(PAGE);
  }

  if (url.pathname === '/api/convert' && req.method === 'POST') {
    const b = await body(req);
    const text = String(b.text || '');
    if (!text.trim()) return json(res, 400, { error: 'paste a theme first' });
    const target = String(b.target || 'css');
    if (!['css', 'flat', 'revenge', 'comfy'].includes(target)) return json(res, 400, { error: 'unknown target' });
    try {
      const out = convert(text, { filename: String(b.filename || ''), target, name: String(b.name || 'theme') });
      return json(res, 200, {
        from: out.from,
        target: out.target,
        notes: out.notes || [],
        value: typeof out.value === 'string' ? out.value : JSON.stringify(out.value, null, 2) + '\n',
      });
    } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
  }

  if (url.pathname === '/api/detect' && req.method === 'POST') {
    const b = await body(req);
    try { return json(res, 200, { format: detect(String(b.text || ''), String(b.filename || '')) }); }
    catch (e) { return json(res, 400, { error: String(e.message || e) }); }
  }

  return json(res, 404, { error: 'not found' });
});

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Theme flipper</title>
<style>
:root{--bg:#0b0f19;--panel:#141a26;--line:#232c3d;--text:#e6ebf5;--muted:#8b93b0;--brand:#7289da}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,sans-serif}
header{padding:14px 18px;border-bottom:1px solid var(--line);background:var(--panel);display:flex;gap:12px;align-items:center}
h1{font-size:16px;margin:0}main{padding:18px;max-width:1100px;margin:0 auto}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:14px}
textarea{width:100%;min-height:220px;background:#0d1421;border:1px solid var(--line);color:var(--text);
  border-radius:10px;padding:10px;font:12px/1.5 ui-monospace,monospace;resize:vertical}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}
button{background:var(--brand);color:#0b0f19;border:0;border-radius:8px;padding:8px 12px;font-weight:600;cursor:pointer}
button.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}
select{background:#0d1421;color:var(--text);border:1px solid var(--line);border-radius:8px;padding:8px}
.muted{color:var(--muted);font-size:12px}.note{color:#e0a44a;font-size:12px;margin-top:6px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:820px){.cols{grid-template-columns:1fr}}
</style></head><body>
<header><h1>🎛 Theme flipper</h1>
  <span class="muted" title="the formats this page understands">css · comfy · revenge · flat</span>

  <span class="muted" id="detected" style="margin-left:auto" title="what the pasted text was recognised as"></span>
</header>
<main>
  <div class="card">
    <div class="cols">
      <div>
        <label class="muted" title="paste a .theme.css, a ComfyUI palette JSON or a Revenge manifest">Source</label>
        <textarea id="src" title="paste here, or drop a file onto this box" placeholder="paste CSS / ComfyUI palette JSON / Revenge manifest, or drop a file here"></textarea>
      </div>
      <div>
        <label class="muted" title="the format you want out">Result</label>
        <textarea id="out" readonly title="converted output — press Copy to put it on the clipboard"></textarea>
      </div>
    </div>
    <div class="row">
      <select id="target" title="target format: css variables, flat palette, Revenge spec-2 manifest, or ComfyUI palette">
        <option value="css">→ CSS variables</option>
        <option value="flat">→ flat palette JSON</option>
        <option value="revenge">→ Revenge manifest</option>
        <option value="comfy">→ ComfyUI palette</option>
      </select>
      <button onclick="flip()" title="convert the source into the selected format">Flip</button>
      <button class="ghost" onclick="pickFile()" title="open a .css or .json theme from disk">Open file…</button>
      <button class="ghost" onclick="copyOut()" title="copy the result to the clipboard">Copy</button>
      <button class="ghost" onclick="downloadOut()" title="save the result with the right extension">Export</button>
      <button class="ghost" onclick="clearAll()" title="empty both boxes and forget the saved draft">Clear</button>
      <input type="file" id="file" accept=".css,.json,text/css,application/json" style="display:none" onchange="loadFile(this)">
      <span class="muted" id="msg"></span>
    </div>
    <div id="notes"></div>
  </div>
  <div class="card muted">
    The accent of a ComfyUI palette is its most saturated node-slot colour; CSS has no node slots, so that mapping is
    lossy by design and reports itself. A Revenge source keeps every semantic colour it had.
  </div>
</main>
<script>
const $ = (id) => document.getElementById(id);
const setMsg = (t, bad) => { $('msg').textContent = t || ''; $('msg').style.color = bad ? '#e0a44a' : '#8b93b0'; };

async function post(path, payload) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}

async function flip() {
  const text = $('src').value;
  if (!text.trim()) return setMsg('paste a theme first', true);
  try {
    const j = await post('/api/convert', { text, target: $('target').value });
    $('out').value = j.value;
    $('notes').innerHTML = (j.notes || []).map((n) => '<div class="note">' + n + '</div>').join('');
    setMsg(j.from + ' → ' + j.target);
  } catch (e) { setMsg(e.message, true); }
}

function copyOut() {
  $('out').select(); document.execCommand('copy'); setMsg('copied');
}

function downloadOut() {
  const v = $('out').value; if (!v) return setMsg('nothing to save', true);
  const t = $('target').value;
  const ext = t === 'css' ? 'css' : t === 'revenge' ? 'revenge.json' : t === 'comfy' ? 'comfy.json' : 'json';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([v], { type: 'text/plain' }));
  a.download = 'theme.' + ext; a.click(); URL.revokeObjectURL(a.href);
}

function pickFile() { $('file').click(); }

async function loadFile(input) {
  const f = input.files && input.files[0];
  if (!f) return;
  $('src').value = await f.text();
  $('src').dispatchEvent(new Event('input'));
  setMsg(f.name + ' — ' + f.size + ' bytes');
}

function clearAll() {
  $('src').value = ''; $('out').value = ''; $('notes').innerHTML = ''; setMsg('');
  try { localStorage.removeItem('tf_draft'); localStorage.removeItem('tf_target'); } catch {}
}

// A converter you close and reopen should still hold your work.
function saveDraft() {
  try {
    localStorage.setItem('tf_draft', $('src').value);
    localStorage.setItem('tf_target', $('target').value);
  } catch {}
}

(function restore() {
  try {
    const d = localStorage.getItem('tf_draft');
    const t = localStorage.getItem('tf_target');
    if (d) $('src').value = d;
    if (t) $('target').value = t;
  } catch {}
})();

$('src').addEventListener('input', async () => {
  saveDraft();
  const text = $('src').value;
  if (!text.trim()) return ($('detected').textContent = '');
  try { const j = await post('/api/detect', { text }); $('detected').textContent = 'detected: ' + j.format; } catch {}
});

$('target').addEventListener('change', saveDraft);
$('src').addEventListener('dragover', (e) => e.preventDefault());
$('src').addEventListener('drop', async (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0]; if (!f) return;
  $('src').value = await f.text();
  $('src').dispatchEvent(new Event('input'));
  setMsg(f.name + ' loaded');
});
</script></body></html>`;

server.listen(PORT, HOST, () => {
  console.log(`Theme flipper: http://${HOST}:${PORT}`);
});
