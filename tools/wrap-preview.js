// Wraps dist/driver-legendz.html in a minimal page skeleton (like the artifact viewer adds) for local testing.
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, '..', 'dist');
const page = fs.readFileSync(path.join(dist, 'driver-legendz.html'), 'utf8');
fs.writeFileSync(path.join(dist, 'preview.html'), `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${page}</body></html>`);
console.log('dist/preview.html written');
