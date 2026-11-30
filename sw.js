/* Ruhepol Service Worker: App-Hülle offline, Audio mit Range-Unterstützung (Safari). */
const SHELL = 'ruhepol-shell-v1';
const AUDIO = 'ruhepol-audio';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'sessions/sessions.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ruhepol-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('.m4a')) { e.respondWith(audioResponse(e.request)); return; }
  if (url.pathname.endsWith('sessions.json')) { e.respondWith(networkFirst(e.request)); return; }
  e.respondWith(staleWhileRevalidate(e.request));
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) cache.put(req.url.split('?')[0], res.clone());
    return res;
  } catch (err) {
    return (await cache.match(req, { ignoreSearch: true })) || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL);
  const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  const fresh = fetch(req).then(res => { if (res.ok) cache.put(req.mode === 'navigate' ? './' : req, res.clone()); return res; });
  if (cached) { fresh.catch(() => {}); return cached; }
  return fresh.catch(async () => (await cache.match('./')) || Response.error());
}

// Safari fordert Audio in Teilstücken an (Range). Wir halten die ganze Datei im Cache
// und schneiden die verlangten Bytes selbst heraus.
async function audioResponse(req) {
  const cache = await caches.open(AUDIO);
  let res = await cache.match(req.url);
  if (!res) {
    try {
      const full = await fetch(req.url);
      if (full.status !== 200) return full;
      await cache.put(req.url, full.clone());
      res = full;
    } catch (err) {
      return Response.error();
    }
  }
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const size = buf.byteLength;
  let start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2] || '0', 10));
  let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
  end = Math.min(end, size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: { 'Content-Type': 'audio/mp4', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' },
  });
}
