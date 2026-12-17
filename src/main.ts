import * as THREE from 'three';
import './style.css';
import { Sfx } from './audio';
import { Bench, type BenchResult } from './bench';
import { Game, type GameOutput, type GameState } from './game';
import { Hud, type HudAction } from './hud';
import { defaultKeys, Input, keyName, REMAP_ACTIONS, RESERVED_KEYS, type ControlState, type DeviceId, type KeyAction, type Keyboard } from './input';
import { COUNTER_H } from './level';
import { useBistroLook } from './look-bistro';
import { useHomeMenu } from './home-menu';
import { LEVELS, starsFor } from './levels';
// The online code loads only when someone hosts or joins.
import type { NetGuest } from './net/guest';
import type { NetHost } from './net/host';
import type { NetOptions } from './net/peer';
import { r2, r3 } from './net/protocol';
import { defaultSignalUrl } from './net/signal';
import { Particles } from './particles';
import { loadSettings, Progress, saveSettings, type Quality } from './progress';
import { PerfMeter, type FrameStats } from './perf';
import { Stress } from './stress';
import { TouchPad } from './touch';

// Every script error is kept in window.__errs, so the browser tools (shots, net:soup…) can report them.
const errs: string[] = [];
Object.assign(window, { __errs: errs });
addEventListener('error', (e) => errs.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errs.push(String(e.reason)));

const params = new URLSearchParams(location.search);
const settings = loadSettings();
const progress = new Progress();

// ---- renderer, camera, lights ------------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
/** Render resolutions, sharpest first. Rebuilt on resize: the screen scale changes with zoom or another monitor. */
const resSteps = () => [...new Set([Math.min(devicePixelRatio, 2), 1, 0.75, 0.5])];
let RES_STEPS = resSteps();
let resIndex = 0;
renderer.setPixelRatio(RES_STEPS[0]);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('app')!.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe9f2); // soft sky, as in the key art
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.5, 120);

const hemi = new THREE.HemisphereLight(0xfff6e6, 0x7a9a55, 1.5); // warm sky, grass bounce
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6c4, 2.5); // late-morning sun
sun.position.set(-6, 14, 8);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 2, far: 40 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const SHADOW_STEPS = [2048, 1024, 0];
let shadowIndex = 0;

// ---- online mode ----------------------------------------------------------------

type Mode = 'local' | 'host' | 'guest';
let mode: Mode = 'local';
let host: NetHost | null = null;
let guest: NetGuest | null = null;
const netOpts: NetOptions = {
  lag: Math.max(0, Number(params.get('lag')) || 0),
  loss: Math.max(0, Math.min(90, Number(params.get('loss')) || 0)),
};
const signalUrl = defaultSignalUrl(params);

// ---- game objects -------------------------------------------------------------

const sfx = new Sfx();
sfx.setVolumes(settings);
const fx = new Particles();
scene.add(fx.mesh);
/** On the host, every sound and particle burst is also queued for the guests. */
const out: GameOutput = {
  sound(name, pan) {
    sfx.play(name, pan);
    host?.queueFx([0, name, r2(pan)]);
  },
  burst(x, y, z, color, count, speed, up = 2.2, size = 0.07, grav = 9) {
    fx.burst(x, y, z, color, count, speed, up, size, grav);
    host?.queueFx([1, r2(x), r2(y), r2(z), color, count, r2(speed), r2(up), r3(size), r2(grav)]);
  },
};
if (params.get('look') === 'bistro') useBistroLook(renderer, scene, hemi, sun);
const game = new Game(scene, out, fx, progress.unlocked(progress.last) ? progress.last : 0);
const stress = new Stress(-9, 9, -4.2, 7.5);
scene.add(stress.group);
const input = new Input(() => sfx.unlock());
const perf = new PerfMeter();
const stats: FrameStats = { fps: 0, avgMs: 0, low1Fps: 0, worstMs: 0, cpuMs: 0 };
const readControl = (d: DeviceId, o: ControlState) => (d.startsWith('r') && host ? host.read(d, o) : input.read(d, o));

const bench = new Bench(
  (s) => {
    stress.setInstanced(s.instanced);
    stress.setLevel(s.stress);
    if (!game.botsEnabled) game.setBots(true);
    syncButtons();
  },
  (results: BenchResult[]) => {
    stress.setInstanced(false);
    stress.setLevel(0);
    syncButtons();
    hud.showBench(results);
    Object.assign(window, { __bench: results });
    console.table(results);
  },
);

