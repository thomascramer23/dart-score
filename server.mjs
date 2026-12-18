import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { webcrypto } from 'node:crypto';
import { serveCompetition } from './competitions.mjs';
import { competitionFiles } from './competition-files.mjs';
globalThis.crypto ??= webcrypto;
const root = path.resolve('public');
const port = Number(process.env.PORT || 5173);
const competitionDirectory = path.resolve(process.env.DART_SCORE_DATA_DIR || '.dart-score-data');
if (competitionDirectory === root || competitionDirectory.startsWith(root + path.sep)) {
  throw new Error('Competition data must be stored outside the public directory.');
}
const competitionStore = competitionFiles(competitionDirectory);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.m4a': 'audio/mp4' };

function sendAudio(req, res, data) {
  const headers = { 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!range) {
    res.writeHead(200, { ...headers, 'Content-Length': data.length });
    res.end(data);
    return;
  }
  const [, first, last] = range;
  const start = first ? Number(first) : Math.max(0, data.length - Number(last));
  const end = first && last ? Math.min(Number(last), data.length - 1) : data.length - 1;
  if (start > end || start >= data.length) {
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${data.length}` });
    res.end();
    return;
  }
  res.writeHead(206, { ...headers, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${data.length}` });
  res.end(data.subarray(start, end + 1));
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/api/')) {
      const body = req.method === 'PUT' ? { body: Readable.toWeb(req), duplex: 'half' } : {};
      const request = new Request(url, { method: req.method, headers: req.headers, ...body });
      const response = await serveCompetition(request, pathname, competitionStore);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) throw new Error('Invalid path');
    const data = await readFile(file);
    const extension = path.extname(file);
    if (extension === '.m4a') return sendAudio(req, res, data);
    res.writeHead(200, { 'Content-Type': types[extension] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, '0.0.0.0', () => console.log(`double top taily is ready: http://localhost:${port}\nPhone: http://<your-computer-LAN-IP>:${port}`));
