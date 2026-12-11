// 토익 모바일 — 오프라인 캐시(서비스 워커). 버전이 바뀌면 새 캐시로 갈아탄다.
const VERSION = 'e37ae10084';
const CACHE = 'toeic-' + VERSION;
// 음원은 따로 — 버전이 바뀌어도 지우지 않는다(파일 이름이 내용 해시라 내용이 바뀌면 이름도 바뀐다)
const AUDIO_CACHE = 'toeic-audio-1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
               './icon-maskable.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache:'reload' — 브라우저의 HTTP 캐시(깃허브 페이지는 10분)를 건너뛰고 서버에서 새로 받는다.
  // 안 그러면 새 버전 서비스 워커가 옛 index.html 을 담아 업데이트해도 화면이 그대로다(시험에서 재현됨).
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, {cache: 'reload'})))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('toeic-') && k !== CACHE && k !== AUDIO_CACHE && k !== STATE_CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// 화면(index)은 인터넷이 되면 새로 받아 오고(최신 유지), 안 되면 저장해 둔 것으로 — 그 밖의 파일은 저장본 우선
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 음원: 저장본 우선, 없으면 받아서 저장
  if (new URL(req.url).pathname.includes('/audio/')) {
    e.respondWith(caches.open(AUDIO_CACHE).then(c => c.match(req, {ignoreSearch: true}).then(hit => hit ||
      fetch(req).then(r => { if (r.ok && r.status === 200) c.put(req, r.clone()); return r; }))));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(hit => hit || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req)));
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// ── 휴대폰 알림 ──────────────────────────────────────────
// 화면이 적어 둔 요약(오늘 최소 목표를 채웠나·알림 시각)만 본다. 하루에 한 번만 알린다.
const STATE_CACHE = 'toeic-state-1';
const DAY_START = 4;
function dayKey(t){ const d = new Date((t || Date.now()) - DAY_START * 3600e3);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
async function remind(){
  const c = await caches.open(STATE_CACHE);
  const hit = await c.match('__status'); if (!hit) return;
  const st = await hit.json();
  if (!st.on || !st.remindAt) return;
  const today = dayKey(), now = new Date();
  const [h, m] = st.remindAt.split(':').map(Number);
  const late = now.getHours() * 60 + now.getMinutes() >= h * 60 + m || now.getHours() < DAY_START;
  const done = st.day === today && st.done;
  if (!late || done) return;
  const last = await c.match('__notified'); if (last && (await last.text()) === today) return;
  // 요약은 마지막으로 앱을 쓴 날 기준이다. 어제 공부하고 오늘 아직 안 열었으면 연속이 걸려 있다.
  const started = st.day === today && st.today;
  const risk = st.streak > 0 && ((st.day === today && !st.today) || (st.day === dayKey(Date.now() - 864e5) && st.today));
  const body = !started && risk ? `오늘 안 하면 🔥 ${st.streak}일 연속이 끊겨요. 5분만 해요.`
    : started ? `최소 목표(단어 ${st.needC} + 문제 ${st.needQ})까지 조금 남았어요.` : `오늘 아직이에요 — 단어 ${st.needC} + 문제 ${st.needQ}, 5분이면 돼요.`;
  await self.registration.showNotification('토익 스터디', {body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'toeic-remind',
                                                           data: {url: './#home'}});
  await c.put('__notified', new Response(today));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'toeic-remind') e.waitUntil(remind()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    for (const w of list) if ('focus' in w) return w.focus();
    return self.clients.openWindow('./#home');
  }));
});