const hud = new Hud(document.getElementById('hud')!, onAction, progress, settings, () => {
  sfx.setVolumes(settings);
  saveSettings(settings);
});
// The home menu rearranges the title screen. ?look=classic keeps the old single card.
if (params.get('look') !== 'classic') useHomeMenu(document.getElementById('hud')!);
let paused = false;
const touch = new TouchPad(
  document.getElementById('hud')!,
  () => {
    sfx.unlock();
    input.addActivity('touch');
  },
  () => setPaused(!paused),
);
input.touch = touch;

/** The local players' devices, for button hints ("press E"). */
function localDevices(): string[] {
  const out: string[] = [];
  for (const c of game.cooks) {
    if (c.control === 'bot') continue;
    const m = /^r(\d+)\.(.+)$/.exec(c.control);
    if (m && !(guest && Number(m[1]) === guest.id)) continue;
    const d = m ? m[2] : c.control;
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
type HintAction = 'grab' | 'use' | 'dash' | 'swap' | 'move' | 'ping';
const HINTS: Record<'pad' | 'touch', Record<HintAction, string>> = {
  pad: { grab: 'A', use: 'X', dash: 'B', swap: 'Y', move: 'the stick', ping: 'RB' },
  touch: { grab: 'Grab', use: 'Chop', dash: 'Dash', swap: 'Swap', move: 'your thumb on the left side', ping: 'Ping' },
};
/** The real button for an action on one device: keyboards use the player's own (maybe remapped) keys. */
function hintFor(d: string, a: HintAction): string {
  if (d === 'kb1' || d === 'kb2') {
    const k = settings.keys[d];
    if (a === 'move') return (['up', 'left', 'down', 'right'] as const).map((m) => keyName(k[m][0])).join(' ');
    return keyName(k[a][0]);
  }
  return HINTS[d.startsWith('pad') ? 'pad' : 'touch'][a];
}
hud.keyHint = (a) => {
  const devs = localDevices();
  const names = (devs.length ? devs : [touch.used ? 'touch' : 'kb1']).map((d) => hintFor(d, a));
  return [...new Set(names)].join(' / ');
};

function deviceName(d: DeviceId | 'bot'): string {
  if (d === 'bot') return 'Bot (wanders)';
  const m = /^r(\d+)\.(.+)$/.exec(d);
  if (m) {
    const kind = m[2].startsWith('pad') ? 'controller' : 'keyboard';
    return guest && Number(m[1]) === guest.id ? `You · ${kind}` : `Online friend ${m[1]} · ${kind}`;
  }
  if (d === 'kb1' || d === 'kb2') return `Keyboard · ${hintFor(d, 'move')}`;
  if (d === 'touch') return 'Touch screen';
  return input.padName(d);
}

// ---- actions --------------------------------------------------------------------

/** Things only the host (or a local game) may do. */
const HOST_ONLY = new Set<HudAction>(['start', 'bots', 'bench', 'level', 'retry', 'next', 'kitchens']);

function onAction(a: HudAction, arg?: number): void {
  if (mode === 'guest' && HOST_ONLY.has(a)) return;
  switch (a) {
    case 'start':
      sfx.unlock();
      if (game.state === 'playing') break;
      // Clicked or tapped Start with nobody seated: seat the touch screen or the keyboard player.
      if (game.humans === 0) game.assign(touch.used ? 'touch' : 'kb1');
      if (touch.used && matchMedia('(pointer: coarse)').matches && !document.fullscreenElement) {
        void document.documentElement
          .requestFullscreen?.()
          .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
          .catch(() => {});
      }
      beginRound();
      break;
    case 'level':
      if (game.state === 'title' && arg !== undefined) selectLevel(arg);
      break;
    case 'retry':
      setPaused(false);
      beginRound();
      break;
    case 'next':
      if (selectLevel(game.levelIndex + 1)) beginRound();
      break;
    case 'kitchens':
      setPaused(false);
      game.toTitle();
      break;
    case 'resume':
      setPaused(false);
      break;
    case 'settings':
      hud.showSettings(true);
      break;
    case 'closeSettings':
      cancelCapture();
      hud.showSettings(false);
      break;
    case 'quality': {
      const order: Quality[] = ['high', 'medium', 'low'];
      settings.quality = order[(order.indexOf(settings.quality) + 1) % order.length];
      applyQuality();
      saveSettings(settings);
      hud.syncSettings();
      break;
    }
    case 'perf':
      settings.perf = !settings.perf;
      saveSettings(settings);
      hud.syncSettings();
      break;
    case 'colorHelp':
      settings.colorHelp = !settings.colorHelp;
      applyComfort();
      break;
    case 'chopStyle':
      settings.chop = settings.chop === 'hold' ? 'tap' : 'hold';
      applyComfort();
      break;
    case 'relaxed':
      // Takes effect from the next round (online, the host's setting counts).
      settings.relaxed = !settings.relaxed;
      applyComfort();
      break;
    case 'keys':
      cancelCapture();
      hud.showKeys(!hud.keysOpen);
      break;
    case 'remap':
      if (arg !== undefined) startCapture(arg);
      break;
    case 'resetKeys':
      cancelCapture();
      settings.keys = defaultKeys();
      applyComfort();
      break;
    case 'host':
      startHosting();
      break;
    case 'join':
      startJoining(hud.joinCode());
      break;
    case 'copy':
      if (host?.code) void navigator.clipboard?.writeText(inviteLink(host.code)).catch(() => {});
      break;
    case 'stress':
      stress.cycle();
      break;
    case 'batch':
      stress.setInstanced(!stress.instanced);
      break;
    case 'shadows':
      shadowIndex = (shadowIndex + 1) % SHADOW_STEPS.length;
      applyShadows();
      break;
    case 'res':
      resIndex = (resIndex + 1) % RES_STEPS.length;
      renderer.setPixelRatio(RES_STEPS[resIndex]);
      renderer.setSize(innerWidth, innerHeight);
      break;
    case 'bots':
      game.setBots(!game.botsEnabled);
      break;
    case 'bench':
      if (!bench.running) {
        if (game.state === 'title') beginRound();
        bench.start();
      }
      break;
    case 'fullscreen':
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => {});
      break;
  }
  syncButtons();
}

function selectLevel(k: number): boolean {
  if (k < 0 || k >= LEVELS.length || !progress.unlocked(k)) return false;
  if (k !== game.levelIndex) {
    game.loadLevel(k);
    progress.setLast(k);
    sfx.play('select');
    fitCamera();
  }
  return true;
}

/** Settings that change how the game reads or shows things (not the rules): apply and save them. */
function applyComfort(): void {
  input.setKeys(settings.keys);
  input.chopTap = settings.chop === 'tap';
  touch.setChopStyle(input.chopTap);
  for (const c of game.cooks) c.showShape(settings.colorHelp);
  saveSettings(settings);
  hud.syncSettings();
  hud.invalidate();
}

/** Key remapping: the next key pressed goes to this action (Esc cancels). A key taken from another action swaps with it. */
function startCapture(slot: number): void {
  const dev: Keyboard = slot < REMAP_ACTIONS.length ? 'kb1' : 'kb2';
  const action: KeyAction = REMAP_ACTIONS[slot % REMAP_ACTIONS.length];
  hud.capturing = slot;
  hud.syncSettings();
  input.capture = (code) => {
    hud.capturing = -1;
    if (code !== 'Escape' && !RESERVED_KEYS.has(code)) {
      const old = settings.keys[dev][action];
      for (const kb of ['kb1', 'kb2'] as const) {
        for (const a of Object.keys(settings.keys[kb]) as KeyAction[]) {
          if (kb === dev && a === action) continue;
          const list = settings.keys[kb][a];
          if (!list.includes(code)) continue;
          const left = list.filter((c) => c !== code);
          // The other action keeps working: it gets this action's old key if it had no other.
          settings.keys[kb][a] = left.length ? left : old.filter((c) => c !== code).slice(0, 1);
        }
      }
      settings.keys[dev][action] = [code];
    }
    applyComfort();
  };
}
function cancelCapture(): void {
  input.capture = null;
  hud.capturing = -1;
}

function setPaused(on: boolean): void {
  on = on && mode === 'local' && game.state === 'playing';
  if (on === paused) return;
  paused = on;
  hud.paused = on;
  hud.invalidate();
}

/** Graphics presets: shadow map size and render resolution. */
function applyQuality(): void {
  shadowIndex = { high: 0, medium: 1, low: 2 }[settings.quality];
  resIndex = settings.quality === 'high' ? 0 : Math.max(0, RES_STEPS.indexOf(settings.quality === 'medium' ? 1 : 0.75));
  applyShadows();
  renderer.setPixelRatio(RES_STEPS[resIndex]);
  renderer.setSize(innerWidth, innerHeight);
}

function startHosting(): void {
  if (mode !== 'local') return;
  mode = 'host';
  hud.invalidate();
  void import('./net/host').then(({ NetHost }) => {
    host = new NetHost(signalUrl, netOpts);
    hud.invalidate();
  });
}

function startJoining(code: string): void {
  if (mode !== 'local' || !/^[A-Z0-9]{4,8}$/.test(code)) return;
  mode = 'guest';
  hud.canPick = false;
  hud.invalidate();
  stress.setLevel(0);
  void import('./net/guest').then(({ NetGuest }) => {
    guest = new NetGuest(signalUrl, code, game, sfx, fx, netOpts);
  });
}

function inviteLink(code: string): string {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('join', code);
  return u.toString();
}

const COMMAND_KEYS: Record<string, HudAction> = {
  KeyP: 'perf',
  Digit1: 'stress',
  Digit2: 'shadows',
  Digit3: 'res',
  Digit4: 'bots',
  Digit5: 'batch',
  KeyB: 'bench',
  Space: 'start',
};

function applyShadows(): void {
  const size = SHADOW_STEPS[shadowIndex];
  sun.castShadow = size > 0;
  if (size > 0 && sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
}

function syncButtons(): void {
  hud.setButtons({
    stress: `Objects (1): +${stress.count.toLocaleString()}`,
    batch: `Drawing (5): ${stress.instanced ? 'instanced' : 'separate'}`,
    shadows: `Shadows (2): ${SHADOW_STEPS[shadowIndex] || 'off'}`,
    res: `Resolution (3): ${Math.round(RES_STEPS[resIndex] * 100)}%`,
    bots: `Bots (4): ${game.botsEnabled ? 'on' : 'off'}`,
  });
}

function syncNet(): void {
  if (host) {
    const n = host.online;
    const info = host.error || (host.code ? `Room ${host.code} · send your friends the invite link, or the code` : 'Opening a room…');
    const badge = host.code ? `Room ${host.code} · ${n} friend${n === 1 ? '' : 's'} online` : '';
    hud.setNet(info, badge, true, !!host.code);
  } else if (guest) {
    const line = guest.statusLine();
    hud.setNet(line, line, true, false);
  } else hud.setNet('', '', false, false);
}

// ---- rounds and joining ------------------------------------------------------------

let lastState: GameState = game.state;
let overAt = 0;

function beginRound(): void {
  setPaused(false);
  game.relaxed = settings.relaxed;
  game.start();
  out.sound('start', 0);
}

function handleInput(): void {
  for (const code of input.drainCommands()) {
    if (code === 'Escape') {
      if (hud.settingsOpen) hud.showSettings(false);
      else setPaused(!paused);
      continue;
    }
    const a = COMMAND_KEYS[code];
    if (a) onAction(a);
  }
  const local = input.drainActivity();
  if (guest) {
    for (const dev of local) guest.requestJoin(dev);
    return;
  }
  const remote = host ? host.drainJoins() : [];
  for (const dev of [...local, ...remote]) {
    if (bench.running || paused) continue;
    const cook = game.assign(dev);
    if (cook) {
      out.sound('join', cook.x / 7);
      out.burst(cook.x, 1, cook.z, cook.color, 16, 2.4, 3, 0.08);
    }
  }
  if (host) for (const id of host.drainLeaves()) game.release(`r${id}.`);
}

/** Players steer the menus with their own controls: left/right picks a kitchen, Grab starts, Dash goes back. */
function handleMenu(now: number): void {
  const m = game.menu;
  if (mode !== 'guest' && !hud.settingsOpen) {
    if (game.state === 'title') {
      if (m.move) selectLevel(game.levelIndex + m.move);
      if (m.grab) beginRound();
    } else if (game.state === 'over' && now - overAt > 1200) {
      if (m.grab) beginRound();
      else if (m.back) game.toTitle();
    }
  }
  m.move = 0;
  m.grab = m.back = false;
}

/** An order was served (here or, online, on the host): the cook hops and coins fly to the score. */
let shownServe = -1;
const SERVE_AT = new THREE.Vector3();
function showServe(): void {
  const s = game.lastServe;
  if (!s || s.seq === shownServe) return;
  shownServe = s.seq;
  if (game.state !== 'playing') return;
  game.cooks[s.cook]?.hop();
  const t = game.level.tiles[s.tile];
  if (!t) return;
  SERVE_AT.set(t.x, COUNTER_H + 0.4, t.z).project(camera);
  hud.coins(((SERVE_AT.x + 1) / 2) * innerWidth, ((1 - SERVE_AT.y) / 2) * innerHeight, Math.min(5, 2 + s.combo));
}

function onRoundOver(): void {
  const stars = starsFor(game.def, game.score);
  hud.newBest = progress.record(game.levelIndex, game.score, game.relaxed) && game.score > 0;
  hud.invalidate();
  for (let k = 0; k < stars; k++) setTimeout(() => sfx.play('star'), 300 + k * 400);
}

// ---- camera framing --------------------------------------------------------------------

// Weather tints the light: grey-blue rain, orange heatwave.
const SUN = { clear: new THREE.Color(0xfff2dd), rain: new THREE.Color(0xb8c8e8), heat: new THREE.Color(0xffb36b) };
const SKY = { clear: new THREE.Color(0xfff3e0), rain: new THREE.Color(0xc9d6ee), heat: new THREE.Color(0xffd9a8) };
const SUN_POWER = { clear: 2.6, rain: 1.7, heat: 3.1 };
function tintWeather(dt: number): void {
  const w = game.state === 'playing' ? game.weather : 'clear';
  const k = 1 - Math.exp(-dt * 2.5);
  sun.color.lerp(SUN[w], k);
  hemi.color.lerp(SKY[w], k);
  sun.intensity += (SUN_POWER[w] - sun.intensity) * k;
}

function fitCamera(): void {
  const aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  const pitch = THREE.MathUtils.degToRad(57);
  const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  const { w, h } = game.level;
  const dW = (w / 2 + 1.3) / Math.tan(hHalf);
  const dH = ((h / 2 + 1.6) * Math.sin(pitch) + 1) / Math.tan(vHalf);
  const d = Math.max(dW, dH);
  camera.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d + 0.6);
  camera.lookAt(0, 0, 0.6);
  camera.updateProjectionMatrix();
}
fitCamera();
addEventListener('resize', () => {
  const res = RES_STEPS[resIndex];
  RES_STEPS = resSteps();
  // Full resolution follows the screen; a lower choice stays what it was.
  resIndex = resIndex === 0 ? 0 : Math.max(0, RES_STEPS.indexOf(res));
  renderer.setPixelRatio(RES_STEPS[resIndex]);
  renderer.setSize(innerWidth, innerHeight);
  fitCamera();
});

// ---- measurements -------------------------------------------------------------------

const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const gpuName = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));

