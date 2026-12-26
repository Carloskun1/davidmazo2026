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
    var urls = offlineGetEssentialUiUrls(baseUrl);
    var seen = {};
    for (var u = 0; u < urls.length; u++) seen[urls[u]] = true;
    var meta = offlineReadMeta(baseUrl);
    if (meta && meta.resources) {
        for (var key in meta.resources) {
            if (!Object.prototype.hasOwnProperty.call(meta.resources, key)) continue;
            var resolved = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(key) ? key : offlineResolveUrl(baseUrl, key);
            resolved = offlineCanonicalUrl(resolved);
            if (!seen[resolved]) {
                seen[resolved] = true;
                urls.push(resolved);
            }
        }
    }
    caches.open(offlineGetCacheName()).then(function (cache) {
        return Promise.all(urls.map(function (url) {
            return cache.match(url).then(function (response) {
                return !!(response && response.ok !== false);
            });
        }));
    }).then(function (results) {
        var ok = results.length > 0;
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
                var detail = (typeof data.loaded === 'number' && data.total) ? ' (' + data.loaded + '/' + data.total + ')' : '';
                options.onStatus('Caching resources... ' + data.percent + '%' + detail, 35 + Math.round(data.percent * 0.6));
            } else if (typeof data.loaded === 'number' && data.total) {
                options.onStatus('Caching resources... (' + data.loaded + '/' + data.total + ')', 35);
            } else {
                options.onStatus('Caching resources...', 35);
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

var OFFLINE_META_KEY = 'dcmOfflineResourceMeta';

function offlineReadMeta(baseUrl) {
    try {
        var raw = localStorage.getItem(OFFLINE_META_KEY);
        if (!raw) return null;
        var data = JSON.parse(raw);
        if (!data || String(data.version) !== String(OFFLINE_CACHE_VERSION)) return null;
        if (!data.resources || typeof data.resources !== 'object') return null;
        if (data.baseUrl && baseUrl && data.baseUrl !== baseUrl) return null;
        return data;
    } catch (e) {
        return null;
    }
}

function offlineWriteMeta(meta) {
    try {
        localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(meta));
        return true;
    } catch (e) {
        return false;
    }
}

function offlineFormatBytes(bytes) {
    var value = Number(bytes) || 0;
    if (value < 1024) return Math.round(value) + ' B';
    if (value < 1048576) return (value / 1024).toFixed(1) + ' KB';
    return (value / 1048576).toFixed(2) + ' MB';
}

function offlineFetchResourceIndex(baseUrl) {
    var indexUrl = offlineResolveUrl(baseUrl, OFFLINE_RESOURCE_INDEX_PATH);
    indexUrl += (indexUrl.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
    return fetch(indexUrl, { cache: 'no-store' }).then(function (response) {
        if (!response || !response.ok) return null;
        return response.json();
    }).then(function (data) {
        if (!data || String(data.version) !== String(OFFLINE_CACHE_VERSION)) return null;
        if (!data.resources || typeof data.resources !== 'object') return null;
        var map = {};
        for (var key in data.resources) {
            if (!Object.prototype.hasOwnProperty.call(data.resources, key)) continue;
            var info = data.resources[key];
            if (!info || typeof info.hash !== 'string' || typeof info.size !== 'number') continue;
            map[offlineNormalizeResourcePath(key)] = { hash: info.hash, size: info.size };
        }
        return map;
    }).catch(function () {
        return null;
    });
}

function offlineBuildUpdatePlan(baseUrl, manifest, indexMap, meta) {
    var items = [];
    var seen = {};
    var secondarySeen = {};
    var priorMap = (meta && meta.resources) ? meta.resources : {};
    var deferred = 0;

    function markSecondary(key) {
        if (!secondarySeen[key]) {
            secondarySeen[key] = true;
            deferred++;
        }
    }

    function add(rawUrl, priority) {
        var url = offlineCanonicalUrl(rawUrl);
        var key = offlineGetResourcePath(url, baseUrl);
        if (key && OFFLINE_SECONDARY_MAP[key]) {
            markSecondary(key);
            return;
        }
        var dedupeKey = key || url;
        if (seen[dedupeKey]) return;
        seen[dedupeKey] = true;
        var indexInfo = (key && indexMap && indexMap[key]) ? indexMap[key] : null;
        var prior = (key && priorMap[key]) ? priorMap[key] : null;
        var expectedSize = indexInfo ? indexInfo.size : (prior && typeof prior.size === 'number' ? prior.size : 0);
        items.push({
            url: url,
            key: key,
            priority: priority,
            indexInfo: indexInfo,
            prior: prior,
            expectedSize: expectedSize
        });
    }

    var uiUrls = offlineGetEssentialUiUrls(baseUrl);
    for (var i = 0; i < uiUrls.length; i++) add(uiUrls[i], 0);
    for (var s = 0; s < OFFLINE_SECONDARY_RESOURCES.length; s++) {
        markSecondary(offlineNormalizeResourcePath(OFFLINE_SECONDARY_RESOURCES[s]));
    }
    for (var j = 0; j < manifest.entries.length; j++) {
        var entry = offlineStripHash(manifest.entries[j]);
        var entryKey = offlineGetResourcePath(entry, baseUrl);
        if (entryKey && OFFLINE_SECONDARY_MAP[entryKey]) {
            markSecondary(entryKey);
            continue;
        }
        if (entryKey && seen[entryKey]) continue;
        add(entry, 1);
    }

    items.sort(function (a, b) {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return (b.expectedSize || 0) - (a.expectedSize || 0);
    });

    return { items: items, secondaryDeferred: deferred };
}

function offlineInspectCachedItems(cache, items) {
    return Promise.all(items.map(function (item) {
        return cache.match(item.url).then(function (response) {
            item.hasCached = !!(response && response.ok !== false);
        }).catch(function () {
            item.hasCached = false;
        });
    }));
}

function offlinePlanActions(items) {
    var tasks = [];
    var reused = 0;
    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item.hasCached && item.indexInfo && item.prior &&
            item.prior.hash === item.indexInfo.hash &&
            item.prior.size === item.indexInfo.size) {
            item.action = 'reuse';
            reused++;
            continue;
        }
        item.action = 'download';
        item.conditional = !!(item.hasCached && !item.indexInfo && item.prior &&
            (item.prior.etag || item.prior.lastModified));
        tasks.push(item);
    }
    return { tasks: tasks, reused: reused };
}

