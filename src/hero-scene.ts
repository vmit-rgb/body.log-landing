/*
 * The hero's ASCII scene and its month switcher (LANDING-STRUCTURE.md, block 1;
 * Olesia, 2026-11-29): the same v15 scenes as the app's header, starting with
 * this month; `< листопад >` turns through all twelve, round and round.
 *
 * The engine and the scenes (./hero/engine.js, ./hero/scenes/*.js) are byte
 * copies of the app's (scripts/sync-hero.mjs, SOURCE.json): never edit them
 * here. The frames are run as the app runs them (body.log src/ui/hero-scene.ts):
 * 30 frames a second, a second played ahead at the start; one still frame
 * three seconds in with the phone's «reduce motion». The scene moves only while
 * it is on screen and the tab is shown. Only this month's scene loads at first;
 * the others when the arrows reach them.
 *
 * Without JavaScript the scene and the switcher stay hidden; the text is all there.
 */

import { play } from './motion';

/** The scene's own fade and settle, kept as they were. */
const SCENE_FADE_MS = 240;
const SCENE_SETTLE_MS = 420;
const SCENE_EASE = 'cubic-bezier(.2,.8,.2,1)';
import type { createEngine as CreateEngine } from './hero/engine.js';

export type Lang = 'uk' | 'en';
/** 1 = January … 12 = December. */
export type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export const MONTH_NAMES: Readonly<Record<Lang, readonly string[]>> = {
  uk: ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'],
  en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
};

/** The month `step` away from `month`, round the year. */
export function monthAfter(month: Month, step: number): Month {
  return ((((month - 1 + step) % 12) + 12) % 12 + 1) as Month;
}

export function monthOf(date: Date): Month {
  return (date.getMonth() + 1) as Month;
}

type Engine = ReturnType<typeof CreateEngine>;
interface SceneModule {
  readonly SEED: number;
  readonly scene: Parameters<typeof CreateEngine>[0]['scene'];
}
/** Makes the engine of `month`'s scene on `canvas`. */
export type MakeEngine = (month: Month, canvas: HTMLCanvasElement) => Promise<Engine>;

/** The scenes by month, each loaded only when it is asked for. */
const SCENE_FILES = import.meta.glob<SceneModule>('./hero/scenes/*.js');
export function sceneLoader(month: Month): () => Promise<SceneModule> {
  const key = Object.keys(SCENE_FILES).find((path) => Number(/\/(\d\d)-/.exec(path)?.[1]) === month);
  if (!key) throw new Error(`no hero scene for month ${month}`);
  return SCENE_FILES[key]!;
}

/** The real scenes: the engine and the month's scene loaded on demand, drawn in `font` on the dark plate. */
export function sceneEngines(font: string, bg: string): MakeEngine {
  return async (month, canvas) => {
    // the glyphs are measured once, so the font must be there first (as the app waits for it)
    const [{ createEngine }, m] = await Promise.all([
      import('./hero/engine.js'),
      sceneLoader(month)(),
      document.fonts?.load(`10px ${font}`).catch(() => undefined),
    ]);
    return createEngine({ canvas, seed: m.SEED, scene: m.scene, font, bg });
  };
}

/** The scene frame is 430 px wide (engine.js FRAME_W). */
/** The desktop layout of landing.css: the scene beside the words. */
const DESKTOP = '(min-width: 1024px)';
const FRAME_W = 430;
/** The app steps when 1/31 s has gathered: 30 frames a second on a 60 Hz screen. */
const FRAME = 1 / 31;
/** The longest step after a stall, s. */
const MAX_DT = 0.1;

export interface SceneEnv {
  readonly reducedMotion: { matches: boolean; addEventListener(type: 'change', listener: () => void): void };
  readonly make: MakeEngine;
}

export interface SceneRun {
  /** Shows `month`'s scene; the month already shown changes nothing. */
  show(month: Month): Promise<void>;
}

/** Runs the scenes on `canvas`, starting with `month`. */
export function runScene(canvas: HTMLCanvasElement, month: Month, { reducedMotion, make }: SceneEnv): SceneRun {
  let engine: Engine | null = null;
  let shown: Month | null = null;
  /** The newest month asked for: a slower load that comes later is dropped. */
  let wanted = month;
  /** scene time, s; 0 = not drawn yet */
  let t = 0;
  let size = { w: 0, h: 0, dpr: 0 };
  let frame = 0;
  let last = 0;
  let gathered = 0;
  let onScreen = true;

  const moves = () => onScreen && !reducedMotion.matches && document.visibilityState !== 'hidden';
  /** The canvas takes the size of its box; a new size clears it, so the frame is drawn again. */
  const fit = (e: Engine) => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (size.w !== width || size.h !== height || size.dpr !== dpr) {
      size = { w: width, h: height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      e.setScale((dpr * width) / FRAME_W);
      if (t) e.step(t, 0);
    }
    return true;
  };
  const tick = (now: number) => {
    gathered += Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    if (gathered >= FRAME && engine) {
      t += gathered;
      engine.step(t, gathered);
      gathered = 0;
    }
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!engine || !fit(engine)) return;
    const moving = moves();
    if (!t) {
      // as the app: a second played ahead, or the still frame three seconds in
      t = moving ? 1 : 3;
      engine.sim(0, t);
    }
    if (moving) {
      frame = requestAnimationFrame((now) => {
        last = now;
        gathered = 0;
        frame = requestAnimationFrame(tick);
      });
    }
  };

  reducedMotion.addEventListener('change', run);
  document.addEventListener('visibilitychange', run);
  addEventListener('resize', run);
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      run();
    }).observe(canvas);
  }

  const show = async (next: Month) => {
    wanted = next;
    if (next === shown) return;
    const made = await make(next, canvas);
    if (wanted !== next) return;
    engine = made;
    shown = next;
    t = 0;
    size = { w: 0, h: 0, dpr: 0 };
    run();
  };
  void show(month);
  return { show };
}