function countObjects(): number {
  let n = 0;
  scene.traverseVisible((o) => {
    if (o === fx.mesh) return;
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) n += im.count;
    else if ((o as THREE.Mesh).isMesh) n++;
  });
  return n;
}

let objects = countObjects();
let objectsAt = 0;
let perfAt = 0;
let drawCalls = 0;
let triangles = 0;
let snapCount = 0;
let snapRate = 0;
let netBytes = 0;
let netRate = 0;

function netLine(): string {
  const sim = netOpts.lag || netOpts.loss ? ` · simulated +${netOpts.lag} ms, ${netOpts.loss}% loss` : '';
  if (host) {
    const rtts = host.rtts;
    return `Online host · ${rtts.length} guest${rtts.length === 1 ? '' : 's'} · ping ${rtts.length ? rtts.join('/') + ' ms' : '–'} · up ${netRate.toFixed(1)} KB/s${sim}`;
  }
  if (guest) {
    const rtt = guest.link?.rtt ?? 0;
    return (
      `Online guest · ping ${rtt.toFixed(0)} ms · ${snapRate.toFixed(0)} snapshots/s · down ${netRate.toFixed(1)} KB/s\n` +
      `Prediction error ${(guest.lastError * 100).toFixed(1)} cm · corrections ${guest.corrections}${sim}`
    );
  }
  return 'Offline (local co-op)';
}

