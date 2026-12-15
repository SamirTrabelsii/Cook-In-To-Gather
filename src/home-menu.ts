import './home-menu.css';
import './panels.css';
import './hud-ingame.css';
import { useIslands } from './worlds-islands';
import { icon, type IconName } from './icons';
import homeIsle from './menu-art/island-home.webp';
import italyIsle from './menu-art/island-italy.webp';
import japanIsle from './menu-art/island-japan.webp';
import sprouts from './menu-art/sprouts.webp';

/**
 * The home menu: a sidebar, a big Play button and two picture cards over a picture of the real game.
 * It only moves the title screen's pieces (built by hud.ts) around, so the game, the buttons' actions
 * and the progress code stay the same. ?look=classic keeps the old single card.
 */
type View = 'home' | 'worlds' | 'multi' | 'howto';

const NAV: [View, IconName, string][] = [
  ['home', 'home', 'Home'],
  ['worlds', 'worlds', 'Worlds'],
  ['multi', 'multi', 'Multiplayer'],
  ['howto', 'howto', 'How to play'],
];

export function useHomeMenu(root: HTMLElement): void {
  const title = root.querySelector<HTMLElement>('[data-id="title"]')!;
  const old = title.querySelector<HTMLElement>('.card')!;
  const id = (name: string) => old.querySelector<HTMLElement>(`[data-id="${name}"]`)!;
  const logo = old.querySelector<HTMLElement>('.logo')!;
  const sub = old.querySelector<HTMLElement>('.sub')!;
  const howto = old.querySelector<HTMLDetailsElement>('.howto')!;
  const online = old.querySelector<HTMLElement>('.online')!;
  const startBtn = id('startBtn');

  const home = document.createElement('div');
  home.className = 'home';
  home.innerHTML = `
    <nav class="side">
      <div class="navlist">
        ${NAV.map(([v, ic, name]) => `<button data-view="${v}">${icon(ic)}${name}</button>`).join('')}
        <button data-a="settings">${icon('settings')}Settings</button>
      </div>
    </nav>
    <div class="stage">
      <div class="corner">
        <button data-mute aria-label="Sound on or off">${icon('soundOn')}</button>
        <button data-a="fullscreen" aria-label="Full screen">${icon('fullscreen')}</button>
      </div>
      <section data-page="home">
        <h2><span>Ready to</span><b>cook?</b></h2>
        <p>Choose your next adventure…</p>
        <button class="play" data-a="start">▶ PLAY</button>
        <div class="next"></div>
        <div class="homecards">
          <button class="hcard multi" data-view="multi"><span class="art"><img src="${sprouts}" alt="" /></span><span class="txt"><b>Multiplayer</b>Host or join a room with friends</span></button>
          <button class="hcard worlds" data-view="worlds"><span class="art"><img src="${italyIsle}" alt="" /><img class="mid" src="${homeIsle}" alt="" /><img src="${japanIsle}" alt="" /></span><span class="txt"><b>Worlds</b>Pick your next kitchen</span></button>
        </div>
      </section>
      <section data-page="worlds" class="card wide"><h3>Worlds</h3></section>
      <section data-page="multi" class="lobby"><h3>Play with friends</h3></section>
      <section data-page="howto" class="howpage"><h3>How to play</h3></section>
      <div class="foot"></div>
    </div>`;

  const side = home.querySelector<HTMLElement>('.side')!;
  const page = (v: View) => home.querySelector<HTMLElement>(`[data-page="${v}"]`)!;
  // The wordmark sits on its own small wooden plaque, so its colours stay readable.
  const plaque = document.createElement('div');
  plaque.className = 'card logobox';
  plaque.append(logo);
  side.prepend(plaque);
  page('worlds').append(id('levels'), startBtn);
  page('multi').append(sub, online);
  // Online play: the same Host / Join controls, laid out as two picture cards.
  const netctl = online.querySelector<HTMLElement>('[data-id="netctl"]')!;
  const hostBtn = netctl.querySelector<HTMLButtonElement>('[data-a="host"]')!;
  const codeIn = netctl.querySelector<HTMLInputElement>('input')!;
  const joinBtn = netctl.querySelector<HTMLButtonElement>('[data-a="join"]')!;
  const lobbyCard = (cls: string, art: string, title: string, text: string, ...controls: HTMLElement[]) => {
    const c = document.createElement('div');
    c.className = `lcard ${cls}`;
    c.innerHTML = `<div class="art">${art}</div><h4>${title}</h4><p>${text}</p><div class="ctl"></div>`;
    c.querySelector('.ctl')!.append(...controls);
    return c;
  };
  netctl.replaceChildren(
    lobbyCard('host', `<img src="${sprouts}" alt="" />`, 'Host a game', 'Open a room and share the code with your friends. You pick the kitchen.', hostBtn),
    lobbyCard('join', `<img src="${italyIsle}" alt="" /><img class="mid" src="${homeIsle}" alt="" /><img src="${japanIsle}" alt="" />`, 'Join a friend', 'Got a room code or an invite link? Type the code here.', codeIn, joinBtn),
  );
  hostBtn.classList.add('go');
  joinBtn.classList.add('go');
  // How to play: a controls card (the same table and help lines the Hud keeps updated) and a card per rule.
  const ICON_OF: Record<string, IconName> = { salads: 'salad', soups: 'soup', plates: 'plate', growing: 'grow', compost: 'compost', pizza: 'pizza', pasta: 'pasta', weather: 'weather' };
  const rules = document.createElement('div');
  rules.className = 'rules2';
  howto.querySelectorAll('ul.rules > li').forEach((li) => {
    const b = li.querySelector('b');
    const name = (b?.textContent ?? 'Orders').replace(/:$/, '');
    b?.remove();
    const c = document.createElement('div');
    c.className = 'rule';
    c.innerHTML = `<span class="ri">${icon(ICON_OF[name.toLowerCase()] ?? 'orders', 30)}</span><div><b>${name}</b><p>${li.innerHTML.trim()}</p></div>`;
    rules.append(c);
  });
  const controls = document.createElement('div');
  controls.className = 'ctrlcard card';
  controls.innerHTML = '<h4>Controls</h4>';
  controls.append(howto.querySelector('table')!, ...howto.querySelectorAll('p.solo'));
  const grid = document.createElement('div');
  grid.className = 'guidegrid';
  grid.append(controls, rules);
  page('howto').append(grid);
  home.querySelector('.foot')!.append(id('joined'), id('hostnote'));
  title.replaceChildren(home);
  // The Sprouts peek over the pause and results cards.
  for (const name of ['pause', 'over']) {
    const card = root.querySelector<HTMLElement>(`[data-id="${name}"] .card`);
    if (card) card.insertAdjacentHTML('afterbegin', `<img class="pop" src="${sprouts}" alt="" />`);
  }
  // The Worlds page shows floating toy islands; `?worlds=list` keeps the plain list of kitchens.
  if (new URLSearchParams(location.search).get('worlds') !== 'list') useIslands(page('worlds'), page('worlds').querySelector<HTMLElement>('[data-id="levels"]')!);
  document.documentElement.classList.add('homemenu');

  const show = (v: View) => {
    home.dataset.view = v;
    side.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    home.querySelector('.stage')!.scrollTop = 0;
  };
  home.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-view]');
    if (b?.tagName !== 'BUTTON') return;
    b.blur();
    show(b.dataset.view as View);
  });
  // An invite link opens straight on the room.
  show(new URLSearchParams(location.search).has('join') ? 'multi' : 'home');

  // The big Play button follows the hidden Start button: same kitchen, and gone for online guests.
  const play = home.querySelector<HTMLElement>('.play')!;
  const next = home.querySelector<HTMLElement>('.next')!;
  const sync = () => {
    next.textContent = /“(.+)”/.exec(startBtn.textContent ?? '')?.[1] ?? '';
    play.classList.toggle('hidden', startBtn.classList.contains('hidden'));
  };
  new MutationObserver(sync).observe(startBtn, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  sync();

  // Sound button: moves the Volume slider, so the setting is saved the usual way.
  const volume = root.querySelector<HTMLInputElement>('input[data-set="master"]')!;
  const mute = home.querySelector<HTMLButtonElement>('[data-mute]')!;
  let before = Number(volume.value) || 80;
  const paintMute = () => (mute.innerHTML = icon(Number(volume.value) ? 'soundOn' : 'soundOff'));
  volume.addEventListener('input', paintMute);
  mute.addEventListener('click', () => {
    mute.blur();
    if (Number(volume.value)) before = Number(volume.value);
    volume.value = Number(volume.value) ? '0' : String(before);
    volume.dispatchEvent(new Event('input'));
  });
  paintMute();
}
