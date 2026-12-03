import { beforeEach, describe, expect, it, vi } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';
import source from './hero/SOURCE.json';
import { createEngine } from './hero/engine.js';
import { type MakeEngine, type Month, monthAfter, mountHero, runScene, sceneLoader, wireMonthNav } from './hero-scene';

const files = import.meta.glob<string>(['./hero/engine.js', './hero/scenes/*.js'], { query: '?raw', import: 'default', eager: true });
const MONTHS = Array.from({ length: 12 }, (_, i) => (i + 1) as Month);

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A canvas that only records what is drawn (as the app's hero-scene test). */
function fakeCanvas() {
  const drawn: { text: string; x: number; y: number }[] = [];
  const base: Record<string, unknown> = {
    fillStyle: '', font: '',
    measureText: () => ({ width: 6 }),
    fillRect: () => {},
    fillText: (text: string, x: number, y: number) => drawn.push({ text, x, y }),
  };
  const ctx = new Proxy(base, { get: (target, key: string) => (key in target ? target[key] : () => ({ addColorStop: () => {} })) });
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return { canvas, drawn };
}

/** An engine that only says what it was asked to do. */
function fakeEngines() {
  const made: { month: Month; calls: string[] }[] = [];
  const make: MakeEngine = (month) => {
    const calls: string[] = [];
    made.push({ month, calls });
    return Promise.resolve({
      setScale: (s: number) => calls.push(`scale ${s}`),
      sim: (from: number, to: number) => calls.push(`sim ${from}→${to}`),
      step: (at: number) => calls.push(`step ${at}`),
    } as unknown as Awaited<ReturnType<MakeEngine>>);
  };
  return { made, make };
}

const still = { matches: true, addEventListener: () => {} };
const settle = () => new Promise((done) => setTimeout(done, 0));

function load(html: string) {
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as HTMLCanvasElement['getContext'];
  HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ width: 430, height: 460 }) as DOMRect;
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
});

describe('the scenes are the app\'s, byte for byte', () => {
  it('every file matches SOURCE.json (change scenes in the app, then node scripts/sync-hero.mjs)', async () => {
    const here = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([path, text]) => [path.slice('./hero/'.length), await sha256(text)])));
    expect(here).toEqual(source.sha256);
  });

  it.each(MONTHS)('month %i draws its scene inside the 430 × 460 frame', async (month) => {
    const m = await sceneLoader(month)();
    const { canvas, drawn } = fakeCanvas();
    const engine = createEngine({ canvas, seed: m.SEED, scene: m.scene, font: 'monospace', bg: '#161616', makeCanvas: () => fakeCanvas().canvas });
    engine.setScale(2);
    engine.sim(0, 1);
    drawn.length = 0;
    engine.step(1 + 1 / 30, 1 / 30);
    expect(drawn.length).toBeGreaterThan(300);
    const inside = drawn.filter((d) => d.x > -20 && d.x < 450 && d.y > -20 && d.y < 460);
    expect(inside.length / drawn.length).toBeGreaterThan(0.9);
  });
});

describe('months go round', () => {
  it.each([[11, 1, 12], [12, 1, 1], [1, -1, 12], [6, -1, 5]] as const)('%i %+i → %i', (from, step, to) => {
    expect(monthAfter(from, step)).toBe(to);
  });
});

describe('the switcher < month >', () => {
  const nav = () => {
    document.body.innerHTML = '<div><button data-month-step="-1"></button><p data-month-name></p><button data-month-step="1"></button></div>';
    return document.body.firstElementChild as HTMLElement;
  };
  const name = () => document.querySelector('[data-month-name]')!.textContent;
  const click = (step: string) => document.querySelector<HTMLButtonElement>(`[data-month-step="${step}"]`)!.click();

  it('names the start month in the page language and turns both ways round the year', () => {
    const seen: Month[] = [];
    wireMonthNav(nav(), 'uk', 12, (m) => seen.push(m));
    expect(name()).toBe('грудень');
    click('1');
    expect(name()).toBe('січень');
    click('-1');
    click('-1');
    expect(name()).toBe('листопад');
    expect(seen).toEqual([1, 12, 11]);
  });

  it('speaks English on the English page', () => {
    wireMonthNav(nav(), 'en', 3, () => {});
    expect(name()).toBe('march');
  });
});

