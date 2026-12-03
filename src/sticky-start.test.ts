// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';
import { stickyShown, wireStickyStart } from './sticky-start';

/* LANDING-CUT.md, «липка кнопка»: comes after the hero, goes on «як почати», never on desktop. */

type Seen = (entries: { target: Element; isIntersecting: boolean; boundingClientRect: { top: number } }[]) => void;
let seen: Seen | null = null;
const watched: Element[] = [];

beforeEach(() => {
  seen = null;
  watched.length = 0;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: Seen) {
      seen = callback;
    }
    observe(el: Element) {
      watched.push(el);
    }
    unobserve() {}
    disconnect() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

function load(html: string): void {
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
}

/** A media query for the desktop layout that a test can flip. */
function wideAs(matches: boolean) {
  const listeners: (() => void)[] = [];
  return {
    matches,
    addEventListener: (_type: 'change', listener: () => void) => listeners.push(listener),
    flip(next: boolean) {
      this.matches = next;
      listeners.forEach((listener) => listener());
    },
  };
}

const button = () => document.querySelector<HTMLElement>('[data-sticky-start]')!;
const arrow = () => button().querySelector('[data-arrow]')!.textContent;
const hero = () => document.querySelector('.hero__start .button-primary')!;
const start = () => document.querySelector('#start')!;

describe('the sticky «як почати»', () => {
  it('shows only when the hero button is scrolled away and «як почати» is out of view', () => {
    expect(stickyShown({ heroGone: false, startSeen: false })).toBe(false);
    expect(stickyShown({ heroGone: true, startSeen: false })).toBe(true);
    expect(stickyShown({ heroGone: true, startSeen: true })).toBe(false);
  });

  it.each([
    ['uk', ukHtml, 'як почати \\/'],
    ['en', enHtml, 'get started \\/'],
  ])('%s: the same words and link as the hero button, hidden at first', (_lang, html, text) => {
    load(html);
    expect(button().textContent).toBe(text);
    expect(button().textContent).toBe(hero().textContent);
    expect(button().getAttribute('href')).toBe('#start');
    expect(button().hidden).toBe(true);
  });

  it('comes up after the hero, goes on «як почати», comes back below it; «вгору» makes room meanwhile', () => {
    load(ukHtml);
    wireStickyStart(document, wideAs(false));
    expect(watched).toEqual([hero(), start()]);
    const root = document.documentElement;

    seen!([{ target: hero(), isIntersecting: false, boundingClientRect: { top: -40 } }]);
    expect(button().hidden).toBe(false);
    expect(root.hasAttribute('data-sticky-shown')).toBe(true);

    seen!([{ target: start(), isIntersecting: true, boundingClientRect: { top: 200 } }]);
    expect(button().hidden).toBe(true);
    expect(root.hasAttribute('data-sticky-shown')).toBe(false);

    seen!([{ target: start(), isIntersecting: false, boundingClientRect: { top: -900 } }]);
    expect(button().hidden).toBe(false);
  });

  it('points down to «як почати» while it is below, and up once it is above', () => {
    load(ukHtml);
    wireStickyStart(document, wideAs(false));
    seen!([{ target: hero(), isIntersecting: false, boundingClientRect: { top: -40 } }]);
    expect(arrow()).toBe('\\/');
    seen!([{ target: start(), isIntersecting: false, boundingClientRect: { top: -900 } }]);
    expect(arrow()).toBe('/\\');
    expect(button().getAttribute('href')).toBe('#start');
  });

  it('keeps the arrow out of what a screen reader says', () => {
    load(ukHtml);
    expect(button().querySelector('[data-arrow]')!.getAttribute('aria-hidden')).toBe('true');
    expect(hero().querySelector('[data-arrow]')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('stays hidden while the hero button is below the screen, not scrolled past', () => {
    load(ukHtml);
    wireStickyStart(document, wideAs(false));
    seen!([{ target: hero(), isIntersecting: false, boundingClientRect: { top: 1200 } }]);
    expect(button().hidden).toBe(true);
  });

  it('never shows on desktop, and follows a window resized across the breakpoint', () => {
    load(enHtml);
    const wide = wideAs(true);
    wireStickyStart(document, wide);
    seen!([{ target: hero(), isIntersecting: false, boundingClientRect: { top: -40 } }]);
    expect(button().hidden).toBe(true);
    expect(document.documentElement.hasAttribute('data-sticky-shown')).toBe(false);
    wide.flip(false);
    expect(button().hidden).toBe(false);
    wide.flip(true);
    expect(document.documentElement.hasAttribute('data-sticky-shown')).toBe(false);
  });
});
