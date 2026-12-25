// Contact sheet of chosen moments, much faster than a render. Usage: npm run sheet -- <name> <scale> <columns> <seconds...>
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { execFileSync } from 'node:child_process'; import puppeteer from 'puppeteer-core';
const [, , name, scale, cols, ...times] = process.argv;
if (!times.length) { console.error('Usage: npm run sheet -- <name> <scale> <columns> <seconds...>'); process.exit(1); }
const root = path.resolve(import.meta.dirname, '..'); const dir = path.join(root, 'work', 'frames', name);
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const exe = process.env.CHROME_PATH || execFileSync('npx', ['hyperframes', 'browser', 'path'], { cwd: root, encoding: 'utf8' }).trim().split('\n').pop();
const types = { '.js': 'text/javascript', '.html': 'text/html' };
const server = http.createServer((q, r) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  try { const body = fs.readFileSync(f); r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await puppeteer.launch({ executablePath: exe, args: [...gpu, '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 1080, height: 1920 });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack?.slice(0, 600)));
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`); await page.waitForFunction('window.__draw', { timeout: 60000 });
  for (const [i, t] of times.entries()) {
    await page.evaluate((s) => {
      window.__draw(s); window.__timelines.main.seek(s);
      document.querySelectorAll('.clip').forEach((c) => { const a = +c.dataset.start; c.style.visibility = s >= a && s < a + +c.dataset.duration ? 'visible' : 'hidden'; });
    }, +t);
    await page.screenshot({ path: path.join(dir, `${String(i).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1080, height: 1920, scale: +scale } });
  }
} finally { await browser.close(); server.close(); }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, '%03d.jpg'), '-vf', `tile=${cols}x${Math.ceil(times.length / cols)}:padding=6`, '-frames:v', '1', `${dir}.jpg`]);
console.log(`${dir}.jpg`);
