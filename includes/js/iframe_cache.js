// iframe_cache.js
// Runs inside each cacheXXX.html iframe. Relays AppCache events to parent cache.html via postMessage.
(function () {
    var appCache = window.applicationCache;
    if (!appCache) {
        window.parent.postMessage({
            type: 'CACHE_ERROR',
            reason: 'applicationCache not supported',
            offline: (typeof navigator !== 'undefined' && navigator.onLine === false),
            status: -1
        }, '*');
        return;
    }

    appCache.addEventListener('checking', function () {
        window.parent.postMessage({ type: 'CACHE_CHECKING' }, '*');
    }, false);

    appCache.addEventListener('downloading', function () {
        window.parent.postMessage({ type: 'CACHE_DOWNLOADING' }, '*');
    }, false);

    appCache.addEventListener('progress', function (e) {
        var total = Number(e.total) || 0;
        var loaded = Number(e.loaded) || 0;
        var percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : -1;
        window.parent.postMessage({
            type: 'CACHE_PROGRESS',
            percent: percent,
            loaded: loaded,
            total: total,
            lengthComputable: !!e.lengthComputable
        }, '*');
    }, false);

    // Initial cache creation completed
    appCache.addEventListener('cached', function () {
        window.parent.postMessage({ type: 'CACHE_COMPLETE' }, '*');
    }, false);

    // Server manifest hasn't changed (Cache is up to date)
    appCache.addEventListener('noupdate', function () {
        window.parent.postMessage({ type: 'CACHE_UP_TO_DATE' }, '*');
    }, false);

    // Updated files downloaded, swap cache so new assets are active immediately
    appCache.addEventListener('updateready', function () {
        try { 
            appCache.swapCache(); 
        } catch (e) {}
        window.parent.postMessage({ type: 'CACHE_UPDATED' }, '*');
    }, false);

    appCache.addEventListener('error', function () {
        var status = appCache.status;
        var statusNames = ['UNCACHED', 'IDLE', 'CHECKING', 'DOWNLOADING', 'UPDATEREADY', 'OBSOLETE'];
        var statusName = statusNames[status] || ('status=' + status);
        window.parent.postMessage({
            type: 'CACHE_ERROR',
            reason: 'AppCache error event fired. Status was: ' + statusName,
            offline: (typeof navigator !== 'undefined' && navigator.onLine === false),
            status: status
        }, '*');
    }, false);
})();
