// Shared offline cache configuration.
// Loaded by the pages and imported by sw.js (keep it ES5 and DOM-free).
var OFFLINE_CACHE_VERSION = '6';
var OFFLINE_RESOURCE_INDEX_PATH = 'includes/caches/resource-index.json';
var OFFLINE_SW_CONCURRENCY = 6;

// Every resource required for the complete interface (HTML, CSS, JS, icons, images).
// Paths are relative to the site root (same base as index.html).
var OFFLINE_UI_RESOURCES = [
    'index.html',
    'cache.html',
    'exploit.html',
    'includes/css/cache.css',
    'includes/css/dcm.css',
    'includes/css/colors/catppuccino.css',
    'includes/css/colors/default.css',
    'includes/css/colors/vibrant.css',
    'includes/css/layouts/compact.css',
    'includes/css/layouts/index.css',
    'includes/js/HENs.js',
    'includes/js/autoJbRetry.js',
    'includes/js/cache.js',
    'includes/js/checkFw.js',
    'includes/js/deliverPayload.js',
    'includes/js/design.js',
    'includes/js/events.js',
    'includes/js/firmware.js',
    'includes/js/goldhenScanner.js',
    'includes/js/iframe_cache.js',
    'includes/js/initial.js',
    'includes/js/jailbreak-legacy.js',
    'includes/js/jailbreak.js',
    'includes/js/language.js',
    'includes/js/offlineCache.js',
    'includes/js/offlineConfig.js',
    'includes/js/payloadsHandler.js',
    'includes/js/payloadsList.js',
    'includes/js/storage.js',
    'includes/js/testMode.js',
    'includes/js/utilities.js',
    'includes/js/languages/ar.js',
    'includes/js/languages/az.js',
    'includes/js/languages/de.js',
    'includes/js/languages/en.js',
    'includes/js/languages/es.js',
    'includes/js/languages/fa.js',
    'includes/js/languages/idn.js',
    'includes/js/languages/ja.js',
    'includes/js/languages/pl.js',
    'includes/js/languages/pt-br.js',
    'includes/js/languages/ru.js',
    'includes/js/languages/sk.js',
    'includes/js/languages/tr.js',
    'includes/js/languages/vi-vn.js',
    'includes/js/languages/zh-cn.js',
    'includes/assets/icons/cat-face.svg',
    'includes/assets/icons/cat-paw-btns.svg',
    'includes/assets/icons/cat-paw.svg',
    'includes/assets/icons/dcm-favicon.svg',
    'includes/assets/icons/dcm-logo.svg',
    'includes/assets/icons/favicon.ico',
    'includes/assets/icons/peeking-cat.svg',
    'includes/assets/icons/webkitty.svg',
    'includes/assets/showcase/about-catppuccino.png',
    'includes/assets/showcase/about-vibrant.png',
    'includes/assets/showcase/catppuccino-layout-1.png',
    'includes/assets/showcase/catppuccino-layout-2.png',
    'includes/assets/showcase/compact-layout-vibrant.png',
    'includes/assets/showcase/compact-layout.png',
    'includes/assets/showcase/customization-vibrant.png',
    'includes/assets/showcase/default-layout-1.png',
    'includes/assets/showcase/default-layout-2.png',
    'includes/assets/showcase/settings-vibrant.png',
    'includes/caches/cache10xx.html',
    'includes/caches/cache11xx.html',
    'includes/caches/cache12xx.html',
    'includes/caches/cache1300.html',
    'includes/caches/cache1302-1352.html',
    'includes/caches/cache1404.html',
    'includes/caches/cache1405.html',
    'includes/caches/cache140x.html',
    'includes/caches/cache450-472.html',
    'includes/caches/cache473-507.html',
    'includes/caches/cache6xx.html',
    'includes/caches/cache7xx.html',
    'includes/caches/cache8xx.html',
    'includes/caches/cache9xx.html',
    'includes/caches/cachePayloads.html'
];

