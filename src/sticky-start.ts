import { EASE, MS, play, whenDone } from './motion';

/*
 * «як почати \/» that sticks to the bottom of a phone screen: it comes up
 * once the same button in the hero has scrolled away, and goes down while
 * the «як почати» section itself is in view. Below that section its arrow
 * turns up, since the section is above by then. On desktop the card with
 * the QR code sticks instead, so there it never shows; a window resized
 * across the breakpoint follows.
 */

export interface StickyView {
  /** The hero's button has scrolled up off the screen. */
  readonly heroGone: boolean;
  /** Some of the «як почати» section is on screen. */
  readonly startSeen: boolean;
  /** The «як почати» section has scrolled up off the screen. */
  readonly startAbove?: boolean;
}

export function stickyShown(view: StickyView): boolean {
  return view.heroGone && !view.startSeen;
}

/** Which way the arrow points: to where «як почати» is. */
export function stickyArrow(view: StickyView): string {
  return view.startAbove ? '/\\' : '\\/';
}

/** Up from below the screen edge in 240 ms, and back down the same way; at once when motion is reduced. */
function slide(el: HTMLElement, shown: boolean, state: { shown: boolean }): void {
  if (shown === state.shown) return;
  state.shown = shown;
  el.getAnimations?.().forEach((run) => run.cancel());
  const below = { transform: 'translateY(calc(100% + var(--pad-screen-x) + env(safe-area-inset-bottom)))' };
  if (shown) {
    el.hidden = false;
    play(el, [below, { transform: 'none' }], { duration: MS.s, easing: EASE.out });
    return;
  }
  const out = play(el, [{ transform: 'none' }, below], { duration: MS.s, easing: EASE.in, fill: 'forwards' });
  whenDone(out, () => {
    if (state.shown) return;
    el.hidden = true;
    out?.cancel();
  });
}

/** The desktop layout's media query, or anything that answers like one. */
export interface Wide {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
}

export function wireStickyStart(doc: Document, wide: Wide): void {
  const button = doc.querySelector<HTMLElement>('[data-sticky-start]');
  const hero = doc.querySelector('.hero__start .button-primary');
  const start = doc.querySelector('#start');
  if (!button || !hero || !start || typeof IntersectionObserver !== 'function') return;
  const root = doc.documentElement;
  const arrow = button.querySelector('[data-arrow]');
  const state = { shown: false };
  let view: StickyView = { heroGone: false, startSeen: false, startAbove: false };

  const update = () => {
    const shown = !wide.matches && stickyShown(view);
    // «вгору» steps up above it while it is there (landing.css)
    root.toggleAttribute('data-sticky-shown', shown);
    if (arrow) arrow.textContent = stickyArrow(view);
    slide(button, shown, state);
  };
  // the end of the page keeps room for it, so it never covers the footer (landing.css)
  const fit = () => {
    if (!wide.matches) root.style.setProperty('--sticky-start-h', `${measure(button)}px`);
    update();
  };

  const watch = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const above = !entry.isIntersecting && entry.boundingClientRect.top < 0;
      if (entry.target === hero) view = { ...view, heroGone: above };
      else view = { ...view, startSeen: entry.isIntersecting, startAbove: above };
    }
    update();
  });
  watch.observe(hero);
  watch.observe(start);
  wide.addEventListener('change', fit);
  fit();
}

/** Its height while still hidden: shown for a moment out of sight. */
function measure(button: HTMLElement): number {
  const wasHidden = button.hidden;
  button.style.visibility = 'hidden';
  button.hidden = false;
  const height = button.offsetHeight;
  button.hidden = wasHidden;
  button.style.visibility = '';
  return height;
}
