const CACHE_PREFIX = 'ab-paradise-result-maker-';
const CACHE_NAME = 'ab-paradise-result-maker-v4-2';;
const APP_SHELL_RELATIVE_PATH = 'AB_Paradise_Result_Maker_v4.html';

const STATIC_ASSET_RELATIVE_PATHS = [
  'AB_Paradise_Result_Maker_v4.html',
  'manifest.json',
  'icon-192.png',
  'icon-512.png'
];

function getScopeBaseUrl() {
  const scope = (self.registration && self.registration.scope) || self.location.href;
  return scope.endsWith('/') ? scope : new URL('./', scope).href;
}

function getScopedUrl(relativePath) {
  const cleanPath = String(relativePath || '').replace(/^\.?\/+/, '');
  return new URL(cleanPath, getScopeBaseUrl()).href;
}

function getAppShellUrl() {
  return getScopedUrl(APP_SHELL_RELATIVE_PATH);
}

function getStaticAssetUrls() {
  return STATIC_ASSET_RELATIVE_PATHS.map((relPath) => getScopedUrl(relPath));
}

function createOfflineResponse() {
  return new Response(
    '<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Offline</title></head><body style="font-family: sans-serif; text-align: center; padding: 40px;"><h2>আপনি বর্তমানে অফলাইনে আছেন</h2><p>এই পৃষ্ঠাটি ক্যাশে পাওয়া যায়নি। অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করুন।</p></body></html>',
    {
      status: 503,
      statusText: 'Service Unavailable',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    }
  );
}

self.addEventListener('install', (event) => {
  const assetUrls = getStaticAssetUrls();

  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        assetUrls.map((assetUrl) =>
          fetch(assetUrl, { cache: 'no-cache' })
            .then((response) => {
              if (response && response.ok) {
                return cache.put(assetUrl, response);
              }
            })
            .catch(() => {
              // Ignore individual asset failure so installation succeeds
            })
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Do not intercept non-GET requests (such as POST or form submissions)
  if (request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(request.url);

  // Do not handle or cache cross-origin/external requests
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  const staticAssetUrlSet = new Set(getStaticAssetUrls());
  const normalizedRequestUrl = requestUrl.href;
  const isStaticAsset = staticAssetUrlSet.has(normalizedRequestUrl);

  // Do not cache unnecessary same-origin GET requests
  if (!isStaticAsset) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const appShellUrl = getAppShellUrl();
          const cachedShell = await cache.match(appShellUrl);
          return cachedShell || createOfflineResponse();
        })
      );
    }
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cachedResponse = await cache.match(normalizedRequestUrl);

      if (cachedResponse) {
        return cachedResponse;
      }

      try {
        const networkResponse = await fetch(request);
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          await cache.put(normalizedRequestUrl, networkResponse.clone());
        }
        return networkResponse;
      } catch (error) {
        if (request.mode === 'navigate') {
          const cache = await caches.open(CACHE_NAME);
          const appShellUrl = getAppShellUrl();
          const cachedShell = await cache.match(appShellUrl);
          return cachedShell || createOfflineResponse();
        }
        return createOfflineResponse();
      }
    })
  );
});
