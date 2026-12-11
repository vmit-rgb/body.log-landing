/*
 * Three made-up cases (LANDING-STRUCTURE.md, block 2, Olesia 2026-11-29). Each
 * phone shows the case's home; the link under it turns to the case's own
 * section(s) and back to home (Нитка's choice, «тапом на телефон або кнопкою»).
 * The screens are all in the markup, the extra ones hidden, so without
 * JavaScript home shows and the link stays hidden.
 */

import { EFFECTS, play } from './motion';

const SHOW = { uk: 'показати', en: 'show' } as const;

/** Wires the link under every case's phone, in the page's language. */
export function wireCases(doc: Document, lang: keyof typeof SHOW): void {
  const say = SHOW[lang];
  for (const card of doc.querySelectorAll<HTMLElement>('[data-case]')) {
    const shots = [...card.querySelectorAll<HTMLImageElement>('.case__phone img')];
    const link = card.querySelector<HTMLButtonElement>('[data-case-next]');
    if (!link || shots.length < 2) continue;
    let at = 0;
    const label = () => {
      link.textContent = `${say}: ${shots[(at + 1) % shots.length]!.dataset.label ?? ''}`;
    };
    link.addEventListener('click', () => {
      at = (at + 1) % shots.length;
      shots.forEach((shot, i) => { shot.hidden = i !== at; });
      play(shots[at], [{ opacity: 0.2 }, { opacity: 1 }], EFFECTS.default);
      label();
    });
    label();
    link.hidden = false;
  }
}
