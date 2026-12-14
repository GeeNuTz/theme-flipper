// Download a theme file. Size-capped, time-limited, and — for links that come from Telegram —
// refused when the host is on the local network, so a chat message cannot make this machine read
// its own router page or another device on the LAN.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const LIMIT = 3 * 1024 * 1024;

function privateAddress(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:127.') || v.startsWith('::ffff:10.') || v.startsWith('::ffff:192.168.');
}

export async function fetchText(url, { allowPrivate = false, agent = 'theme-flipper' } = {}) {
  let u;
  try { u = new URL(String(url).trim()); } catch { throw new Error('that is not a link'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('only http(s) links');
  if (!allowPrivate) {
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((x) => x.address);
    if (!addrs.length) throw new Error(`cannot resolve ${host}`);
    if (addrs.some(privateAddress)) throw new Error('links to the local network are not fetched');
  }
  const r = await fetch(u, { headers: { 'user-agent': agent }, redirect: allowPrivate ? 'follow' : 'manual', signal: AbortSignal.timeout(20000) });
  if (!allowPrivate && r.status >= 300 && r.status < 400) {
    const next = r.headers.get('location');
    if (!next) throw new Error(`that link answered ${r.status}`);
    return fetchText(new URL(next, u).href, { allowPrivate, agent });     // every hop is checked again
  }
  if (!r.ok) throw new Error(`that link answered ${r.status}`);
  const len = Number(r.headers.get('content-length') || 0);
  if (len > LIMIT) throw new Error('file is too large (3 MB limit)');
  const reader = r.body.getReader();
  const chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT) { try { await reader.cancel(); } catch { /* closed */ } throw new Error('file is too large (3 MB limit)'); }
    chunks.push(value);
  }
  const name = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || 'theme');
  return { text: Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8'), name, url: u.href };
}