function measureNet(dtS: number): void {
  let bytes = 0;
  if (host) for (const p of host.peers.values()) bytes += p.bytesOut;
  if (guest?.link) bytes += guest.link.bytesIn;
  netRate = (bytes - netBytes) / 1024 / dtS;
  netBytes = bytes;
  const s = guest?.snapsReceived ?? 0;
  snapRate = (s - snapCount) / dtS;
  snapCount = s;
}

function perfText(): string {
  const w = renderer.domElement.width;
  const h = renderer.domElement.height;
  const lat = sfx.latencyMs;
  const pads = navigator.getGamepads ? navigator.getGamepads().filter((p) => p && p.connected).length : 0;
  return [
    `FPS ${stats.fps.toFixed(0)}  ·  ${stats.avgMs.toFixed(1)} ms per frame`,
    `1% low ${stats.low1Fps.toFixed(0)} fps  ·  worst ${stats.worstMs.toFixed(1)} ms  ·  hitches ${perf.hitches}`,
    `CPU ${stats.cpuMs.toFixed(2)} ms per frame (game + draw submit)`,
    `Draw calls ${drawCalls.toLocaleString()}  ·  triangles ${(triangles / 1000).toFixed(0)}k`,
    `Objects ${objects.toLocaleString()}  ·  items ${game.itemCount}  ·  render ${w}×${h}`,
    `Sound ${sfx.running ? `on · ${lat ?? '?'} ms output latency · ${sfx.played} played` : 'locked until a key or click'}`,
    `Controllers connected ${pads}`,
    netLine(),
    `GPU ${gpuName}`,
  ].join('\n');
}

