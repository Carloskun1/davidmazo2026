importScripts('./includes/js/offlineConfig.js');

var OFFLINE_SW_CACHE_NAME = offlineGetCacheName();

function offlineCleanupOldCaches() {
    return caches.keys().then(function (names) {
        return Promise.all(names.map(function (name) {
            if (name.indexOf('dcm-webkit-host-') === 0 && name !== OFFLINE_SW_CACHE_NAME) {
                return caches.delete(name);
            }
        }));
    });
}

self.addEventListener('install', function (event) {
    // Update Cache populates the cache with real byte progress; precaching here
    // would download the same UI resources twice on the first update.
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        offlineCleanupOldCaches().then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('message', function (event) {
    var data = event.data || {};
    if (data.type === 'SKIP_WAITING') {
        self.skipWaiting();
        offlineCleanupOldCaches();
    }
});

function offlineCanonicalNavigationUrl(requestUrl) {
    var scope = new URL(self.registration.scope);
    var url = new URL(requestUrl);
    var scopePath = scope.pathname;
    var path = url.pathname.indexOf(scopePath) === 0 ? url.pathname.slice(scopePath.length) : '';
    if (!path || path.charAt(path.length - 1) === '/') path += 'index.html';
    return new URL(path, scope).href;
}

function offlineIsFreshnessSensitive(url) {
    return /\.(?:html|css|js|json)$/i.test(url.pathname);
}

self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return;
    // Cache update requests must always reach the network (no-store).
    if (request.cache === 'no-store') return;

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
                    var cacheKey = offlineCanonicalNavigationUrl(request.url);
                    caches.open(OFFLINE_SW_CACHE_NAME).then(function (cache) {
                        cache.put(cacheKey, copy);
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
            if (cached) {
                if (offlineIsFreshnessSensitive(url)) {
                    // Stale-while-revalidate keeps online updates flowing without
                    // delaying page load; offline keeps serving the cached copy.
                    fetch(request).then(function (response) {
                        if (response && response.ok && (response.type === 'basic' || response.type === 'default')) {
                            var copy = response.clone();
                            caches.open(OFFLINE_SW_CACHE_NAME).then(function (cache) {
                                cache.put(request, copy);
                            });
                        }
                    }).catch(function () {});
                }
                return cached;
            }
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
