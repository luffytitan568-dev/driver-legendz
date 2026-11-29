// Tiny static file server: node serve.js  ->  http://localhost:8080
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = __dirname;
const port = Number(process.env.PORT) || 8080;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const handler = (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.normalize(path.join(root, url === '/' ? 'index.html' : url));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
};
// Listen on both loopback addresses: browsers may reach "localhost" over IPv4 (127.0.0.1) or IPv6 (::1).
http.createServer(handler).listen(port, '127.0.0.1', () => console.log(`DRIVER LEGENDZ running at http://localhost:${port}`));
http.createServer(handler).listen(port, '::1').on('error', () => { /* no IPv6 on this machine: IPv4 is enough */ });
