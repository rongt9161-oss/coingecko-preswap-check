'use strict';
/**
 * Local server for Check Before You Buy (Node stdlib only).
 *   npm start  →  http://localhost:8791
 * Serves the one-screen UI (docs/) and a live check at
 * /api/check?mint=<solana-address> (or ?id=<coingecko-id>).
 * The static docs/ page is also the GitHub Pages demo: there it shows
 * the pre-run example verdicts embedded in the page, since Pages has
 * no backend to run live checks.
 */
require('./env');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { runDueDiligence } = require('./dd');
const { verdictFor } = require('./verdict');

const PORT = Number(process.env.PORT || 8791);
const DOCS = path.join(__dirname, '..', 'docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (url.pathname === '/api/check') {
      const input = url.searchParams.get('mint') || url.searchParams.get('id');
      if (!input) throw new Error('pass ?mint=<address> or ?id=<coingecko-id>');
      const memo = await runDueDiligence(input);
      const v = verdictFor(memo);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ...v, memo }, null, 2));
    }
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
    const fp = path.join(DOCS, rel);
    if (!fp.startsWith(DOCS) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(fp)] || 'application/octet-stream' });
    return res.end(fs.readFileSync(fp));
  } catch (e) {
    res.writeHead(500, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: e.message }));
  }
});

server.listen(PORT, () => console.log(`Check Before You Buy server on http://localhost:${PORT}`));
