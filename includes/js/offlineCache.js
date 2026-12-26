// Offline cache controller.
// Uses the Service Worker + Cache API on modern browsers and AppCache on PS4.
// Keep syntax ES5-compatible so the PS4 WebKit can parse this file.
var OFFLINE_MARKER_KEY = 'dcmOfflineCacheMarker';

function offlineReadMarker() {
    var raw = storage.getString(OFFLINE_MARKER_KEY, '');
    if (!raw) return null;
    try {
        var data = JSON.parse(raw);
        return (data && typeof data === 'object') ? data : null;
    } catch (e) {
        return null;
    }
}

function offlineWriteMarker(mode, fwVersion, cachePage) {
    storage.set(OFFLINE_MARKER_KEY, {
        version: String(OFFLINE_CACHE_VERSION),
        mode: mode,
        firmware: (fwVersion === null || fwVersion === undefined) ? '' : String(fwVersion),
        cachePage: cachePage || '',
        time: Date.now()
    });
}

function offlineIsSwSupported() {
    return typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'caches' in window &&
        typeof isPS4Console === 'function' && !isPS4Console();
}

function offlineSetIndicator(text, state) {
    var el = document.getElementById('offlineStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'offline-status' + (text ? ' is-visible ' + (state || '') : '');
}

function offlineVerifySwUiCache(callback) {
    if (!offlineIsSwSupported()) { callback(false); return; }
    var baseUrl = offlineGetBaseUrl(window.location.href);
    var urls = offlineGetUiUrls(baseUrl);
    caches.open(offlineGetCacheName()).then(function (cache) {
        var checks = [];
        for (var i = 0; i < urls.length; i++) {
            checks.push(cache.match(urls[i]).then(function (response) {
                return !!(response && response.ok !== false);
            }));
        }
        return Promise.all(checks);
    }).then(function (results) {
        var ok = true;
        for (var i = 0; i < results.length; i++) {
            if (!results[i]) { ok = false; break; }
        }
        callback(ok);
    }).catch(function () {
        callback(false);
    });
}

function offlineUpdateIndicator() {
    var el = document.getElementById('offlineStatus');
    if (!el) return;
    var marker = offlineReadMarker();

    if (!marker) {
        offlineSetIndicator('', '');
        return;
    }

    if (String(marker.version) !== String(OFFLINE_CACHE_VERSION)) {
        offlineSetIndicator('Cache v' + OFFLINE_CACHE_VERSION + ' update needed', 'is-warn');
        return;
    }

    if (offlineIsSwSupported()) {
        offlineVerifySwUiCache(function (ok) {
            if (ok) offlineSetIndicator('Offline ready · v' + OFFLINE_CACHE_VERSION, 'is-ready');
            else offlineSetIndicator('Offline cache incomplete', 'is-warn');
        });
        return;
    }

    if (window.applicationCache) {
        if (window.applicationCache.status !== 0) {
            offlineSetIndicator('Offline ready · v' + OFFLINE_CACHE_VERSION, 'is-ready');
        } else {
            offlineSetIndicator('', '');
        }
    }
}

function offlineInitSupport() {
    if (offlineIsSwSupported()) {
        try {
            navigator.serviceWorker.register('./sw.js').catch(function () {});
        } catch (e) {}
    }
    offlineUpdateIndicator();
}

function offlineVerifyManifest(manifestUrl, baseUrl, callback) {
    var xhr = new XMLHttpRequest();
    var url = manifestUrl + (manifestUrl.indexOf('?') >= 0 ? '&' : '?') + 'verify=' + Date.now();
    xhr.open('GET', url, true);
    xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var statusOk = (xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText);
        if (!statusOk) {
            callback('Could not read cache manifest (HTTP ' + xhr.status + ').', { httpStatus: xhr.status });
            return;
        }
        if (!xhr.responseText) {
            callback('Cache manifest is empty.', {});
            return;
        }
        var manifest = offlineParseManifest(xhr.responseText, manifestUrl);
        if (String(manifest.version) !== String(OFFLINE_CACHE_VERSION)) {
            callback(
                'Cache manifest version mismatch: expected v' + OFFLINE_CACHE_VERSION +
                ', found v' + (manifest.version || 'none') + '.',
                { expected: String(OFFLINE_CACHE_VERSION), found: manifest.version }
            );
            return;
        }
        var coverage = offlineCheckManifestCoverage(manifest, baseUrl);
        if (coverage.malformed.length) {
            callback(
                'Cache manifest has malformed resource URL(s): ' +
                coverage.malformed.slice(0, 3).join(', '),
                { malformed: coverage.malformed }
            );
            return;
        }
        if (coverage.missing.length) {
            callback(
                'Cache incomplete: ' + coverage.missing.length +
                ' required resource(s) are missing from the manifest (' +
                coverage.missing.slice(0, 3).join(', ') +
                (coverage.missing.length > 3 ? ', ...' : '') + ').',
                { missing: coverage.missing }
            );
            return;
        }
        callback(null, { version: String(OFFLINE_CACHE_VERSION), manifest: manifest });
    };
    xhr.onerror = function () {
        callback('Could not read cache manifest (network error).', { offline: true });
    };
    xhr.send();
}

