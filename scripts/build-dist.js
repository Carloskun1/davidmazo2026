const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const files = ['index.html', 'cache.html', 'exploit.html', 'README.md', 'LICENSE'];
const dirs = ['includes', 'src'];

function toPosix(value) {
    return value.split(path.sep).join('/');
}

function readConfig() {
    const source = fs.readFileSync(path.join(root, 'includes/js/offlineConfig.js'), 'utf8');
    const versionMatch = source.match(/OFFLINE_CACHE_VERSION\s*=\s*'([^']+)'/);
    const listMatch = source.match(/OFFLINE_UI_RESOURCES\s*=\s*\[([\s\S]*?)\];/);
    if (!versionMatch || !listMatch) {
        throw new Error('Could not read OFFLINE_CACHE_VERSION/OFFLINE_UI_RESOURCES from offlineConfig.js');
    }
    const ui = [];
    const re = /'([^']+)'/g;
    let match;
    while ((match = re.exec(listMatch[1])) !== null) ui.push(match[1]);
    return { version: versionMatch[1], ui };
}

function collectManifestResources() {
    const manifestDir = path.join(root, 'includes/caches/manifest');
    const collected = new Set();
    for (const name of fs.readdirSync(manifestDir)) {
        if (!name.endsWith('.manifest')) continue;
        const file = path.join(manifestDir, name);
        const lines = fs.readFileSync(file, 'utf8').replace(/\r/g, '').split('\n');
        let section = null;
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#') || line.toUpperCase() === 'CACHE MANIFEST') continue;
            const upper = line.toUpperCase();
            if (upper === 'CACHE:' || upper === 'NETWORK:' || upper === 'FALLBACK:') {
                section = upper.slice(0, -1);
                continue;
            }
            if (section && section !== 'CACHE') continue;
            const resolved = path.resolve(manifestDir, line);
            const relative = path.relative(root, resolved);
            if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) continue;
            const absolute = path.join(root, relative);
            if (!fs.statSync(absolute, { throwIfNoEntry: false })?.isFile()) continue;
            collected.add(toPosix(relative));
        }
    }
    return collected;
}

function generateResourceIndex() {
    const config = readConfig();
    const resources = new Set();
    for (const item of config.ui) {
        const normalized = path.posix.normalize(item.replace(/^\.\//, ''));
        const absolute = path.join(root, normalized);
        if (!fs.statSync(absolute, { throwIfNoEntry: false })?.isFile()) {
            throw new Error('Required offline UI resource is missing: ' + normalized);
        }
        resources.add(normalized);
    }
    for (const item of collectManifestResources()) resources.add(item);

    const entries = {};
    for (const relative of Array.from(resources).sort()) {
        const data = fs.readFileSync(path.join(root, relative));
        entries[relative] = {
            size: data.length,
            hash: crypto.createHash('sha256').update(data).digest('hex')
        };
    }

    const index = {
        version: config.version,
        algorithm: 'sha256',
        resources: entries
    };
    const target = path.join(root, 'includes/caches/resource-index.json');
    fs.writeFileSync(target, JSON.stringify(index, null, 2) + '\n');
    return Object.keys(entries).length;
}

const indexedCount = generateResourceIndex();

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const file of files) {
    fs.copyFileSync(path.join(root, file), path.join(dist, file));
}

for (const dir of dirs) {
    fs.cpSync(path.join(root, dir), path.join(dist, dir), { recursive: true });
}

console.log('resource index:', indexedCount, 'resources');
console.log('dist ready:', dist);
