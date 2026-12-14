// Frame-rate benchmark: opens ?bench and prints window.__bench (keep the window visible).
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Usage: node tools/bench.mjs [url] 
// Needs the dev server (npm run dev) and Google Chrome. Set CHROME to its path if it is not in the usual place.
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = join(tmpdir(), 'cook-in-to-gather-bench');
const [url = 'http://localhost:5173/?bench'] = process.argv.slice(2);
const port = 9333;
const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion',
  '--no-default-browser-check', '--window-size=1600,900', '--new-window', url], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let k = 0; k < 40 && !target; k++) {
  await sleep(500);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page' && t.url.startsWith(url.split('?')[0])); } catch {}
}
if (!target) { console.error('no target'); proc.kill(); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
const evaluate = (expression) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
let out = null;
for (let k = 0; k < 60 && !out; k++) {
  await sleep(1000);
  const r = await evaluate('JSON.stringify({vis: document.visibilityState, label: document.querySelector(".benchbox")?.textContent, bench: window.__bench ?? null, perf: window.__perf ? window.__perf() : null, size: [innerWidth, innerHeight, devicePixelRatio]})');
  const v = JSON.parse(r?.result?.value ?? 'null');
  if (v?.bench) out = v;
  if (k % 5 === 0) console.log(k, v?.vis, v?.label, JSON.stringify(v?.perf));
}
console.log(JSON.stringify(out, null, 1));
ws.close(); proc.kill();
await sleep(500); process.exit(0);
