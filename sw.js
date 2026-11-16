// 토익 모바일 — 오프라인 캐시(서비스 워커). 버전이 바뀌면 새 캐시로 갈아탄다.
const VERSION = '1dc2ce939d';
const CACHE = 'toeic-' + VERSION;
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
               './icon-maskable.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache:'reload' — 브라우저의 HTTP 캐시(깃허브 페이지는 10분)를 건너뛰고 서버에서 새로 받는다.
  // 안 그러면 새 버전 서비스 워커가 옛 index.html 을 담아 업데이트해도 화면이 그대로다(시험에서 재현됨).
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, {cache: 'reload'})))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('toeic-') && k !== CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// 화면(index)은 인터넷이 되면 새로 받아 오고(최신 유지), 안 되면 저장해 둔 것으로 — 그 밖의 파일은 저장본 우선
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(hit => hit || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req)));
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
