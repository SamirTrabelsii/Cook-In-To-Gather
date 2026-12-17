import type { BenchResult } from './bench';
import { COOK_COLORS, SHAPE_GLYPHS } from './cook';
import { COMBO_WINDOW, comboBonus, type Game, type GuideStep } from './game';
import { keyName, REMAP_ACTIONS, type DeviceId, type KeyAction, type Keyboard } from './input';
import { ICON, ING_NAME } from './ingredients';
import { CHAPTERS, LEVELS, RECIPES, starsFor } from './levels';
import type { Progress, Settings } from './progress';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

export type HudAction =
  | 'start'
  | 'stress'
  | 'shadows'
  | 'res'
  | 'bots'
  | 'batch'
  | 'bench'
  | 'fullscreen'
  | 'host'
  | 'join'
  | 'copy'
  | 'level'
  | 'retry'
  | 'next'
  | 'kitchens'
  | 'resume'
  | 'settings'
  | 'closeSettings'
  | 'quality'
  | 'perf'
  | 'colorHelp'
  | 'chopStyle'
  | 'relaxed'
  | 'keys'
  | 'remap'
  | 'resetKeys';

const TEMPLATE = `
<div class="top">
  <div class="orders" data-id="orders"></div>
  <div class="scorebox">
    <div class="label" data-id="levelName">Kitchen</div>
    <div class="score" data-id="score">0</div>
    <div class="starmeter" data-id="starmeter"></div>
    <div class="clock" data-id="clock">3:00</div>
    <div class="combo" data-id="combo"><span data-id="comboText"></span><span class="cbar"><span data-id="comboFill"></span></span></div>
  </div>
</div>
<div class="netbadge hidden" data-id="badge"></div>
<div class="toast" data-id="toast"></div>
<div class="weather hidden" data-id="weather"></div>
<div class="guide hidden" data-id="guide"><div class="gorder" data-id="gorder"></div><div class="gstep" data-id="gstep"></div><div class="gtip" data-id="gtip"></div></div>
<div class="intro hidden" data-id="intro"><b data-id="introName"></b><span data-id="introTip"></span></div>
<div class="rotate" data-id="rotate">↻ Turn your device sideways to play</div>
<div class="soundlock hidden" data-id="soundlock">🔇 The browser is holding the sound back. Click or press any key to turn it on.</div>
<div class="bottom">
  <div class="players" data-id="players"></div>
  <div class="perf hidden" data-id="perfbox">
    <pre data-id="perf">measuring…</pre>
    <div class="btns">
      <button data-a="stress"></button><button data-a="batch"></button>
      <button data-a="shadows"></button><button data-a="res"></button>
      <button data-a="bots"></button><button data-a="bench">Benchmark (B)</button>
      <button data-a="fullscreen">Fullscreen</button>
    </div>
  </div>
</div>

<div class="overlay" data-id="title">
  <div class="card wide">
    <h1 class="logo" aria-label="Cook'in To'gather">
      <span class="logo-cook" aria-hidden="true">Cook'in</span>
      <span class="logo-together" aria-hidden="true"><span class="logo-to">TO</span><span class="logo-leaf"></span><span class="logo-gather">GATHER</span></span>
    </h1>
    <p class="sub">Co-op cooking for 1–4 sprouts · keyboards, controllers, touch or online</p>
    <div class="levels" data-id="levels"></div>
    <div class="joined" data-id="joined"></div>
    <button class="big" data-a="start" data-id="startBtn">Start</button>
    <div class="hostnote hidden" data-id="hostnote">The host picks the kitchen and starts the round.</div>
    <details class="howto">
      <summary>How to play</summary>
      <table class="controls">
        <thead><tr><th></th><th>Move</th><th>Grab / drop</th><th data-id="chopHead">Chop · wash (hold)</th><th>Dash</th></tr></thead>
        <tbody data-id="kbRows"></tbody>
        <tr><td><b>Controller</b></td><td>Stick or D-pad</td><td>A / ✕</td><td>X / ▢</td><td>B / ◯</td></tr>
      </table>
      <p class="solo" data-id="pingHelp"></p>
      <p class="solo">Playing alone? You get two cooks: switch between them with <b>R</b> (Keyboard 1), <b>Y</b> (Keyboard 2), <b>Y / △</b> on a controller, or the Swap button on a touch screen.</p>
      <ul class="rules">
        <li><b>Salads:</b> take veg from a crate, chop it on a board, put it on a plate, bring the plate to a green serving counter.</li>
        <li><b>Soups:</b> put 3 chopped veg of one kind in a pot on a stove. When it dings, pour it onto a plate. Leave it too long and it burns.</li>
        <li><b>Plates:</b> in some kitchens served plates come back dirty. Drop them in the sink and hold Chop to wash.</li>
        <li><b>Growing:</b> plant a seed packet in a planter, then water it with the can (fill the can at a sink). Harvest when it's ripe.</li>
        <li><b>Compost:</b> scraps, mistakes and burnt food go in the compost bin. Every 3 make a fertiliser bag (+5 points); fertilised plants grow twice as fast.</li>
        <li><b>Pizza:</b> hold Chop on a board to roll dough into a base, add chopped toppings, bake it in the oven, then serve it as it is.</li>
        <li><b>Pasta:</b> one pack of pasta fills a pot. Pour it onto a plate and add up to 2 chopped toppings.</li>
        <li><b>Weather:</b> in garden kitchens, rain waters the planters and a heatwave dries them fast.</li>
        <li>Orders that run out cost 10 points. Fast service earns tips.</li>
      </ul>
    </details>
    <div class="online">
      <div class="netctl" data-id="netctl">
        <b>Play online:</b>
        <button data-a="host">Host a game</button>
        <span>or</span>
        <input data-id="code" placeholder="CODE" maxlength="8" spellcheck="false" autocomplete="off" />
        <button data-a="join">Join</button>
      </div>
      <div class="netinfo" data-id="netinfo"></div>
      <button class="hidden" data-a="copy" data-id="copy">Copy invite link</button>
    </div>
    <div class="cardfoot">
      <button class="ghost" data-a="settings">⚙ Settings</button>
      <span class="note">Esc pauses · P shows the performance panel</span>
    </div>
  </div>
</div>

<div class="overlay hidden" data-id="over">
  <div class="card">
    <div class="kitchen" data-id="overLevel"></div>
    <h1 data-id="overTitle">Time's up!</h1>
    <div class="bigstars" data-id="overStars"></div>
    <p class="result" data-id="overText"></p>
    <p class="details" data-id="overDetails"></p>
    <div class="row">
      <button class="big" data-a="retry">Play again <small>(Grab)</small></button>
      <button class="big alt" data-a="next" data-id="nextBtn">Next kitchen</button>
      <button class="big alt" data-a="kitchens">Kitchens <small>(Dash)</small></button>
    </div>
    <div class="hostnote hidden" data-id="overnote">Waiting for the host…</div>
  </div>
</div>

<div class="overlay hidden" data-id="pause">
  <div class="card">
    <h1>Paused</h1>
    <div class="col">
      <button class="big" data-a="resume">Resume</button>
      <button class="big alt" data-a="retry">Restart</button>
      <button class="big alt" data-a="kitchens">Quit to kitchens</button>
      <button class="big alt" data-a="settings">Settings</button>
    </div>
  </div>
</div>

<div class="overlay hidden" data-id="settingsBox">
  <div class="card settingscard">
    <h1>Settings</h1>
    <div class="settings">
      <label>Volume <input type="range" min="0" max="100" data-set="master" /></label>
      <label>Music <input type="range" min="0" max="100" data-set="music" /></label>
      <label>Sounds <input type="range" min="0" max="100" data-set="sfx" /></label>
      <label>Graphics <button class="ghost" data-a="quality" data-id="qualityBtn"></button></label>
      <label>Performance panel <button class="ghost" data-a="perf" data-id="perfBtn"></button></label>
      <label>Colour-blind help <button class="ghost" data-a="colorHelp" data-id="colorHelpBtn"></button></label>
      <label>Chop and wash <button class="ghost" data-a="chopStyle" data-id="chopBtn"></button></label>
      <label>Relaxed mode <button class="ghost" data-a="relaxed" data-id="relaxedBtn"></button></label>
      <p class="setnote">Relaxed: rounds last 50% longer, and their stars and best scores are kept apart.</p>
      <label>Keyboard keys <button class="ghost" data-a="keys" data-id="keysBtn"></button></label>
      <div class="keymap hidden" data-id="keysBox">
        <table><thead><tr><th></th><th>Keyboard 1</th><th>Keyboard 2</th></tr></thead><tbody data-id="keyRows"></tbody></table>
        <div class="keyfoot"><span data-id="keyNote">Click a key, then press the new one. Esc cancels.</span><button class="ghost" data-a="resetKeys">Reset to default</button></div>
      </div>
    </div>
    <button class="big" data-a="closeSettings">Done</button>
  </div>
</div>
<div class="benchbox hidden" data-id="bench"></div>
`;

