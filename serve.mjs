// node serve.mjs   http://localhost:4230. Also answers /api/timeline with the keys in your shell, so search works on this computer.
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = import.meta.dirname, port = process.env.PORT || 4230, cache = path.join(root, '.cache');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
async function timeline(topic) {
  const file = path.join(cache, encodeURIComponent(topic.toLowerCase()) + '.json');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const [{ buildTimeline }, { default: Anthropic }] = await Promise.all([import('./worker/src/timeline.js'), import('./worker/node_modules/@anthropic-ai/sdk/index.mjs')]);
  const body = JSON.stringify(await buildTimeline(topic, { client: new Anthropic(), youtubeKey: process.env.YOUTUBE_API_KEY }));
  fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(file, body);
  return body;
}
http.createServer(async (q, r) => {
  const url = new URL(q.url, 'http://localhost');
  if (url.pathname === '/api/timeline') {
    const topic = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
    r.setHeader('content-type', 'application/json');
    try { r.end(await timeline(topic)); }
    catch (e) { const known = e.constructor.name === 'TopicError'; if (!known) console.error(e); r.writeHead(known ? 422 : 502); r.end(JSON.stringify({ error: known ? e.message : 'Couldn’t build that timeline. Try again.' })); }
    return;
  }
  let p; try { p = decodeURIComponent(url.pathname); } catch { r.writeHead(400); return r.end(); }
  const f = path.join(root, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(root + path.sep) || /\/(\.|worker|tools)/.test(p) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(r);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
