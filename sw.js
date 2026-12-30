/* Speak Up: keeps a copy of the page on the device, so it opens without internet.
   Only this site's own files and its fonts are stored. Requests to the AI are never touched or stored.
   The build replaces __VERSION__, so phones and tablets pick up the new files after an update. */
const CACHE = 'speak-up-f420d611be10', FONTS = 'speak-up-fonts';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
// Only this app's own old copies are removed: other apps at the same address keep theirs.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('speak-up-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* The page: the newest copy when the internet answers within 4 seconds, otherwise the stored one. */
async function page(e) {
  const c = await caches.open(CACHE), stored = await c.match('./index.html');
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(async res => {
    if (!res.ok) return null;
    if (res.redirected) return Response.redirect(res.url);
    await Promise.all([c.put('./index.html', res.clone()), c.put('./', res.clone())]);
    return res;
  }).catch(() => null);
  if (!stored) return (await net) || Response.error();
  const first = await Promise.race([net, new Promise(r => setTimeout(() => r(null), 4000))]);
  if (first) return first;
  e.waitUntil(net);
  return stored;
}
/* Everything else: the stored copy at once, refreshed in the background. */
async function asset(e, name) {
  const c = await caches.open(name), hit = await c.match(e.request);
  const net = fetch(e.request).then(res => { if (res && res.ok) c.put(e.request, res.clone()); return res; }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), own = url.origin === self.location.origin;
  if (own && req.mode === 'navigate') e.respondWith(page(e));
  else if (own) e.respondWith(asset(e, CACHE));
  else if (FONT_HOSTS.includes(url.hostname)) e.respondWith(asset(e, FONTS));
});