if (import.meta.env.DEV) Object.assign(window, { __game: game, __input: input, __touch: touch, __net: () => ({ mode, host, guest }), __frame: (t: number) => drawFrame(t), __camera: camera });
Object.assign(window, {
  __perf: () => ({ ...stats, drawCalls, triangles, objects, hitches: perf.hitches, gpu: gpuName, state: game.state, net: netLine() }),
});

// ---- main loop: fixed 60 Hz simulation, render at the screen's rate ---------------------

const STEP = 1 / 60;
let acc = 0;
let lastSim = performance.now();
let lastFrame = performance.now();

function simulate(now: number): void {
  acc += Math.min(Math.max(now - lastSim, 0) / 1000, 0.25);
  lastSim = now;
  if (paused) acc = 0;
  let steps = 0;
  while (acc >= STEP && steps < 8) {
    if (guest) {
      guest.tick(input);
      game.coast(STEP);
    } else {
      game.step(STEP, readControl);
      host?.afterStep(game, now);
    }
    input.consumeEdges();
    acc -= STEP;
    steps++;
  }
  if (steps === 8) acc = 0;
  if (game.state !== lastState) {
    if (game.state === 'over') {
      overAt = now;
      onRoundOver();
    }
    lastState = game.state;
  }
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  drawFrame(now);
}