describe('the hero on the page', () => {
  it.each([['uk', ukHtml, 'листопад', 'грудень'], ['en', enHtml, 'november', 'december']] as const)('%s: scene and switcher hidden without JS, shown with this month', async (lang, html, now, next) => {
    load(html);
    const box = document.querySelector<HTMLElement>('[data-hero-scene]')!;
    const months = document.querySelector<HTMLElement>('[data-hero-months]')!;
    expect(box.hidden).toBe(true);
    expect(months.hidden).toBe(true);
    const { made, make } = fakeEngines();
    mountHero(document, { lang, now: new Date(2026, 10, 29), reducedMotion: still, make });
    await settle();
    expect(box.hidden).toBe(false);
    expect(months.hidden).toBe(false);
    expect(document.querySelector('[data-month-name]')!.textContent).toBe(now);
    expect(made.map((m) => m.month)).toEqual([11]);
    document.querySelector<HTMLButtonElement>('[data-month-step="1"]')!.click();
    await settle();
    expect(document.querySelector('[data-month-name]')!.textContent).toBe(next);
    expect(made.map((m) => m.month)).toEqual([11, 12]);
  });

  it('the first turn moves the switcher up to the title\'s place; the title stays for screen readers only', async () => {
    load(ukHtml);
    mountHero(document, { lang: 'uk', now: new Date(2026, 10, 29), reducedMotion: still, make: fakeEngines().make });
    await settle();
    const hero = document.querySelector<HTMLElement>('.section--hero')!;
    const nav = document.querySelector<HTMLElement>('[data-month-nav]')!;
    const words = document.querySelector<HTMLElement>('.hero__words')!;
    expect(hero.hasAttribute('data-browsing')).toBe(false);
    expect(words.contains(nav)).toBe(false);
    const next = document.querySelector<HTMLButtonElement>('[data-month-step="1"]')!;
    next.focus();
    next.click();
    expect(hero.hasAttribute('data-browsing')).toBe(true);
    expect(nav.nextElementSibling).toBe(document.querySelector('.hero__sub'));
    expect(words.contains(nav)).toBe(true);
    expect(document.querySelector('h1')!.textContent).toContain('щоденник руху');
    expect(document.activeElement).toBe(next);
    // once is enough: the next turns only change the month
    next.click();
    expect(nav.nextElementSibling).toBe(document.querySelector('.hero__sub'));
    expect(document.querySelector('[data-month-name]')!.textContent).toBe('січень');
  });

  it('on a computer turning the months leaves the layout as it is: the title stays, the switcher stays under the scene', async () => {
    const before = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === '(min-width: 1024px)' })) as unknown as typeof window.matchMedia;
    try {
      load(ukHtml);
      mountHero(document, { lang: 'uk', now: new Date(2026, 10, 29), reducedMotion: still, make: fakeEngines().make });
      await settle();
      const nav = document.querySelector<HTMLElement>('[data-month-nav]')!;
      document.querySelector<HTMLButtonElement>('[data-month-step="1"]')!.click();
      expect(document.querySelector('.section--hero')!.hasAttribute('data-browsing')).toBe(false);
      expect(document.querySelector('.hero__words')!.contains(nav)).toBe(false);
      expect(document.querySelector('[data-month-name]')!.textContent).toBe('грудень');
    } finally {
      window.matchMedia = before;
    }
  });

  it('the arrows have names for a screen reader, the month name is announced', () => {
    load(ukHtml);
    const labels = [...document.querySelectorAll('[data-month-step]')].map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['попередній місяць', 'наступний місяць']);
    expect(document.querySelector('[data-month-name]')!.getAttribute('aria-live')).toBe('polite');
  });
});

describe('the scene runs as in the app', () => {
  const canvas = () => {
    const el = document.createElement('canvas');
    el.getBoundingClientRect = () => ({ width: 215, height: 230 }) as DOMRect;
    return el;
  };

  it('with «reduce motion»: one still frame three seconds in, and no frames after', async () => {
    const { made, make } = fakeEngines();
    runScene(canvas(), 11, { reducedMotion: still, make });
    await settle();
    expect(made[0]!.calls).toEqual(['scale 0.5', 'sim 0→3']);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it('moving: a second played ahead, then frames', async () => {
    const { made, make } = fakeEngines();
    runScene(canvas(), 11, { reducedMotion: { matches: false, addEventListener: () => {} }, make });
    await settle();
    expect(made[0]!.calls).toEqual(['scale 0.5', 'sim 0→1']);
    expect(requestAnimationFrame).toHaveBeenCalled();
  });

  it('a month asked for later wins over a slower one asked before', async () => {
    const { made, make } = fakeEngines();
    let release = () => {};
    const slow: MakeEngine = (month, c) => (month === 2 ? new Promise((done) => { release = () => void make(month, c).then(done); }) : make(month, c));
    const run = runScene(canvas(), 1, { reducedMotion: still, make: slow });
    await settle();
    const two = run.show(2);
    await run.show(3);
    release();
    await two;
    const three = made.find((m) => m.month === 3)!;
    const late = made.find((m) => m.month === 2)!;
    expect(three.calls).toContain('sim 0→3');
    expect(late.calls).toEqual([]);
  });
});