// Screenshots used only by the README. They are loaded on demand by the
// Service Worker instead of blocking the offline cache update.
var OFFLINE_SECONDARY_RESOURCES = [
    'includes/assets/showcase/about-catppuccino.png',
    'includes/assets/showcase/about-vibrant.png',
    'includes/assets/showcase/catppuccino-layout-1.png',
    'includes/assets/showcase/catppuccino-layout-2.png',
    'includes/assets/showcase/compact-layout-vibrant.png',
    'includes/assets/showcase/compact-layout.png',
    'includes/assets/showcase/customization-vibrant.png',
    'includes/assets/showcase/default-layout-1.png',
    'includes/assets/showcase/default-layout-2.png',
    'includes/assets/showcase/settings-vibrant.png'
];

function offlineGetCacheName() {
    return 'dcm-webkit-host-v' + OFFLINE_CACHE_VERSION;
}

function offlineGetBaseUrl(href) {
    return String(href || '').replace(/[?#].*$/, '').replace(/[^\/]*$/, '');
}

// Resolves a relative URL against a base URL without relying on the URL API (PS4 WebKit).
function offlineResolveUrl(baseUrl, relative) {
    relative = String(relative || '').replace(/^\s+|\s+$/g, '');
    if (!relative) return baseUrl;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relative)) return relative;

    var query = '';
    var hash = '';
    var hashIndex = relative.indexOf('#');
    if (hashIndex >= 0) {
        hash = relative.slice(hashIndex);
        relative = relative.slice(0, hashIndex);
    }
    var queryIndex = relative.indexOf('?');
    if (queryIndex >= 0) {
        query = relative.slice(queryIndex);
        relative = relative.slice(0, queryIndex);
    }

    var cleanBase = String(baseUrl || '').split('#')[0].split('?')[0];
    if (relative.charAt(0) === '/') {
        var originMatch = cleanBase.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\/]+)/);
        return (originMatch ? originMatch[1] : '') + relative + query + hash;
    }

    var basePath = cleanBase.replace(/[^\/]*$/, '');
    var parts = (basePath + relative).split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (part === '..') {
            if (out.length > 0 && out[out.length - 1] !== '' && !/^[a-zA-Z][a-zA-Z0-9+.-]*:$/.test(out[out.length - 1])) {
                out.pop();
            }
        } else if (part !== '.') {
            out.push(part);
        }
    }
    return out.join('/') + query + hash;
}

// Absolute URLs of the UI shell (root + every required resource).
function offlineGetUiUrls(baseUrl) {
    var urls = [offlineResolveUrl(baseUrl, './')];
    for (var i = 0; i < OFFLINE_UI_RESOURCES.length; i++) {
        urls.push(offlineResolveUrl(baseUrl, OFFLINE_UI_RESOURCES[i]));
    }
    return urls;
}

function offlineGetManifestPath(cachePagePath) {
    var name = String(cachePagePath || '')
        .split('?')[0]
        .split('#')[0]
        .replace(/^.*\//, '')
        .replace(/\.html$/, '');
    var manifestName = name === 'cachePayloads' ? 'cachePayloads' : name.replace(/^cache/, '');
    return 'includes/caches/manifest/' + manifestName + '.manifest';
}

// Parses an AppCache manifest and resolves its CACHE entries against the manifest URL.
function offlineParseManifest(text, manifestUrl) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var section = 'CACHE';
    var version = null;
    var entries = [];
    var network = [];
    var fallback = [];

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].replace(/^\s+|\s+$/g, '');
        if (!line) continue;
        if (line.charAt(0) === '#') {
            if (!version) {
                var match = line.match(/^#\s*v([0-9][A-Za-z0-9._-]*)/i);
                if (match) version = match[1];
            }
            continue;
        }
        var upper = line.toUpperCase();
        if (upper === 'CACHE MANIFEST') continue;
        if (upper === 'CACHE:' || upper === 'NETWORK:' || upper === 'FALLBACK:') {
            section = upper.slice(0, -1);
            continue;
        }
        if (section === 'CACHE') {
            entries.push(offlineResolveUrl(manifestUrl, line));
        } else if (section === 'NETWORK') {
            network.push(line);
        } else if (section === 'FALLBACK') {
            fallback.push(line);
        }
    }

    return {
        version: version,
        entries: entries,
        network: network,
        fallback: fallback
    };
}

