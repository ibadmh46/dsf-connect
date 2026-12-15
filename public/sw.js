const CACHE_NAME = 'dsf-connect-offline-v3';
const CORE_ASSETS = ['/', '/dsf-logo.jpg', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

function isCacheableAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/_next/image') ||
    url.pathname === '/' ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/dsf-logo.jpg' ||
    url.hostname.includes('supabase.co')
  );
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // পেজ লোড / নেভিগেশন হলে: আগে ক্যাশ থেকে দ্রুত দেখায় (MB না থাকলেও সাথে সাথে ঢুকবে), সাথে নেট থাকলে আপডেট নেয়
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('/').then((cachedRoot) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, clone);
                cache.put('/', response.clone());
              });
            }
            return response;
          })
          .catch(() => cachedRoot || caches.match(event.request));

        return cachedRoot || networkFetch;
      })
    );
    return;
  }

  if (!isCacheableAsset(url)) return;

  // স্ট্যাটিক ফাইল, লোগো ও Supabase ডেটা: ক্যাশ থাকলে অফলাইনে সাথে সাথে দেয়, নেট থাকলে আপডেট করে
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});