/* ==========================================================================
   시아학습앱 오프라인 PWA Service Worker (sw.js)
   - 안드로이드(Chrome) · 아이폰(Safari) 홈 화면 앱 100% 오프라인 구동 지원
   - 앱 본체(index.html, manifest.json, icons) + 웹폰트(Google Fonts / Pretendard) 캐싱
   - Firebase Auth / Firestore 요청은 절대 캐시하지 않고 실시간 네트워크 통신 유지
   ========================================================================== */

const CACHE_VERSION = 'sia-study-pwa-20261224-143917';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

const FONT_ORIGINS = [
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
  'https://cdn.jsdelivr.net'
];

const BYPASS_ORIGINS = [
  'https://identitytoolkit.googleapis.com',
  'https://securetoken.googleapis.com',
  'https://firestore.googleapis.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Firebase Auth / Firestore 등 API 호출은 캐시 우회
  if (BYPASS_ORIGINS.some((o) => url.origin === o)) {
    return;
  }

  // 웹폰트(Google Fonts / Pretendard): 캐시 우선 + 백그라운드 갱신
  if (FONT_ORIGINS.some((o) => url.origin === o)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then((cache) =>
        cache.match(req).then((cached) => {
          const fetched = fetch(req).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => cached);
          return cached || fetched;
        })
      )
    );
    return;
  }

  // 동일 출처 앱 리소스: 네트워크 우선(최신 업데이트 반영) ➔ 오프라인 시 캐시 반환
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') return caches.match('./index.html');
            return new Response('오프라인 상태입니다.', { status: 503, statusText: 'Offline' });
          })
        )
    );
  }
});