/** The switcher `< листопад >`: the arrows turn the months round; the name says which. */
export function wireMonthNav(nav: HTMLElement, lang: Lang, start: Month, onChange: (month: Month) => void): void {
  const name = nav.querySelector<HTMLElement>('[data-month-name]');
  if (!name) throw new Error('the month switcher is missing [data-month-name]');
  let month = start;
  name.textContent = MONTH_NAMES[lang][month - 1]!;
  nav.querySelectorAll<HTMLButtonElement>('[data-month-step]').forEach((button) => {
    button.addEventListener('click', () => {
      month = monthAfter(month, Number(button.dataset.monthStep));
      name.textContent = MONTH_NAMES[lang][month - 1]!;
      onChange(month);
    });
  });
}

export interface HeroEnv {
  readonly lang: Lang;
  readonly now: Date;
  readonly reducedMotion: SceneEnv['reducedMotion'];
  /** The scenes; tests pass fakes. Default: the real ones, in the page's font on the dark plate. */
  readonly make?: MakeEngine;
}

/** Shows the scene and the switcher (hidden in the markup for a page without JavaScript) and runs them. */
export function mountHero(doc: Document, { lang, now, reducedMotion, make }: HeroEnv): void {
  const box = doc.querySelector<HTMLElement>('[data-hero-scene]');
  const canvas = box?.querySelector('canvas');
  const months = doc.querySelector<HTMLElement>('[data-hero-months]');
  if (!box || !canvas || !months || !canvas.getContext?.('2d')) return;
  const style = getComputedStyle(doc.documentElement);
  const engines = make ?? sceneEngines(
    style.getPropertyValue('--font').trim() || 'monospace',
    // the dark theme's page colour, in both themes, as in the app
    style.getPropertyValue('--scene-bg').trim() || '#161616',
  );
  box.hidden = false;
  months.hidden = false;
  const start = monthOf(now);
  const scene = runScene(canvas, start, { reducedMotion, make: engines });
  const nav = months.querySelector<HTMLElement>('[data-month-nav]');
  if (!nav) throw new Error('the hero is missing [data-month-nav]');
  const moveUp = navToTitle(doc, nav);
  wireMonthNav(nav, lang, start, (month) => {
    moveUp();
    void scene.show(month).then(() => play(canvas, [{ opacity: 0.2 }, { opacity: 1 }], { duration: SCENE_FADE_MS }));
  });
}

/**
 * Olesia, 2026-11-30: once someone turns the months, the switcher flies up to
 * the title's place; the title goes (kept for screen readers and search), the
 * «твої, твої, твої» line stays under the switcher. The move plays as a FLIP
 * (from where it was to where it lands, 420 ms); with «reduce motion» it is
 * instant. Only the first turn moves it. The focus stays on the arrow pressed.
 * On a computer the scene stands beside the title, so nothing moves there:
 * the layout stays as it is while the months turn.
 */
function navToTitle(doc: Document, nav: HTMLElement): () => void {
  let moved = false;
  return () => {
    if (moved || doc.defaultView?.matchMedia?.(DESKTOP).matches) return;
    const hero = nav.closest<HTMLElement>('.section--hero');
    const sub = hero?.querySelector<HTMLElement>('.hero__sub');
    if (!hero || !sub) return;
    moved = true;
    const focused = doc.activeElement;
    const flying = [nav, sub].map((el) => ({ el, from: el.getBoundingClientRect() }));
    hero.setAttribute('data-browsing', '');
    sub.before(nav);
    if (focused instanceof HTMLElement && nav.contains(focused)) focused.focus({ preventScroll: true });
    for (const { el, from } of flying) {
      const to = el.getBoundingClientRect();
      if (!to.width) continue;
      play(el, [
        { transformOrigin: 'top left', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
        { transformOrigin: 'top left', transform: 'none' },
      ], { duration: SCENE_SETTLE_MS, easing: SCENE_EASE });
    }
  };
}