export class Hud {
  private el: Record<string, HTMLElement> = {};
  private buttons: Record<string, HTMLButtonElement> = {};
  private cards = new Map<number, { el: HTMLElement; fill: HTMLElement }>();
  private seen = -1;
  private tick = 0;
  private toastSeq = -1;
  private lastScore = -1;
  private menuKey = '';
  /** Set by main: whether this screen can pick kitchens (local or host). */
  canPick = true;
  paused = false;
  /** The round that just ended set a new best score. */
  newBest = false;
  /** Names of the local player's buttons, for hints ("press E"). Set by main. */
  keyHint: (action: 'grab' | 'use' | 'dash' | 'swap' | 'move' | 'ping') => string = (a) => a;
  private lastState = '';
  private introUntil = 0;
  private lastCombo = -1;
  /** The serve whose ticket got its stamp already. */
  private stampedSeq = -1;
  private readonly calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private root: HTMLElement,
    onAction: (a: HudAction, arg?: number) => void,
    private progress: Progress,
    private settings: Settings,
    onSettings: () => void,
  ) {
    root.innerHTML = TEMPLATE;
    root.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => (this.el[e.dataset.id!] = e));
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (!b) return;
      e.stopPropagation();
      b.blur();
      onAction(b.dataset.a as HudAction, b.dataset.arg !== undefined ? Number(b.dataset.arg) : undefined);
    });
    root.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => (this.buttons[b.dataset.a!] = b));
    root.querySelectorAll<HTMLInputElement>('input[data-set]').forEach((input) => {
      const key = input.dataset.set as 'master' | 'music' | 'sfx';
      input.value = String(Math.round(settings[key] * 100));
      input.addEventListener('input', () => {
        settings[key] = Number(input.value) / 100;
        onSettings();
      });
    });
    this.syncSettings();
  }

  setButtons(labels: Partial<Record<HudAction, string>>): void {
    for (const [k, v] of Object.entries(labels)) if (this.buttons[k]) this.buttons[k].textContent = v;
  }

  joinCode(): string {
    return (this.el.code as HTMLInputElement).value.trim().toUpperCase();
  }

  showSettings(on: boolean): void {
    this.el.settingsBox.classList.toggle('hidden', !on);
    this.syncSettings();
  }
  get settingsOpen(): boolean {
    return !this.el.settingsBox.classList.contains('hidden');
  }

  syncSettings(): void {
    const s = this.settings;
    this.el.qualityBtn.textContent = { high: 'High', medium: 'Medium', low: 'Low (fastest)' }[s.quality];
    this.el.perfBtn.textContent = s.perf ? 'Shown' : 'Hidden';
    this.el.perfbox.classList.toggle('hidden', !s.perf);
    this.el.colorHelpBtn.textContent = s.colorHelp ? 'On · shapes and words' : 'Off';
    this.el.chopBtn.textContent = s.chop === 'tap' ? 'Tap again and again' : 'Hold the button';
    this.el.relaxedBtn.textContent = s.relaxed ? 'On · 50% more time' : 'Off';
    this.el.keysBtn.textContent = this.el.keysBox.classList.contains('hidden') ? 'Change…' : 'Hide';
    this.root.classList.toggle('cb', s.colorHelp);
    // Keyboard keys: one row per action, one button per keyboard.
    const label: Record<string, string> = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', grab: 'Grab / drop', use: 'Chop · wash', dash: 'Dash', ping: 'Ping' };
    this.el.keyRows.innerHTML = REMAP_ACTIONS.map(
      (a, k) =>
        `<tr><td>${label[a]}</td>` +
        (['kb1', 'kb2'] as const)
          .map((dev, d) => `<td><button class="key${this.capturing === d * REMAP_ACTIONS.length + k ? ' wait' : ''}" data-a="remap" data-arg="${d * REMAP_ACTIONS.length + k}">${this.capturing === d * REMAP_ACTIONS.length + k ? 'Press a key…' : esc(this.keyText(dev, a))}</button></td>`)
          .join('') +
        '</tr>',
    ).join('');
    // The "How to play" table and ping line follow the keys too.
    const move = (dev: Keyboard) => (['up', 'left', 'down', 'right'] as const).map((a) => this.keyText(dev, a)).join(' ');
    this.el.kbRows.innerHTML = (['kb1', 'kb2'] as const)
      .map((dev, d) => `<tr><td><b>Keyboard ${d + 1}</b></td><td>${esc(move(dev))}</td><td>${esc(this.keyText(dev, 'grab'))}</td><td>${esc(this.keyText(dev, 'use'))}</td><td>${esc(this.keyText(dev, 'dash'))}</td></tr>`)
      .join('');
    this.el.chopHead.textContent = s.chop === 'tap' ? 'Chop · wash (tap)' : 'Chop · wash (hold)';
    this.el.pingHelp.innerHTML = `<b>Ping</b> a spot for your friends: <b>${esc(this.keyText('kb1', 'ping'))}</b> (Keyboard 1), <b>${esc(this.keyText('kb2', 'ping'))}</b> (Keyboard 2), a shoulder button on a controller, or the Ping button on touch.`;
    this.menuKey = '';
    this.seen = -1;
  }

  /** Which key setting is waiting for a key press (-1: none). */
  capturing = -1;
  get keysOpen(): boolean {
    return !this.el.keysBox.classList.contains('hidden');
  }
  showKeys(on: boolean): void {
    this.el.keysBox.classList.toggle('hidden', !on);
    this.syncSettings();
  }

  /** Names of a keyboard player's keys for an action ("O or Enter"). */
  keyText(dev: Keyboard, a: KeyAction): string {
    return this.settings.keys[dev][a].map(keyName).join(' or ');
  }

  /** A player's colour dot; with colour-blind help it also carries their shape. */
  private mark(index: number): string {
    const glyph = this.settings.colorHelp ? SHAPE_GLYPHS[index] : '';
    return `<span class="dot${glyph ? ' shaped' : ''}" style="background:${hex(COOK_COLORS[index])}">${glyph}</span>`;
  }

  /** Online status: `info` goes in the start card, `badge` stays on screen during play. */
  setNet(info: string, badge: string, online: boolean, invite: boolean): void {
    if (this.el.netinfo.textContent !== info) this.el.netinfo.textContent = info;
    this.el.netctl.classList.toggle('hidden', online);
    this.el.copy.classList.toggle('hidden', !invite);
    this.el.badge.classList.toggle('hidden', !badge);
    if (this.el.badge.textContent !== badge) this.el.badge.textContent = badge;
  }

  setPerf(text: string): void {
    if (this.settings.perf) this.el.perf.textContent = text;
  }

  /** Force the menus to redraw (after progress or online status changes). */
  invalidate(): void {
    this.seen = -1;
  }

  update(game: Game, now: number, soundOn: boolean, deviceName: (d: DeviceId | 'bot') => string): void {
    if (game.version !== this.seen) {
      this.seen = game.version;
      this.rebuild(game, deviceName);
    }
    if (game.state !== this.lastState) {
      this.lastState = game.state;
      if (game.state === 'playing' && !game.def.tutorialOrders) {
        this.el.introName.textContent = game.def.name;
        this.el.introTip.textContent = game.def.tip + (game.solo ? ` Playing solo: press ${this.keyHint('swap')} to switch cooks.` : ` Press ${this.keyHint('ping')} to ping a spot for your team.`);
        this.introUntil = now + 7000;
        this.el.intro.classList.remove('hidden');
      }
    }
    if (this.introUntil && now > this.introUntil) {
      this.introUntil = 0;
      this.el.intro.classList.add('hidden');
    }
    if (now - this.tick < 66) return; // ~15 updates a second is plenty for text
    this.tick = now;
    for (const o of game.orders) {
      const c = this.cards.get(o.id);
      if (!c) continue;
      const f = o.time / o.total;
      c.fill.style.width = `${(f * 100).toFixed(1)}%`;
      c.el.classList.toggle('urgent', f < 0.25);
      c.el.classList.toggle('rush', game.rushOrders.has(o.id));
    }
    if (game.score !== this.lastScore) {
      this.lastScore = game.score;
      const s = this.el.score;
      s.textContent = String(game.score);
      s.classList.remove('bump');
      void s.offsetWidth;
      s.classList.add('bump');
      this.el.starmeter.innerHTML = game.def.stars
        .map((need) => `<span class="${game.score >= need ? 'on' : ''}" title="${need} points">★</span>`)
        .join('');
    }
    // Combo on the score plaque: it pops in at ×2, and fades out when the combo breaks.
    const combo = game.state === 'playing' && game.combo >= 2;
    this.el.combo.classList.toggle('on', combo);
    if (combo && game.combo !== this.lastCombo) {
      this.el.comboText.innerHTML = `Combo <b>×${game.combo}</b> <small>+${comboBonus(game.combo)} tip</small>`;
      this.el.combo.classList.remove('pop');
      void this.el.combo.offsetWidth;
      this.el.combo.classList.add('pop');
    }
    this.lastCombo = game.combo;
    if (combo) this.el.comboFill.style.width = `${Math.max(0, Math.min(1, game.comboLeft / COMBO_WINDOW)) * 100}%`;
    const t = Math.ceil(game.timeLeft);
    this.el.clock.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    this.el.clock.classList.toggle('urgent', game.state === 'playing' && t <= 30);
    this.el.clock.classList.toggle('hidden', !!game.def.tutorialOrders);
    const rush = game.state === 'playing' && game.rushLeft > 0;
    const wx = game.state === 'playing' && game.weather !== 'clear';
    this.el.weather.classList.toggle('hidden', !wx && !rush);
    this.el.weather.classList.toggle('rush', rush);
    if (rush) {
      this.el.weather.textContent = `🔔 Dinner rush · clear ${game.rushOrders.size} for +${game.def.rush!.bonus} · ${Math.ceil(game.rushLeft)}s`;
      this.el.weather.classList.add('heat');
    } else if (wx) {
      const left = Math.ceil(game.weatherLeft);
      this.el.weather.textContent =
        game.weather === 'rain' ? `🌧️ Rain · the planters water themselves · ${left}s` : `☀️ Heatwave · the soil dries 3× faster · ${left}s`;
      this.el.weather.classList.toggle('heat', game.weather === 'heat');
    }

    const toast = game.toast;
    const te = this.el.toast;
    if (toast && toast.seq !== this.toastSeq) {
      this.toastSeq = toast.seq;
      te.textContent = toast.text;
      te.className = `toast show ${toast.good ? 'good' : 'bad'}`;
    } else if (!toast && te.classList.contains('show')) {
      te.className = 'toast';
    }
    this.el.soundlock.classList.toggle('hidden', soundOn || game.state !== 'playing');
  }

  /** Coins fly from the serving counter (screen position x, y) to the score plaque. */
  coins(x: number, y: number, n: number): void {
    if (this.calm) return;
    const to = this.el.score.getBoundingClientRect();
    const tx = to.left + to.width / 2;
    const ty = to.top + to.height / 2;
    for (let k = 0; k < n; k++) {
      const c = document.createElement('div');
      c.className = 'coin';
      c.style.left = `${x}px`;
      c.style.top = `${y}px`;
      this.root.appendChild(c);
      // Each coin pops up a little, then arcs to the plaque.
      const sx = (k - (n - 1) / 2) * 22;
      const anim = c.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 },
          { transform: `translate(calc(-50% + ${sx}px), calc(-50% - 46px)) scale(1)`, opacity: 1, offset: 0.3 },
          { transform: `translate(calc(-50% + ${tx - x}px), calc(-50% + ${ty - y}px)) scale(0.7)`, opacity: 0.9 },
        ],
        { duration: 780, delay: k * 70, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'backwards' },
      );
      anim.onfinish = () => c.remove();
    }
  }

  showBench(results: BenchResult[] | null, status = ''): void {
    const box = this.el.bench;
    if (!results) {
      box.classList.toggle('hidden', !status);
      box.innerHTML = status ? `<b>Benchmark running</b><br>${status}<br><small>Keep this tab visible.</small>` : '';
      return;
    }
    const rows = results
      .map(
        (r) =>
          `<tr><td>${r.label}</td><td>${r.objects.toLocaleString()}</td><td>${r.drawCalls.toLocaleString()}</td>` +
          `<td><b>${r.fps.toFixed(0)}</b></td><td>${r.low1Fps.toFixed(0)}</td><td>${r.worstMs.toFixed(1)}</td><td>${r.cpuMs.toFixed(1)}</td></tr>`,
      )
      .join('');
    box.innerHTML =
      `<b>Benchmark results</b><table><tr><th>Scene</th><th>Objects</th><th>Draw calls</th><th>FPS</th>` +
      `<th>1% low</th><th>Worst ms</th><th>CPU ms</th></tr>${rows}</table>` +
      `<small>FPS is capped by the screen's refresh rate. Click to close.</small>`;
    box.classList.remove('hidden');
    box.onclick = () => box.classList.add('hidden');
  }

  private rebuild(game: Game, deviceName: (d: DeviceId | 'bot') => string): void {
    // Order cards: keep existing ones so their CSS transitions don't restart.
    const live = new Set(game.orders.map((o) => o.id));
    const served = game.lastServe;
    for (const [id, c] of this.cards) {
      if (live.has(id)) continue;
      this.cards.delete(id);
      if (served && served.order === id && served.seq !== this.stampedSeq && game.state === 'playing') {
        // Served: a green stamp lands on the ticket, then the ticket slides away.
        this.stampedSeq = served.seq;
        const stamp = document.createElement('div');
        stamp.className = 'stamp';
        stamp.innerHTML = '<span>✓</span>Served';
        c.el.appendChild(stamp);
        c.el.classList.add('served');
        setTimeout(() => c.el.remove(), this.calm ? 500 : 950);
      } else c.el.remove();
    }
    for (const o of game.orders) {
      if (this.cards.has(o.id)) continue;
      const r = RECIPES[o.recipe];
      const el = document.createElement('div');
      el.className = `order ${r.kind}`;
      const dish =
        r.kind === 'soup'
          ? `🥣<small>${ICON[r.parts[0]]}×3</small>`
          : r.kind === 'bowl'
            ? `${ICON[r.base!]}<small>${r.parts.map((i) => ICON[i]).join('')}</small>`
            : r.kind === 'sushi'
              ? `🍣<small>${r.parts.map((i) => ICON[i]).join('')}</small>`
              : r.parts.map((i) => ICON[i]).join('');
      // Colour-blind help: what goes in, in words, so no icon has to be told apart by its colour.
      const n = (i: keyof typeof ING_NAME) => ING_NAME[i].toLowerCase();
      const words =
        r.kind === 'soup'
          ? `3 × ${n(r.parts[0])}`
          : r.kind === 'bowl'
            ? `${n(r.base!)} + ${r.parts.map(n).join(' + ')}`
            : r.kind === 'sushi'
              ? `roll: ${r.parts.map(n).join(' + ')}`
              : r.kind === 'pizza'
                ? `pizza: ${r.parts.map(n).join(' + ')}`
                : r.parts.map(n).join(' + ');
      el.innerHTML = `<div class="dish">${dish}</div><div class="words">${esc(words)}</div><div class="name">${esc(r.name)}</div><div class="bar"><div class="fill"></div></div>`;
      this.el.orders.appendChild(el);
      this.cards.set(o.id, { el, fill: el.querySelector('.fill') as HTMLElement });
    }
    this.el.levelName.textContent = game.relaxed ? `${game.def.name} · relaxed` : game.def.name;
    this.lastScore = -1;
    this.rebuildGuide(game);
    if (game.state !== 'playing') {
      this.el.intro.classList.add('hidden');
      this.introUntil = 0;
    }

    this.el.players.innerHTML = game.cooks
      .filter((c) => c.active)
      .map(
        (c) => `<div class="player ${c.control !== 'bot' ? 'human' : ''}">
          ${this.mark(c.index)}
          <b>P${c.index + 1}</b> ${c.idle ? `Your other cook · ${esc(this.keyHint('swap'))} to swap` : esc(deviceName(c.control))}</div>`,
      )
      .join('');

    const st = game.state;
    this.el.title.classList.toggle('hidden', st !== 'title');
    this.el.over.classList.toggle('hidden', st !== 'over');
    this.el.pause.classList.toggle('hidden', !this.paused || st !== 'playing');
    if (st === 'title') this.rebuildTitle(game, deviceName);
    if (st === 'over') this.rebuildOver(game);
  }

  private rebuildTitle(game: Game, deviceName: (d: DeviceId | 'bot') => string): void {
    const relaxed = this.settings.relaxed;
    const key = `${game.levelIndex}|${this.canPick}|${relaxed}|${JSON.stringify(this.progress.best)}`;
    if (key !== this.menuKey) {
      this.menuKey = key;
      this.el.levels.innerHTML = LEVELS.map((def, k) => {
        const chapter = k === 0 || LEVELS[k - 1].chapter !== def.chapter ? CHAPTERS.find((c) => c.id === def.chapter) : undefined;
        const head = chapter
          ? `<div class="chap chap-${chapter.id}"><span class="ribbon">${esc(chapter.name)}${chapter.place ? `<small>${esc(chapter.place)}</small>` : ''}</span><span class="tag">${esc(chapter.tag)}</span></div>`
          : '';
        const open = this.progress.unlocked(k);
        // In relaxed mode the cards show the relaxed stars and best scores, which are kept apart.
        const stars = this.progress.stars(k, relaxed);
        const best = this.progress.bestOf(k, relaxed);
        const sel = k === game.levelIndex ? 'sel' : '';
        return `${head}<button class="lvl ${sel} ${open ? '' : 'locked'}" data-a="level" data-arg="${k}" ${open && this.canPick ? '' : 'disabled'}>
          <span class="num">${k + 1}</span>
          <b>${esc(def.name)}</b>
          <span class="blurb">${open ? esc(def.blurb) : '🔒 Earn a star in the kitchen before'}</span>
          <span class="stars">${starText(stars)}</span>
          <span class="best">${best ? `${relaxed ? 'Relaxed best' : 'Best'} ${best}` : ' '}</span>
        </button>`;
      }).join('');
    }
    const humans = game.cooks.filter((c) => c.control !== 'bot');
    this.el.joined.innerHTML = humans.length
      ? humans
          .map((c) => `<span class="chip">${this.mark(c.index)}${esc(deviceName(c.control))}</span>`)
          .join('') + `<span class="chip ghost">+ press a key or button to join</span>`
      : `<span class="hint">Press any key or controller button to join (up to 4 players), or just tap to start</span>`;
    const name = game.def.name;
    this.el.startBtn.textContent = humans.length ? `Start “${name}”  (Grab)` : `Start “${name}”`;
    this.el.startBtn.classList.toggle('hidden', !this.canPick);
    this.el.hostnote.classList.toggle('hidden', this.canPick);
  }

  private rebuildGuide(game: Game): void {
    const g = game.guide;
    const seq = game.def.tutorialOrders;
    const show = !!g && !!seq && game.state === 'playing';
    this.el.guide.classList.toggle('hidden', !show);
    if (!show || !g || !seq) return;
    const k = this.keyHint;
    const order = game.orders[0];
    const r = order ? RECIPES[order.recipe] : null;
    const ing = g.ing ? `${ICON[g.ing]} ${g.ing}` : '';
    this.el.gorder.innerHTML = r
      ? `Order ${Math.min(game.served + 1, seq.length)} of ${seq.length}: <b>${esc(r.name)}</b> ${r.parts.map((p) => ICON[p]).join(' + ')}`
      : 'Well done!';
    // One hint at a time, naming the real buttons of the devices in play (remapped keys included).
    const key = (a: 'grab' | 'use' | 'dash' | 'swap') => `<kbd>${esc(k(a))}</kbd>`;
    const chop =
      this.settings.chop === 'tap'
        ? `Tap ${key('use')} again and again at the board to chop the ${ing}.`
        : `Hold ${key('use')} at the board to chop the ${ing}.`;
    const steps: Record<GuideStep, string> = {
      move: `Walk with <b>${esc(k('move'))}</b>. Follow the yellow arrow to the ${ing} crate.`,
      take: `Go to the ${ing} crate (follow the arrow) and press ${key('grab')} to pick one up.`,
      board: `Face a chopping board and press ${key('grab')} to put it down.`,
      chop,
      plate: `Get a plate from the stack with ${key('grab')}, then press ${key('grab')} at the chopped food to put them together.`,
      serve: `Carry the plate to the green counter and press ${key('grab')} to serve it.`,
    };
    this.el.gstep.innerHTML = steps[g.step] ?? '';
    // From the second order on, once the basics are known, one extra tip.
    const tips = [
      '',
      `Tip: press ${key('dash')} to dash.`,
      game.solo ? `Tip: press ${key('swap')} to switch to your other cook.` : 'Tip: split the work. One chops while the other plates.',
    ];
    const tip = tips[Math.min(game.served, tips.length - 1)];
    this.el.gtip.innerHTML = tip;
    this.el.gtip.classList.toggle('hidden', !tip);
  }

  private rebuildOver(game: Game): void {
    const def = game.def;
    const training = !!def.tutorialOrders;
    this.el.overTitle.textContent = training ? 'Training complete!' : "Time's up!";
    const stars = starsFor(def, game.score);
    this.el.overLevel.textContent = def.name;
    this.el.overStars.innerHTML = [0, 1, 2]
      .map((k) => `<span class="${k < stars ? 'on' : ''}" style="animation-delay:${0.3 + k * 0.4}s">★</span>`)
      .join('');
    const best = this.progress.bestOf(game.levelIndex, game.relaxed);
    const kind = game.relaxed ? 'relaxed best' : 'best';
    this.el.overText.innerHTML = `Score <b>${game.score}</b>${this.newBest ? ` · <span class="newbest">New ${kind}!</span>` : ` · ${kind} ${best}`}`;
    const next = def.stars[Math.min(2, stars)];
    if (training) this.el.overDetails.textContent = `You're ready for ${LEVELS[game.levelIndex + 1]?.name ?? 'the kitchens'}.`;
    else this.el.overDetails.textContent =
      `${game.served} served · ${game.expired} missed` +
      (game.burnt ? ` · ${game.burnt} burnt` : '') +
      (game.composted ? ` · ${game.composted} compost bag${game.composted === 1 ? '' : 's'}` : '') +
      (game.bestCombo >= 2 ? ` · best combo ×${game.bestCombo}` : '') +
      (stars < 3 ? ` · ${next} points for ${stars + 1} star${stars ? 's' : ''}` : ' · perfect!');
    const k = game.levelIndex;
    const hasNext = k + 1 < LEVELS.length && this.progress.unlocked(k + 1);
    this.el.nextBtn.classList.toggle('hidden', !hasNext || !this.canPick);
    this.el.over.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.toggleAttribute('disabled', !this.canPick));
    this.el.overnote.classList.toggle('hidden', this.canPick);
  }
}
