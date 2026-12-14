// Close-up screenshots of every ingredient (raw, chopped) and every dish.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Usage: node tools/food-shots.mjs [url] [outDir]
// Needs the dev server (npm run dev) and Google Chrome. Set CHROME to its path if it is not in the usual place.
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = join(tmpdir(), 'cook-in-to-gather-food-shots');
const [base = 'http://localhost:5173', outDir = 'design/after'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const port = 9335;
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  '--disable-features=CalculateNativeWinOcclusion', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let k = 0; k < 40 && !ver; k++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {} }
const conn = (url) => new Promise((res) => { const ws = new WebSocket(url); let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  ws.onopen = () => res({ call: (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); }) }); });
const browser = await conn(ver.webSocketDebuggerUrl);
const { result } = await browser.call('Target.createTarget', { url: base, newWindow: true });
const { result: att } = await browser.call('Target.attachToTarget', { targetId: result.targetId, flatten: true });
const sid = att.sessionId;
const ev = async (expr) => { const r = await browser.call('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
const shot = async (name) => { const r = await browser.call('Page.captureScreenshot', { format: 'jpeg', quality: 80 }, sid); writeFileSync(`${outDir}/${name}.jpg`, Buffer.from(r.result.data, 'base64')); };
await browser.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 2, mobile: false }, sid);
for (let k = 0; k < 40; k++) { if (await ev('!!window.__game')) break; await sleep(250); }
const setup = `
  const g = window.__game; const c = g.cooks[0]; const T=(i,j)=>g.level.tile(i,j);
  const grab = (t) => { c.target = t; g.grab(c); };
  const use = (t, s) => { c.target = t; for (let k=0;k<s*60;k++) g.use(c, 1/60); };
`;
const log = {};
const ING = ['tomato','cabbage','onion','carrot','dough','cheese','basil','pasta','rice','noodles','fish','cucumber','egg','nori'];
const lineup = (specs) => `(async () => {
  const { refreshItemMesh } = await import('/src/items.ts');
  const g = window.__game; g.loadLevel(5); g.start();
  document.getElementById('hud').style.display = 'none';
  for (const c of g.cooks) c.place(-50, -50);
  const tiles = g.level.tiles.filter(t => t.kind === 'floor' && t.i >= 3 && t.i <= 9 && t.j >= 5 && t.j <= 7).sort((a,b) => (a.j - b.j) || (a.i - b.i));
  const cx = (tiles[0].x + tiles[tiles.length-1].x)/2, cz = (tiles[0].z + tiles[tiles.length-1].z)/2; const cam = window.__camera; cam.position.set(cx, 5.4, cz + 3.6); cam.lookAt(cx, 0, cz - 0.15);
  const specs = ${JSON.stringify(specs)};
  specs.forEach((s, k) => {
    let it;
    if (s.k === 'raw' || s.k === 'chop') { it = g.spawn('ingredient', s.ing); it.chopped = s.k === 'chop'; }
    else if (s.k === 'plate') { it = g.spawn('plate', null); it.contents = s.c || []; it.soup = s.soup || null; }
    else if (s.k === 'pizza') { it = g.spawn('pizza', null); it.contents = s.c; it.cook = 1; }
    else if (s.k === 'pizzaRaw') { it = g.spawn('pizza', null); it.contents = s.c; }
    else if (s.k === 'sushi') { it = g.spawn('ingredient', 'nori'); it.kind = 'sushi'; it.chopped = !!s.rolled; it.contents = s.c; it.soup = 'rice'; }
    else if (s.k === 'pot') { it = g.spawn('pot', null); it.contents = s.c; it.cook = s.cook ?? 0; }
    else if (s.k === 'dirty') { it = g.spawn('plate', null); it.dirty = true; it.count = 3; }
    else it = g.spawn(s.k, s.ing || null);
    it.look = ''; refreshItemMesh(it); g.putOn(tiles[k], it);
  });
  g.version++; return tiles.length; })()`;
log.raw = await ev(lineup(ING.map(ing => ({ k: 'raw', ing }))));
await sleep(1500); await shot('food-raw');
log.chop = await ev(lineup(ING.map(ing => ({ k: 'chop', ing }))));
await sleep(1500); await shot('food-chopped');
log.dish = await ev(lineup([
  { k: 'plate', c: ['tomato','cabbage','cucumber'] }, { k: 'plate', soup: 'tomato' }, { k: 'pizza', c: ['tomato','cheese','basil'] },
  { k: 'plate', soup: 'pasta', c: ['tomato','basil'] }, { k: 'plate', soup: 'noodles', c: ['egg','fish'] }, { k: 'plate', soup: 'rice', c: ['cucumber','fish'] },
  { k: 'sushi', rolled: true, c: ['cucumber','fish'] }, { k: 'sushi', c: ['fish'] }, { k: 'pizzaRaw', c: ['tomato','cheese'] },
  { k: 'pot', c: ['tomato','tomato','tomato'], cook: 1 }, { k: 'pot', c: ['onion','onion'] }, { k: 'plate' }, { k: 'dirty' }, { k: 'can' }, { k: 'seed', ing: 'carrot' }, { k: 'fert' },
]));
await sleep(1500); await shot('food-dishes');
log.errors = await ev(`JSON.stringify(window.__errs ?? null)`);
console.log(JSON.stringify(log));
proc.kill(); await sleep(300); process.exit(0);
