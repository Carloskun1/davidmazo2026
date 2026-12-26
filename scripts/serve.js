// Minimal static file server for local development and preview.
var http = require('http');
var fs = require('fs');
var path = require('path');
var zlib = require('zlib');

var root = path.join(__dirname, '..');
var port = process.env.PORT || 3000;

var MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.bin': 'application/octet-stream',
    '.elf': 'application/octet-stream',
    '.ttf': 'font/ttf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.md': 'text/markdown; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.manifest': 'text/cache-manifest; charset=utf-8'
};

var COMPRESSIBLE = {
    '.html': true,
    '.css': true,
    '.js': true,
    '.json': true,
    '.svg': true,
    '.md': true,
    '.txt': true,
    '.xml': true,
    '.manifest': true
};

var gzipCache = new Map();

function getGzip(filePath, stats, data) {
    var key = filePath + ':' + stats.size + ':' + Math.floor(stats.mtimeMs);
    var cached = gzipCache.get(key);
    if (cached) return cached;
    var compressed = zlib.gzipSync(data, { level: 6 });
    gzipCache.set(key, compressed);
    return compressed;
}

function etagMatches(header, etag) {
    if (!header) return false;
    var value = String(header).trim();
    if (value === '*') return true;
    var parts = value.split(',');
    for (var i = 0; i < parts.length; i++) {
        var candidate = parts[i].trim();
        if (candidate === etag || candidate === 'W/' + etag) return true;
    }
    return false;
}

http.createServer(function (req, res) {
    var urlPath;
    try {
        urlPath = decodeURIComponent(req.url.split('?')[0]);
    } catch (e) {
        res.writeHead(400);
        res.end('Bad request');
        return;
    }
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    var filePath = path.normalize(path.join(root, urlPath));
    if (!filePath.startsWith(root)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }
    fs.stat(filePath, function (statErr, stats) {
        if (statErr || !stats.isFile()) {
            res.writeHead(404);
            res.end('Not found');
            return;
        }
        fs.readFile(filePath, function (err, data) {
            if (err) {
                res.writeHead(404);
                res.end('Not found');
                return;
            }
            var ext = path.extname(filePath).toLowerCase();
            var acceptEncoding = String(req.headers['accept-encoding'] || '');
            var useGzip = !!COMPRESSIBLE[ext] && data.length >= 512 && /\bgzip\b/i.test(acceptEncoding);
            var body = useGzip ? getGzip(filePath, stats, data) : data;
            var etag = '"' + data.length.toString(16) + '-' + Math.floor(stats.mtimeMs).toString(16) + (useGzip ? '-gz' : '-id') + '"';
            var headers = {
                'Content-Type': MIME[ext] || 'application/octet-stream',
                'Cache-Control': 'no-cache',
                'ETag': etag,
                'Vary': 'Accept-Encoding',
                'Service-Worker-Allowed': '/'
            };
            if (useGzip) headers['Content-Encoding'] = 'gzip';

            var notModified = etagMatches(req.headers['if-none-match'], etag);
            if (!notModified && !req.headers['if-none-match'] && req.headers['if-modified-since']) {
                var since = Date.parse(req.headers['if-modified-since']);
                if (!isNaN(since) && Math.floor(stats.mtimeMs / 1000) <= Math.floor(since / 1000)) {
                    notModified = true;
                }
            }
            if (notModified) {
                res.writeHead(304, headers);
                res.end();
                return;
            }
            headers['Content-Length'] = body.length;
            res.writeHead(200, headers);
            if (req.method === 'HEAD') res.end();
            else res.end(body);
        });
    });
}).listen(port, '0.0.0.0', function () {
    console.log('Serving ' + root + ' on http://localhost:' + port);
});