function offlineRunAppCacheUpdate(options) {
    var baseUrl = offlineGetBaseUrl(window.location.href);
    var targetPage = options.targetPage;
    if (!targetPage) {
        options.onError('No cache package was found for this firmware.', { unsupportedFirmware: true });
        return;
    }
    if (navigator.onLine === false) {
        options.onError(
            'No internet connection. Connect to the internet and try again to update the offline cache.',
            { offline: true }
        );
        return;
    }

    var manifestUrl = offlineResolveUrl(baseUrl, offlineGetManifestPath(targetPage));
    var frame = document.getElementById(options.frameId || 'cacheFrame');
    if (!frame) {
        options.onError('Cache frame not found.', {});
        return;
    }

    var finished = false;
    var firstResponseTimer = null;

    function clearTimer() {
        if (firstResponseTimer) {
            clearTimeout(firstResponseTimer);
            firstResponseTimer = null;
        }
    }

    function finishError(message, details) {
        if (finished) return;
        finished = true;
        clearTimer();
        window.removeEventListener('message', onMessage, false);
        options.onError(message, details || {});
    }

    function finishOk(info) {
        if (finished) return;
        finished = true;
        clearTimer();
        window.removeEventListener('message', onMessage, false);
        options.onComplete(info);
    }

    function verifyAndFinish(mode) {
        options.onStatus('Verifying cached resources...', 90);
        offlineVerifyManifest(manifestUrl, baseUrl, function (err, result) {
            if (err) {
                finishError(err, result || {});
                return;
            }
            offlineWriteMarker('appcache', options.fwVersion, targetPage);
            finishOk({
                version: String(OFFLINE_CACHE_VERSION),
                mode: 'appcache',
                status: mode
            });
        });
    }

    function onMessage(event) {
        if (frame.contentWindow && event.source && event.source !== frame.contentWindow) return;
        var data = event.data;
        if (!data || !data.type) return;
        clearTimer();

        if (data.type === 'CACHE_CHECKING') {
            options.onStatus('Checking cache manifest...', 15);
        } else if (data.type === 'CACHE_DOWNLOADING') {
            options.onStatus('Downloading cache resources...', 35);
        } else if (data.type === 'CACHE_PROGRESS') {
            if (data.percent >= 0) {
                options.onStatus('Caching resources... ' + data.percent + '%', 35 + Math.round(data.percent * 0.5));
            } else if (data.loaded && data.total) {
                options.onStatus('Caching resources... (' + data.loaded + ' of ' + data.total + ')', 55);
            } else {
                options.onStatus('Caching resources...', 55);
            }
        } else if (data.type === 'CACHE_COMPLETE' || data.type === 'CACHE_UPDATED') {
            verifyAndFinish('complete');
        } else if (data.type === 'CACHE_UP_TO_DATE') {
            verifyAndFinish('up-to-date');
        } else if (data.type === 'CACHE_ERROR') {
            var offline = data.offline === true || navigator.onLine === false;
            if (offline) {
                finishError(
                    'No internet connection. The cache could not be updated; the host will keep using the previous cached version.',
                    { offline: true }
                );
            } else {
                finishError('Cache update failed: ' + (data.reason || 'Unknown error'), {
                    reason: data.reason,
                    status: data.status
                });
            }
        }
    }

    window.addEventListener('message', onMessage, false);

    firstResponseTimer = setTimeout(function () {
        finishError(
            'Cache module did not respond. Check your internet connection and try again.',
            { timeout: true }
        );
    }, 25000);

    options.onStatus('Starting cache for firmware ' + (options.fwVersion || 'unknown') + '...', 8);
    try {
        frame.src = targetPage;
    } catch (e) {
        finishError('Could not start the cache module: ' + (e && e.message ? e.message : 'unknown error'), {});
    }
}

function offlineFindFailingUrls(urls, callback) {
    var failures = [];
    var index = 0;
    function next() {
        if (index >= urls.length || failures.length >= 12) {
            callback(failures);
            return;
        }
        var url = urls[index++];
        fetch(url, { cache: 'no-store' }).then(function (response) {
            if (!response.ok) failures.push(url + ' (HTTP ' + response.status + ')');
        }).catch(function () {
            failures.push(url + ' (network error)');
        }).then(next);
    }
    next();
}