function offlineStripHash(url) {
    return String(url || '').split('#')[0];
}

// Returns required UI URLs missing from a parsed manifest, plus malformed entry URLs.
function offlineCheckManifestCoverage(manifest, baseUrl) {
    var have = {};
    var malformed = [];
    for (var i = 0; i < manifest.entries.length; i++) {
        var entry = manifest.entries[i];
        var withoutScheme = entry.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
        if (withoutScheme.indexOf('//') >= 0) malformed.push(entry);
        have[offlineStripHash(entry)] = true;
    }
    var required = offlineGetUiUrls(baseUrl);
    var missing = [];
    for (var j = 0; j < required.length; j++) {
        if (!have[offlineStripHash(required[j])]) missing.push(required[j]);
    }
    return { missing: missing, malformed: malformed };
}

function offlineNormalizeResourcePath(path) {
    var clean = String(path || '').split('#')[0].split('?')[0];
    try { clean = decodeURIComponent(clean); } catch (e) {}
    clean = clean.replace(/^\.?\//, '').replace(/\/+/g, '/');
    return clean;
}

var OFFLINE_SECONDARY_MAP = (function () {
    var map = {};
    for (var i = 0; i < OFFLINE_SECONDARY_RESOURCES.length; i++) {
        map[offlineNormalizeResourcePath(OFFLINE_SECONDARY_RESOURCES[i])] = true;
    }
    return map;
})();

// Maps an absolute URL under baseUrl to the repo-relative resource path.
function offlineGetResourcePath(url, baseUrl) {
    var clean = String(url || '').split('#')[0].split('?')[0];
    var base = String(baseUrl || '').split('#')[0].split('?')[0];
    if (clean.indexOf(base) === 0) {
        var rel = clean.slice(base.length).replace(/^\/+/, '');
        if (!rel) rel = 'index.html';
        return offlineNormalizeResourcePath(rel);
    }
    if (clean.charAt(0) === '/' && base.indexOf('://') >= 0) {
        var origin = base.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\/]+)/);
        if (origin && clean.indexOf(origin[1] + '/') === 0) {
            return offlineNormalizeResourcePath(clean.slice(origin[1].length + 1));
        }
    }
    return null;
}

function offlineIsSecondaryResource(url, baseUrl) {
    var key = offlineGetResourcePath(url, baseUrl);
    return !!(key && OFFLINE_SECONDARY_MAP[key]);
}

// Essential UI URLs: no duplicate root alias, no on-demand secondary assets.
function offlineGetEssentialUiUrls(baseUrl) {
    var urls = [];
    var seen = {};
    for (var i = 0; i < OFFLINE_UI_RESOURCES.length; i++) {
        var path = offlineNormalizeResourcePath(OFFLINE_UI_RESOURCES[i]);
        if (OFFLINE_SECONDARY_MAP[path] || seen[path]) continue;
        seen[path] = true;
        urls.push(offlineResolveUrl(baseUrl, OFFLINE_UI_RESOURCES[i]));
    }
    return urls;
}

function offlineCanonicalUrl(url) {
    var clean = String(url || '').split('#')[0];
    if (clean.charAt(clean.length - 1) === '?') clean = clean.slice(0, -1);
    return clean;
}

// Controlled concurrency pool used by the Service Worker and cache update.
function offlineRunPool(items, concurrency, worker) {
    return new Promise(function (resolve, reject) {
        var total = items.length;
        var next = 0;
        var active = 0;
        var done = 0;
        var stopped = false;
        var limit = Math.max(1, concurrency || OFFLINE_SW_CONCURRENCY);

        if (!total) {
            resolve();
            return;
        }

        function launch() {
            while (!stopped && active < limit && next < total) {
                (function (item, taskIndex) {
                    active++;
                    Promise.resolve().then(function () {
                        return worker(item, taskIndex);
                    }).then(function () {
                        active--;
                        done++;
                        if (done === total) resolve();
                        else launch();
                    }, function (err) {
                        if (stopped) return;
                        stopped = true;
                        reject(err);
                    });
                })(items[next], next);
                next++;
            }
        }

        launch();
    });
}
