// Pictures for the home menu, taken from the real game -> src/menu-art/
// Usage: node tools/home-art.mjs [url]   (needs npm run dev and Google Chrome)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [base = 'http://localhost:5173'] = process.argv.slice(2);
const outDir = 'src/menu-art';
mkdirSync(outDir, { recursive: true });
const port = 9336;
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), 'cook-in-to-gather-art')}`, '--headless=new',
  '--use-angle=default', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let k = 0; k < 40 && !ver; k++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {} }
const conn = (url) => new Promise((res) => { const ws = new WebSocket(url); let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  ws.onopen = () => res({ call: (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); }) }); });
const browser = await conn(ver.webSocketDebuggerUrl);
const { result } = await browser.call('Target.createTarget', { url: base });
const { result: att } = await browser.call('Target.attachToTarget', { targetId: result.targetId, flatten: true });
const sid = att.sessionId;
const ev = async (expr) => (await browser.call('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid)).result?.result?.value;
const size = (width, height) => browser.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sid);
const shot = async (name, quality) => {
  const r = await browser.call('Page.captureScreenshot', { format: 'jpeg', quality }, sid);
  writeFileSync(`${outDir}/${name}.jpg`, Buffer.from(r.result.data, 'base64'));
};
await size(1600, 900);
for (let k = 0; k < 60; k++) { if (await ev('!!window.__game')) break; await sleep(250); }
// A kitchen with four cooks, without the HUD, seen lower and closer than in play.
const scene = async (level, pos, look, fov, spots = '[]') => {
  await ev(`(() => { const g = window.__game; g.loadLevel(${level}); for (const d of ['kb1','kb2','pad0','pad1']) g.assign(d); g.start(); g.orders = [];
    ${spots}.forEach(([x, z], k) => { const c = g.cooks[k]; c.place(x, z); c.dirX = 0; c.dirZ = 1; }); g.version++;
    document.getElementById('hud').style.display = 'none'; })()`);
  await sleep(700);
  await ev(`(() => { const c = window.__camera; c.position.set(${pos}); c.fov = ${fov}; c.lookAt(${look}); c.updateProjectionMatrix(); })()`);
  await sleep(900);
};
// The cooks stand on the right, where the menu leaves the picture free.
await scene(7, '3.5, 9, 11', '-0.6, 0, 0.2', 36, '[[1.2, -1.6], [3.2, -0.2], [4.6, 1.4], [2.4, 1.6]]');
await shot('hero', 72);
await size(360, 240);
await sleep(500);
await scene(10, '0, 7, 9', '0, 0, 0', 40);
await shot('world', 80);
// Two cooks side by side, seen close up, for the Multiplayer card.
await ev(`(() => { const g = window.__game; g.loadLevel(1); g.assign('kb1'); g.assign('kb2'); g.start(); g.orders = [];
  g.cooks[0].place(-0.55, 1); g.cooks[1].place(0.55, 1); for (const c of g.cooks) { c.dirX = 0; c.dirZ = 1; } g.version++; })()`);
await sleep(900);
await ev(`(() => { const g = window.__game; const c = window.__camera; const [a, b] = g.cooks; const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
  c.position.set(x, 4, z + 2.4); c.fov = 30; c.lookAt(x, 0.5, z); c.updateProjectionMatrix(); })()`);
await sleep(900);
await shot('cooks', 82);
proc.kill(); await sleep(300); process.exit(0);