function offlineRunSwUpdate(options) {
    var baseUrl = offlineGetBaseUrl(window.location.href);
    var targetPage = options.targetPage || './includes/caches/cachePayloads.html';
    if (navigator.onLine === false) {
        options.onError(
            'No internet connection. Connect to the internet and try again to update the offline cache.',
            { offline: true }
        );
        return;
    }

    var manifestUrl = offlineResolveUrl(baseUrl, offlineGetManifestPath(targetPage));
    options.onStatus('Registering offline service...', 5);

    function proceed(registration) {
        options.onStatus('Reading cache manifest...', 15);
        fetch(manifestUrl + '?verify=' + Date.now(), { cache: 'no-store' }).then(function (response) {
            if (!response.ok) throw new Error('manifest HTTP ' + response.status);
            return response.text();
        }).then(function (text) {
            var manifest = offlineParseManifest(text, manifestUrl);
            if (String(manifest.version) !== String(OFFLINE_CACHE_VERSION)) {
                throw new Error(
                    'Cache manifest version mismatch: expected v' + OFFLINE_CACHE_VERSION +
                    ', found v' + (manifest.version || 'none') + '.'
                );
            }
            var coverage = offlineCheckManifestCoverage(manifest, baseUrl);
            if (coverage.malformed.length) {
                throw new Error('Cache manifest has malformed resource URL(s): ' + coverage.malformed.slice(0, 3).join(', '));
            }
            if (coverage.missing.length) {
                throw new Error(
                    'Cache incomplete: ' + coverage.missing.length +
                    ' required resource(s) are missing from the manifest (' +
                    coverage.missing.slice(0, 3).join(', ') + ').'
                );
            }

            var urls = offlineGetUiUrls(baseUrl);
            var seen = {};
            for (var i = 0; i < urls.length; i++) seen[urls[i]] = true;
            for (var j = 0; j < manifest.entries.length; j++) {
                var entry = offlineStripHash(manifest.entries[j]);
                if (!seen[entry]) {
                    seen[entry] = true;
                    urls.push(entry);
                }
            }

            options.onStatus('Saving ' + urls.length + ' resources for offline use...', 35);
            return caches.open(offlineGetCacheName()).then(function (cache) {
                return cache.addAll(urls).then(function () {
                    options.onStatus('Verifying cached resources...', 85);
                    return Promise.all(urls.map(function (url) {
                        return cache.match(url).then(function (response) {
                            return { url: url, ok: !!(response && response.ok !== false) };
                        });
                    })).then(function (checks) {
                        var missing = [];
                        for (var k = 0; k < checks.length; k++) {
                            if (!checks[k].ok) missing.push(checks[k].url);
                        }
                        if (missing.length) {
                            throw new Error(
                                'Cache incomplete: ' + missing.length +
                                ' resource(s) could not be verified (' + missing.slice(0, 3).join(', ') + ').'
                            );
                        }
                        offlineWriteMarker('sw', options.fwVersion, targetPage);
                        if (registration && registration.waiting) {
                            try { registration.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
                        }
                        options.onComplete({
                            version: String(OFFLINE_CACHE_VERSION),
                            mode: 'sw',
                            status: 'complete'
                        });
                    });
                }).catch(function (cacheError) {
                    return new Promise(function (resolve) {
                        offlineFindFailingUrls(urls, function (failures) {
                            var message = 'Cache update failed: ' + (cacheError && cacheError.message ? cacheError.message : 'download error');
                            if (failures.length) {
                                message += ' Failing resource(s): ' + failures.slice(0, 5).join(', ') +
                                    (failures.length > 5 ? ', ...' : '');
                            }
                            options.onError(message, { failures: failures });
                            resolve();
                        });
                    });
                });
            });
        }).catch(function (err) {
            if (err && err.__reported) return;
            var isOffline = navigator.onLine === false || (err && /network error|Failed to fetch/i.test(String(err.message || err)));
            options.onError(
                isOffline
                    ? 'No internet connection. The cache could not be updated; the host will keep using the previous cached version.'
                    : (err && err.message ? err.message : 'Cache update failed.'),
                { offline: isOffline }
            );
        });
    }

    try {
        navigator.serviceWorker.register('./sw.js').then(proceed).catch(function (err) {
            if (navigator.serviceWorker.controller) {
                proceed(null);
            } else {
                options.onError(
                    'Offline cache is unavailable: Service Worker registration failed (' +
                    (err && err.message ? err.message : 'insecure context') +
                    '). Use HTTPS or localhost.',
                    { swError: true }
                );
            }
        });
    } catch (e) {
        options.onError('Offline cache is unavailable: ' + (e && e.message ? e.message : 'Service Worker unsupported'), {});
    }
}

function offlineRunCacheUpdate(options) {
    var opts = options || {};
    if (typeof opts.onStatus !== 'function') opts.onStatus = function () {};
    if (typeof opts.onComplete !== 'function') opts.onComplete = function () {};
    if (typeof opts.onError !== 'function') opts.onError = function () {};

    if (offlineIsSwSupported()) {
        offlineRunSwUpdate(opts);
        return;
    }
    if (typeof window !== 'undefined' && window.applicationCache) {
        offlineRunAppCacheUpdate(opts);
        return;
    }
    opts.onError('Offline caching is not supported in this browser.', { unsupported: true });
}