function offlineCollectResponse(response, onBytes) {
    if (response.body && typeof response.body.getReader === 'function') {
        var reader = response.body.getReader();
        var chunks = [];
        var total = 0;
        function pump() {
            return reader.read().then(function (result) {
                if (result.done) return { chunks: chunks, size: total };
                var value = result.value;
                if (value && value.byteLength) {
                    chunks.push(value);
                    total += value.byteLength;
                    if (onBytes) onBytes(value.byteLength);
                }
                return pump();
            });
        }
        return pump();
    }
    return response.arrayBuffer().then(function (buffer) {
        var bytes = new Uint8Array(buffer);
        if (onBytes) onBytes(bytes.byteLength);
        return { chunks: [bytes], size: bytes.byteLength };
    });
}

function offlineBuildCachedResponse(collected, contentType, status, statusText) {
    var type = contentType || 'application/octet-stream';
    var body = new Blob(collected.chunks, { type: type });
    return new Response(body, {
        status: status || 200,
        statusText: statusText || 'OK',
        headers: { 'Content-Type': type }
    });
}

function offlineDownloadItem(cache, item, hooks) {
    var headers = {};
    var hasHeaders = false;
    if (item.conditional && item.prior) {
        if (item.prior.etag) {
            headers['If-None-Match'] = item.prior.etag;
            hasHeaders = true;
        }
        if (item.prior.lastModified) {
            headers['If-Modified-Since'] = item.prior.lastModified;
            hasHeaders = true;
        }
    }
    var fetchOptions = { cache: 'no-store' };
    if (hasHeaders) fetchOptions.headers = headers;
    item.progressBytes = 0;

    return fetch(item.url, fetchOptions).then(function (response) {
        if (response.status === 304 && item.conditional && item.hasCached) {
            item.action = 'reused-304';
            item.newMeta = {
                hash: item.prior.hash || null,
                size: typeof item.prior.size === 'number' ? item.prior.size : 0,
                etag: response.headers.get('ETag') || item.prior.etag || '',
                lastModified: response.headers.get('Last-Modified') || item.prior.lastModified || '',
                updatedAt: Date.now()
            };
            hooks.onDone(item, 0, true, response);
            return;
        }
        if (!response.ok) {
            var httpError = new Error('HTTP ' + response.status + ' for ' + item.url);
            httpError.failedUrl = item.url;
            throw httpError;
        }
        var contentType = response.headers.get('Content-Type') || '';
        var etag = response.headers.get('ETag') || '';
        var lastModified = response.headers.get('Last-Modified') || '';
        return offlineCollectResponse(response, function (bytes) {
            item.progressBytes += bytes;
            hooks.onBytes(bytes);
        }).then(function (collected) {
            if (item.indexInfo && collected.size !== item.indexInfo.size) {
                var sizeError = new Error(
                    'Size mismatch for ' + item.url +
                    ' (expected ' + item.indexInfo.size + ' bytes, got ' + collected.size + ')'
                );
                sizeError.failedUrl = item.url;
                throw sizeError;
            }
            var rebuilt = offlineBuildCachedResponse(collected, contentType, response.status, response.statusText);
            return cache.put(item.url, rebuilt).then(function () {
                item.newMeta = {
                    hash: item.indexInfo ? item.indexInfo.hash : null,
                    size: item.indexInfo ? item.indexInfo.size : collected.size,
                    etag: etag,
                    lastModified: lastModified,
                    updatedAt: Date.now()
                };
                item.downloadedSize = collected.size;
                hooks.onDone(item, collected.size, false, response);
            });
        });
    }).catch(function (err) {
        if (err && !err.failedUrl) err.failedUrl = item.url;
        throw err;
    });
}