/** One frame of input, simulation and drawing (also called by the dev hook while the tab is hidden). */
function drawFrame(now: number): void {
  const frameMs = Math.min(Math.max(now - lastFrame, 0), 1000);
  lastFrame = now;
  const t0 = performance.now();

  input.poll();
  handleInput();
  simulate(now);
  handleMenu(now);
  sfx.setMusic(game.state === 'playing' ? 'play' : 'menu', game.state === 'playing' && game.timeLeft < 30);

  showServe();
  tintWeather(frameMs / 1000);
  guest?.render(frameMs / 1000);
  game.render(acc / STEP, paused ? 0 : frameMs / 1000, camera, now / 1000);
  touch.setVisible(game.state === 'playing' && !paused && localDevices().includes('touch'), game.solo);
  stress.update(now / 1000);
  renderer.render(scene, camera);
  drawCalls = renderer.info.render.calls;
  triangles = renderer.info.render.triangles;

  const cpuMs = performance.now() - t0;
  perf.push(frameMs, cpuMs);
  if (now - objectsAt > 1000) {
    objects = countObjects();
    objectsAt = now;
  }
  bench.frame(frameMs, cpuMs, drawCalls, objects);
  hud.update(game, now, sfx.running, deviceName);
  if (now - perfAt > 500) {
    measureNet((now - perfAt) / 1000);
    perfAt = now;
    perf.stats(stats);
    syncNet();
    hud.setPerf(perfText());
    if (bench.running) hud.showBench(null, bench.label);
  }
}

// Browsers stop drawing hidden tabs. Online, the game must keep running anyway
// (the host serves everyone), so a worker clock drives the simulation while hidden.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
ticker.onmessage = () => {
  if (!document.hidden) return;
  if (mode === 'local') {
    lastSim = performance.now(); // offline: just pause
    return;
  }
  const now = performance.now();
  handleInput();
  simulate(now);
  handleMenu(now);
};

addEventListener('gamepadconnected', () => syncButtons());

applyQuality();
applyComfort();
syncButtons();
requestAnimationFrame(frame);

const joinCode = params.get('join');
if (joinCode) startJoining(joinCode.toUpperCase());
if (params.has('bench')) setTimeout(() => onAction('bench'), 800);
