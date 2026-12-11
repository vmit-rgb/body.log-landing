/*
 * Three made-up cases (LANDING-STRUCTURE.md, block 2, Olesia 2026-11-29). Each
 * phone shows the case's home; a tap on the phone or the link under it turns
 * to the case's own section(s) and back to home. The screens change by the M3
 * fade through: the old one fades out fast, the new one fades in and grows
 * from 92 %. The screens are all in the markup, the extra ones hidden, so
 * without JavaScript home shows and the link stays hidden. Once the page has
 * loaded, the hidden screens load too, so a tap never waits for one.
 */

import { EFFECTS, play, SPATIAL, whenDone } from './motion';

const SHOW = { uk: 'показати', en: 'show' } as const;

/** Loads every screen once the page itself has loaded. */
function loadAll(doc: Document, shots: readonly HTMLImageElement[]): void {
  const eager = () => shots.forEach((shot) => shot.setAttribute('loading', 'eager'));
  if (doc.readyState === 'complete') eager();
  else doc.defaultView?.addEventListener('load', eager, { once: true });
}

/** The old screen fades out, the new one fades in after it and grows into place. */
function fadeThrough(from: HTMLImageElement, to: HTMLImageElement): void {
  to.hidden = false;
  const out = play(from, [{ opacity: 1 }, { opacity: 0 }], { ...EFFECTS.fast, fill: 'forwards' });
  whenDone(out, () => {
    from.hidden = true;
    out?.cancel();
  });
  const after = out ? EFFECTS.fast.duration : 0;
  play(to, [{ opacity: 0 }, { opacity: 1 }], { ...EFFECTS.default, delay: after, fill: 'backwards' });
  play(to, [{ transform: 'scale(.92)' }, { transform: 'none' }], { ...SPATIAL.fast, delay: after, fill: 'backwards' });
}

/** Wires the phone and the link under it in every case, in the page's language. */
export function wireCases(doc: Document, lang: keyof typeof SHOW): void {
  const say = SHOW[lang];
  const all: HTMLImageElement[] = [];
  for (const card of doc.querySelectorAll<HTMLElement>('[data-case]')) {
    const phone = card.querySelector<HTMLElement>('.case__phone');
    const shots = [...card.querySelectorAll<HTMLImageElement>('.case__phone img')];
    const link = card.querySelector<HTMLButtonElement>('[data-case-next]');
    if (!phone || !link || shots.length < 2) continue;
    all.push(...shots);
    let at = 0;
    const label = () => {
      link.textContent = `${say}: ${shots[(at + 1) % shots.length]!.dataset.label ?? ''}`;
    };
    const turn = () => {
      // a turn still running ends at once, so only the shown screen stays
      shots.forEach((shot) => shot.getAnimations?.().forEach((run) => run.finish()));
      const from = shots[at]!;
      at = (at + 1) % shots.length;
      fadeThrough(from, shots[at]!);
      label();
    };
    link.addEventListener('click', turn);
    phone.addEventListener('click', turn);
    phone.classList.add('case__phone--turns');
    label();
    link.hidden = false;
  }
  loadAll(doc, all);
}
