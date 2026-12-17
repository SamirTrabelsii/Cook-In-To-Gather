// Online check: host + guest in Sushi Train; the guest must see belts and the sushi mat in sync.
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Usage: node tools/net-sushi.mjs [url] [lag] [loss]
// Needs the dev server (npm run dev) and Google Chrome. Set CHROME to its path if it is not in the usual place.
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = join(tmpdir(), 'cook-in-to-gather-net-sushi');
const [base = 'http://localhost:5173', lag = '120', loss = '5'] = process.argv.slice(2);
const port = 9334;
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  '--disable-features=CalculateNativeWinOcclusion', '--window-size=900,700', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let k = 0; k < 40 && !ver; k++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {} }
const conn = (url) => new Promise((res) => { const ws = new WebSocket(url); let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  ws.onopen = () => res({ ws, call: (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); }) }); });
const browser = await conn(ver.webSocketDebuggerUrl);
async function openPage(url) {
  const { result } = await browser.call('Target.createTarget', { url, newWindow: true });
  const { result: att } = await browser.call('Target.attachToTarget', { targetId: result.targetId, flatten: true });
  const sid = att.sessionId;
  const ev = async (expr) => { const r = await browser.call('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  return { targetId: result.targetId, ev };
}
const waitFor = async (page, expr, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await page.ev(expr).catch(() => null); if (v) return v; await sleep(250); } throw new Error('timeout: ' + expr); };
const key = (code, ms) => `(async () => { dispatchEvent(new KeyboardEvent('keydown', { code: '${code}' })); await new Promise(r => setTimeout(r, ${ms})); dispatchEvent(new KeyboardEvent('keyup', { code: '${code}' })); return true; })()`;
const report = {};
const hold = (code, ms) => key(code, ms);
try {
  const H = await openPage(base);
  await waitFor(H, `!!window.__net`);
  await H.ev(`window.__game.loadLevel(10), true`); // Sushi Train
  await H.ev(`document.querySelector('[data-a=host]').click(), true`);
  const code = await waitFor(H, `window.__net().host?.code || ''`);
  const G = await openPage(`${base}?join=${code}&lag=${lag}&loss=${loss}`);
  const t0 = Date.now();
  await waitFor(G, `window.__net().guest?.connected`);
  report.connectMs = Date.now() - t0;
  await sleep(1000);
  report.guestSeesKitchen = await G.ev(`window.__game.def.name + ' / ' + window.__game.state`);
  await G.ev(key('KeyE', 80));
  await waitFor(G, `window.__net().guest.mine.size === 1`);
  report.afterJoin = { host: await H.ev(`window.__game.state`), guest: await G.ev(`window.__game.state`) };
  await sleep(800);
  await G.ev(key('KeyE', 80)); // Grab on the title screen starts the round (host decides)
  await waitFor(H, `window.__game.state === 'playing'`);
  await waitFor(G, `window.__game.state === 'playing'`);
  report.started = { host: await H.ev(`window.__game.def.name`), guest: await G.ev(`window.__game.def.name`), guestTitleHidden: await G.ev(`document.querySelector('[data-id=title]').classList.contains('hidden')`) };
  // Host puts fish, rice and a half-made roll on the belt / mat; the guest must see them move and arrive.
  const line = `window.__game.level.beltTiles.filter(t => t.j === 3).sort((a, b) => a.i - b.i)`;
  await H.ev(`(() => { const g = window.__game; const L = ${line}; g.putOn(L[0], g.spawn('ingredient', 'fish')); const m = g.level.tiles.find(t => t.kind === 'mat'); const s = g.spawn('ingredient', 'nori'); g.putOn(m, s); s.kind = 'sushi'; s.contents = ['cucumber']; s.soup = 'rice'; g.version++; return true })()`);
  const seen = [];
  for (let k = 0; k < 8; k++) { await sleep(400); seen.push(await G.ev(`${line}.map(t => t.item ? 'F' + t.progress.toFixed(1) : '-').join(' ')`)); }
  report.guestBelt = seen;
  report.beltEnd = { host: await H.ev(`${line}.map(t => t.item?.ingredient ?? '-').join()`), guest: await G.ev(`${line}.map(t => t.item?.ingredient ?? '-').join()`) };
  report.matOnGuest = await G.ev(`(() => { const it = window.__game.level.tiles.find(t => t.kind === 'mat').item; return it ? [it.kind, it.soup, it.contents.join('+'), it.chopped, it.look].join(' ') : null })()`);
  report.netGuest = await G.ev(`window.__perf().net`);
  report.netHost = await H.ev(`window.__perf().net`);
  report.fps = { host: Math.round(await H.ev(`window.__perf().fps`)), guest: Math.round(await G.ev(`window.__perf().fps`)) };
  report.timers = { host: +(await H.ev(`window.__game.timeLeft`)).toFixed(1), guest: +(await G.ev(`window.__game.timeLeft`)).toFixed(1) };
  report.orders = { host: await H.ev(`window.__game.orders.map(o => o.recipe).join()`), guest: await G.ev(`window.__game.orders.map(o => o.recipe).join()`) };
  report.errors = { host: await H.ev(`window.__errs?.length ?? 0`), guest: await G.ev(`window.__errs?.length ?? 0`) };
  await browser.call('Target.closeTarget', { targetId: G.targetId });
  await sleep(3000);
  report.afterLeave = await H.ev(`window.__game.cooks.map(c => c.control).join()`);
} catch (e) { report.error = String(e); }
console.log(JSON.stringify(report, null, 1));
proc.kill(); await sleep(300); process.exit(0);
