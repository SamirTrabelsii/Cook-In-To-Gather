// Screenshots of the menu, four kitchens and the results screen.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Usage: node tools/shots.mjs [url] [outDir]
// Needs the dev server (npm run dev) and Google Chrome. Set CHROME to its path if it is not in the usual place.
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = join(tmpdir(), 'cook-in-to-gather-shots');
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
await browser.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1, mobile: false }, sid);
for (let k = 0; k < 40; k++) { if (await ev('!!window.__game')) break; await sleep(250); }
const setup = `
  const g = window.__game; const c = g.cooks[0]; const T=(i,j)=>g.level.tile(i,j);
  const grab = (t) => { c.target = t; g.grab(c); };
  const use = (t, s) => { c.target = t; for (let k=0;k<s*60;k++) g.use(c, 1/60); };
`;
const log = {};
await sleep(1500); await shot('0-menu');
log.soup = await ev(`(() => { ${setup}
  g.loadLevel(1); g.assign('kb1'); g.assign('kb2'); g.start();
  const fill = (crate, stove) => { for (let n=0;n<3;n++){ grab(crate); grab(T(0,1)); use(T(0,1),1.5); grab(T(0,1)); grab(stove);} };
  fill(T(1,0), T(8,0)); fill(T(4,0), T(9,0));
  for (let k=0;k<60*7;k++) g.tickRound(1/60);
  grab(T(1,0)); grab(T(0,2)); use(T(0,2), 0.6);
  c.place(T(1,2).x, T(1,2).z); c.dirX = -1; c.dirZ = 0;
  g.cooks[1].place(T(10,1).x, T(10,1).z); g.cooks[1].dirX = 0; g.cooks[1].dirZ = -1;
  g.version++; return 'ok'; })()`);
await sleep(1500); await shot('1-soup');
log.green = await ev(`(() => { ${setup}
  g.loadLevel(2); g.start();
  [[1,0,0.1,1],[2,0,0.5,0],[3,0,0.85,0.6],[4,0,1,0.4],[1,5,1,0],[2,5,0.3,1]].forEach(([i,j,gr,w]) => T(i,j).plant = { ing:'carrot', growth: gr, water: w });
  c.place(T(3,1).x, T(3,1).z); c.dirX = 0; c.dirZ = -1; g.version++; return 'ok'; })()`);
await sleep(1500); await shot('2-greenhouse');
log.pizza = await ev(`(() => { ${setup} g.loadLevel(5); g.assign('kb1'); g.assign('kb2'); g.start(); g.version++; return 'ok'; })()`);
await sleep(1500); await shot('3-pizzeria');
log.sushi = await ev(`(() => { ${setup} g.loadLevel(10); g.assign('kb1'); g.assign('kb2'); g.start();
  const L = g.level.beltTiles.filter(t => t.j === 3).sort((a,b)=>a.i-b.i); g.putOn(L[1], g.spawn('ingredient','fish')); g.putOn(L[3], g.spawn('ingredient','cucumber'));
  g.version++; return 'ok'; })()`);
await sleep(1500); await shot('4-sushi');
// Game feel: a pot about to burn (warning badge), then two quick serves (stamp, coins, combo ×2, the cook's hop).
log.feel = await ev(`(() => { ${setup} g.loadLevel(2); g.start(); g.orders = [];
  const pot = g.level.potTiles[0].item; pot.contents = ['onion','onion','onion']; pot.cook = 1; pot.burn = 0.55; g.version++;
  const serveTile = g.level.tiles.find(t => t.kind === 'serve');
  window.__order = () => g.addOrder(true, 'slices');
  window.__serve = () => { const p = g.spawn('plate', null); p.contents = ['tomato']; c.held = p;
    c.place(serveTile.x, serveTile.z + 1); c.dirX = 0; c.dirZ = -1; c.target = serveTile; g.grab(c); return g.combo; };
  window.__order(); window.__order(); return true; })()`);
await sleep(600);
await ev(`window.__serve()`);
await sleep(1200);
log.combo = await ev(`window.__serve()`);
await sleep(330); await shot('6-serve');
log.over = await ev(`(() => { const g = window.__game; g.score = 130; g.served = 6; g.expired = 1; g.burnt = 1; g.timeLeft = 0.02; return 'ok'; })()`);
await sleep(2600); await shot('5-results');
log.fps = await ev(`window.__perf().fps`);
log.errors = await ev(`JSON.stringify(window.__errs ?? null)`);
console.log(JSON.stringify(log));
proc.kill(); await sleep(300); process.exit(0);
