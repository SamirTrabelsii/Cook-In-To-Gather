// Phone check: frame rate in the four kitchens of `npm run shots`, with a phone-sized landscape screen
// (844 × 390, pixel ratio 3, touch) and the CPU slowed down 4× (Chrome DevTools throttling), for each graphics setting.
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Usage: node tools/phone-perf.mjs [url] [throttle]
// Needs the dev server (npm run dev) and Google Chrome. Set CHROME to its path if it is not in the usual place. Keep the window visible.
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = join(tmpdir(), 'cook-in-to-gather-phone');
const [base = 'http://localhost:5173', throttle = '4'] = process.argv.slice(2);
const port = 9336;
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  '--disable-features=CalculateNativeWinOcclusion', '--window-size=1000,600', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let k = 0; k < 40 && !ver; k++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {} }
const conn = (url) => new Promise((res) => { const ws = new WebSocket(url); let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  ws.onopen = () => res({ call: (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); }) }); });
const browser = await conn(ver.webSocketDebuggerUrl);
const { result } = await browser.call('Target.createTarget', { url: 'about:blank', newWindow: true });
const { result: att } = await browser.call('Target.attachToTarget', { targetId: result.targetId, flatten: true });
const sid = att.sessionId;
const ev = async (expr) => { const r = await browser.call('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
await browser.call('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }, sid);
await browser.call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sid);
await browser.call('Emulation.setCPUThrottlingRate', { rate: Number(throttle) }, sid);
const KITCHENS = [1, 2, 5, 9];
const rows = [];
for (const quality of ['high', 'medium', 'low']) {
  await browser.call('Page.navigate', { url: base }, sid);
  await sleep(1500);
  await ev(`localStorage.setItem('sprout-kitchen.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('sprout-kitchen.settings') || '{}'), quality: '${quality}' })), true`);
  await browser.call('Page.reload', {}, sid);
  await sleep(2000); // the old page still answers for a moment
  for (let k = 0; k < 60; k++) { if (await ev('!!window.__game')) break; await sleep(250); }
  for (const lv of KITCHENS) {
    await ev(`(() => { const g = window.__game; g.toTitle(); g.loadLevel(${lv}); g.assign('kb1'); g.assign('kb2'); g.setBots(true); g.start(); return true; })()`);
    // Warm up, then three readings of the 240-frame window; keep the middle one (laptops are noisy).
    await sleep(4500);
    const samples = [];
    for (let n = 0; n < 3; n++) { samples.push(await ev(`window.__perf()`)); await sleep(2500); }
    const p = samples.sort((a, b) => a.fps - b.fps)[1];
    rows.push({ quality, kitchen: await ev('window.__game.def.name'), fps: +p.fps.toFixed(1), low1: +p.low1Fps.toFixed(0), cpuMs: +p.cpuMs.toFixed(1), drawCalls: p.drawCalls, triangles: p.triangles, render: await ev(`document.querySelector('canvas').width + 'x' + document.querySelector('canvas').height`) });
    console.log(JSON.stringify(rows.at(-1)));
  }
}
console.table(rows);
proc.kill(); await sleep(300); process.exit(0);
