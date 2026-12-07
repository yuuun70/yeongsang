/* 앱 화면 파일을 기기에 보관 → 인터넷 없이도 열림. 새 버전은 다음에 열 때 적용. 버전 20261207-173508 */
const V = 'yeongsang-20261207-173508', SHELL = ["index.html", "app.js", "gauth.js", "store_drive.js", "viewer_template.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;      // 구글 요청은 그대로 통과
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, {ignoreSearch: true});
    const net = fetch(e.request).then(r => { if (r.ok && SHELL.includes(u.pathname.split('/').pop() || 'index.html')) c.put(u.pathname, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
