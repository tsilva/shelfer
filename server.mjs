import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { api } from './server/analyze.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), 'public');
const portArg = process.argv[process.argv.indexOf('--port') + 1];
const port = portArg === 'auto' || !portArg ? 0 : Number(portArg);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/vnd.microsoft.icon', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/')) {
      const controller = new AbortController();
      res.on('close', () => { if (!res.writableEnded) controller.abort(); });
      const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, signal: controller.signal, ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: Readable.toWeb(req), duplex: 'half' }) });
      const response = await api(request, { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) Readable.fromWeb(response.body).pipe(res); else res.end();
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) { res.writeHead(403); res.end('Forbidden'); return; }
    const body = await readFile(file);
    const contentType = mime[extname(file)] || 'application/octet-stream';
    const charset = contentType.startsWith('text/') || ['image/svg+xml', 'application/json', 'application/manifest+json'].includes(contentType) ? '; charset=utf-8' : '';
    res.writeHead(200, { 'Content-Type': contentType + charset, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.on('error', (err) => { console.error(`Server could not start: ${err.message}`); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${server.address().port}`));