function offlinePruneStaleResources(cache, baseUrl, oldMeta, newResources) {
    if (!oldMeta || !oldMeta.resources) return Promise.resolve(0);
    var stale = [];
    for (var key in oldMeta.resources) {
        if (!Object.prototype.hasOwnProperty.call(oldMeta.resources, key)) continue;
        if (!newResources[key]) stale.push(key);
    }
    if (!stale.length) return Promise.resolve(0);
    return Promise.all(stale.map(function (key) {
        var url = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(key) ? key : offlineResolveUrl(baseUrl, key);
        return cache.delete(offlineCanonicalUrl(url)).then(function () { return 1; }, function () { return 0; });
    })).then(function (results) {
        var removed = 0;
        for (var i = 0; i < results.length; i++) removed += results[i];
        return removed;
    });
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

    var startedAt = Date.now();
    var manifestUrl = offlineResolveUrl(baseUrl, offlineGetManifestPath(targetPage));
    options.onStatus('Registering offline service...', 2);

    function proceed(registration) {
        options.onStatus('Reading cache manifest and resource index...', 5);
        var manifestRequest = fetch(manifestUrl + '?verify=' + Date.now(), { cache: 'no-store' }).then(function (response) {
            if (!response.ok) throw new Error('manifest HTTP ' + response.status);
            return response.text();
        });
        var indexRequest = offlineFetchResourceIndex(baseUrl);
        var meta = offlineReadMeta(baseUrl);

        Promise.all([manifestRequest, indexRequest]).then(function (results) {
            var manifest = offlineParseManifest(results[0], manifestUrl);
            var indexMap = results[1];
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

            var plan = offlineBuildUpdatePlan(baseUrl, manifest, indexMap, meta);
            var items = plan.items;
            if (!items.length) throw new Error('Cache manifest does not list any resources to cache.');

            options.onStatus('Checking ' + items.length + ' required resources...', 8);
            return caches.open(offlineGetCacheName()).then(function (cache) {
                return offlineInspectCachedItems(cache, items).then(function () {
                    var actions = offlinePlanActions(items);
                    var tasks = actions.tasks;
                    var reusedCount = actions.reused;
                    var totalWork = 0;
                    for (var t = 0; t < tasks.length; t++) totalWork += tasks[t].expectedSize || 0;

                    var progress = {
                        doneItems: 0,
                        totalItems: tasks.length,
                        totalWork: totalWork,
                        completedBytes: 0,
                        inFlightBytes: 0,
                        downloadedBytes: 0,
                        downloadedCount: 0,
                        lastPercent: -1,
                        lastReport: 0
                    };

                    function currentPercent() {
                        if (progress.totalWork > 0) {
                            var done = progress.completedBytes + progress.inFlightBytes;
                            if (done > progress.totalWork) done = progress.totalWork;
                            return Math.min(95, 10 + Math.round((done / progress.totalWork) * 85));
                        }
                        if (progress.totalItems > 0) {
                            return Math.min(95, 10 + Math.round((progress.doneItems / progress.totalItems) * 85));
                        }
                        return 95;
                    }

                    function reportProgress(force) {
                        if (!progress.totalItems) return;
                        var now = Date.now();
                        var percent = currentPercent();
                        if (!force && percent === progress.lastPercent && now - progress.lastReport < 120) return;
                        progress.lastPercent = percent;
                        progress.lastReport = now;
                        var text = 'Downloading ' + progress.doneItems + '/' + progress.totalItems +
                            ' · ' + offlineFormatBytes(progress.downloadedBytes) + ' downloaded' +
                            (reusedCount ? ' · ' + reusedCount + ' reused' : '');
                        options.onStatus(text, percent);
                    }

                    function onBytes(bytes) {
                        progress.inFlightBytes += bytes;
                        reportProgress(false);
                    }

                    function onDone(item, finalBytes, wasReused) {
                        var inflight = item.progressBytes || 0;
                        progress.inFlightBytes = Math.max(0, progress.inFlightBytes - inflight);
                        if (wasReused) {
                            reusedCount++;
                            progress.completedBytes += (item.expectedSize || (item.prior && item.prior.size) || 0);
                        } else {
                            progress.downloadedCount++;
                            progress.downloadedBytes += finalBytes;
                            progress.completedBytes += finalBytes;
                        }
                        progress.doneItems++;
                        reportProgress(true);
                    }

                    var runDownloads = Promise.resolve();
                    if (tasks.length) {
                        options.onStatus(
                            'Downloading ' + tasks.length + ' resources (' + offlineFormatBytes(totalWork) + ')' +
                            (reusedCount ? ' · ' + reusedCount + ' reused' : ''),
                            10
                        );
                        runDownloads = offlineRunPool(tasks, OFFLINE_SW_CONCURRENCY, function (item) {
                            return offlineDownloadItem(cache, item, { onBytes: onBytes, onDone: onDone });
                        });
                    }

                    return runDownloads.then(function () {
                        options.onStatus('Verifying ' + items.length + ' required resources...', 95);
                        return Promise.all(items.map(function (item) {
                            return cache.match(item.url).then(function (response) {
                                return { url: item.url, ok: !!(response && response.ok !== false) };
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

                            var newResources = {};
                            for (var m = 0; m < items.length; m++) {
                                var item = items[m];
                                var key = item.key || item.url;
                                if (item.action === 'reuse' && item.prior) {
                                    newResources[key] = {
                                        hash: item.indexInfo.hash,
                                        size: item.indexInfo.size,
                                        etag: item.prior.etag || '',
                                        lastModified: item.prior.lastModified || '',
                                        updatedAt: item.prior.updatedAt || Date.now()
                                    };
                                } else if (item.newMeta) {
                                    newResources[key] = item.newMeta;
                                } else if (item.prior) {
                                    newResources[key] = item.prior;
                                }
                            }

                            return offlinePruneStaleResources(cache, baseUrl, meta, newResources).then(function (pruned) {
                                var newMeta = {
                                    version: String(OFFLINE_CACHE_VERSION),
                                    baseUrl: baseUrl,
                                    targetPage: targetPage,
                                    updatedAt: Date.now(),
                                    resources: newResources
                                };
                                offlineWriteMeta(newMeta);
                                offlineWriteMarker('sw', options.fwVersion, targetPage);
                                if (registration && registration.waiting) {
                                    try { registration.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
                                }
                                var status = progress.downloadedCount > 0 ? 'complete' : 'up-to-date';
                                options.onStatus(
                                    status === 'up-to-date'
                                        ? 'All ' + items.length + ' required resources are already up to date.'
                                        : 'Verified ' + items.length + ' required resources (' +
                                            progress.downloadedCount + ' updated, ' + reusedCount + ' reused).',
                                    100
                                );
                                options.onComplete({
                                    version: String(OFFLINE_CACHE_VERSION),
                                    mode: 'sw',
                                    status: status,
                                    downloaded: progress.downloadedCount,
                                    reused: reusedCount,
                                    bytesDownloaded: progress.downloadedBytes,
                                    secondaryDeferred: plan.secondaryDeferred,
                                    pruned: pruned,
                                    durationMs: Date.now() - startedAt
                                });
                            });
                        });
                    });
                });
            });
        }).catch(function (err) {
            if (err && err.__reported) return;
            var isOffline = navigator.onLine === false ||
                (err && /network error|Failed to fetch|Load failed/i.test(String(err.message || err)));
            var message = isOffline
                ? 'No internet connection. The cache could not be updated; the host will keep using the previous cached version.'
                : (err && err.message ? err.message : 'Cache update failed.');
            if (!isOffline && err && err.failedUrl) {
                message += ' (Failing resource: ' + err.failedUrl + ')';
            }
            options.onError(message, {
                offline: isOffline,
                failures: err && err.failedUrl ? [err.failedUrl] : []
            });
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
