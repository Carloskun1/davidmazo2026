const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const files = ['index.html', 'cache.html', 'exploit.html', 'README.md', 'LICENSE'];
const dirs = ['includes', 'src'];

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const file of files) {
    fs.copyFileSync(path.join(root, file), path.join(dist, file));
}

for (const dir of dirs) {
    fs.cpSync(path.join(root, dir), path.join(dist, dir), { recursive: true });
}

console.log('dist ready:', dist);
