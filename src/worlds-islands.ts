import './worlds-islands.css';
import { CHAPTERS } from './levels';
import { icon } from './icons';

/**
 * TRIAL Worlds page, turned on with ?worlds=islands: one floating toy island per country, with that
 * country's kitchens underneath. It reads everything (locks, stars, the picked kitchen) from the
 * kitchen cards hud.ts builds, and picks a kitchen by clicking them, so the rules stay in one place.
 */
const ART = import.meta.glob('./menu-art/island-*.webp', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;

export function useIslands(page: HTMLElement, levels: HTMLElement): void {
  page.classList.add('isles');
  page.classList.remove('card', 'wide');
  page.querySelector('h3')!.textContent = 'Choose a kitchen garden';
  const sea = document.createElement('div');
  sea.className = 'sea';
  sea.innerHTML = CHAPTERS.map(
    (c) => `<button class="isle" data-isle="${c.id}">
      <img src="${ART[`./menu-art/island-${c.id}.webp`]}" alt="" />
      <span class="lock" title="Earn a star in the kitchen before">${icon('lock', 38)}</span>
      <span class="sign"><b>${c.name.replace(/^\S+\s/, '')}</b><i>${c.place || c.tag}</i><span class="vine"><em></em></span><small></small></span>
    </button>`,
  ).join('');
  page.insertBefore(sea, levels);

  /** The island on show; a locked one can be looked at without picking a kitchen. */
  let shown = 0;
  let picked = '';
  const cardsOf = (k: number) => {
    const out: HTMLButtonElement[] = [];
    let chapter = '';
    for (const el of levels.children) {
      if (el.classList.contains('chap')) chapter = el.classList[1].slice('chap-'.length);
      else if (chapter === CHAPTERS[k].id) out.push(el as HTMLButtonElement);
    }
    return out;
  };

  const paint = () => {
    const sel = levels.querySelector<HTMLElement>('.lvl.sel');
    // A new pick (arrow keys, controller, a click) brings its island to the middle.
    if (sel && sel.dataset.arg !== picked) {
      picked = sel.dataset.arg!;
      shown = Math.max(0, CHAPTERS.findIndex((_, k) => cardsOf(k).includes(sel as HTMLButtonElement)));
    }
    sea.querySelectorAll<HTMLElement>('.isle').forEach((isle, k) => {
      const cards = cardsOf(k);
      const stars = cards.reduce((n, c) => n + (c.querySelector('.stars')?.textContent?.split('★').length ?? 1) - 1, 0);
      isle.style.setProperty('--at', String(k - shown));
      isle.classList.toggle('on', k === shown);
      isle.classList.toggle('locked', cards.every((c) => c.classList.contains('locked')));
      isle.querySelector('.sign small')!.textContent = `★ ${stars} / ${cards.length * 3}`;
      isle.querySelector<HTMLElement>('.vine em')!.style.width = `${(stars / (cards.length * 3)) * 100}%`;
      for (const c of cards) c.classList.toggle('away', k !== shown);
    });
    page.classList.toggle('peek', !sel || sel.classList.contains('away'));
  };

  sea.addEventListener('click', (e) => {
    const isle = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-isle]');
    if (!isle) return;
    isle.blur();
    shown = CHAPTERS.findIndex((c) => c.id === isle.dataset.isle);
    const open = cardsOf(shown).filter((c) => !c.classList.contains('locked'));
    const first = open.find((c) => !c.querySelector('.stars')!.textContent!.includes('★')) ?? open.at(-1);
    paint();
    if (first && !open.some((c) => c.classList.contains('sel'))) first.click();
  });
  // hud.ts rewrites the cards whenever the pick or the progress changes.
  new MutationObserver(paint).observe(levels, { childList: true });
  paint();
}
