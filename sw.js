importScripts('./includes/js/offlineConfig.js');

var OFFLINE_SW_CACHE_NAME = offlineGetCacheName();

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(OFFLINE_SW_CACHE_NAME).then(function (cache) {
            return cache.addAll(offlineGetUiUrls(self.registration.scope));
        }).then(function () {
            return self.skipWaiting();
        })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (names) {
            return Promise.all(names.map(function (name) {
                if (name.indexOf('dcm-webkit-host-') === 0 && name !== OFFLINE_SW_CACHE_NAME) {
                    return caches.delete(name);
                }
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('message', function (event) {
    var data = event.data || {};
    if (data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return;

    var url;
    try {
        url = new URL(request.url);
    } catch (e) {
        return;
    }
    var scopeUrl = new URL(self.registration.scope);
    if (url.origin !== scopeUrl.origin || request.url.indexOf(self.registration.scope) !== 0) return;

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).then(function (response) {
                if (response && response.ok) {
                    var copy = response.clone();
                    caches.open(OFFLINE_SW_CACHE_NAME).then(function (cache) {
                        cache.put(request, copy);
                    });
                }
                return response;
            }).catch(function () {
                return caches.match(request, { ignoreSearch: true }).then(function (cached) {
                    if (cached) return cached;
                    return caches.match(new URL('./index.html', self.registration.scope).href);
                }).then(function (cached) {
                    if (cached) return cached;
                    return caches.match(new URL('./', self.registration.scope).href);
                }).then(function (cached) {
                    if (cached) return cached;
                    return new Response('Offline', { status: 503, statusText: 'Offline' });
                });
            })
        );
        return;
    }

    event.respondWith(
        caches.match(request).then(function (cached) {
            if (cached) return cached;
            return fetch(request).then(function (response) {
                if (response && response.ok && (response.type === 'basic' || response.type === 'default')) {
                    var copy = response.clone();
                    caches.open(OFFLINE_SW_CACHE_NAME).then(function (cache) {
                        cache.put(request, copy);
                    });
                }
                return response;
            });
        })
    );
});
