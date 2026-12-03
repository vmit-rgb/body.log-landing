import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';
import { mountChat, TYPING_MS } from './ai-chat';

/** Lets the test say when the chat comes on screen. */
let onScreen: (visible: boolean) => void = () => {};
class FakeObserver {
  constructor(private readonly cb: IntersectionObserverCallback) {
    onScreen = (visible) => this.cb([{ isIntersecting: visible, intersectionRatio: visible ? 1 : 0 } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  observe() {}
  disconnect() {}
}

function load(html: string) {
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const log = document.querySelector<HTMLElement>('[data-chat-log]')!;
  Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 1000 });
  return log;
}
const messages = () => [...document.querySelectorAll<HTMLElement>('[data-ai-chat] .msg')];
const visible = () => messages().filter((m) => !m.classList.contains('msg--waiting')).length;
const text = (m: HTMLElement) => m.textContent!.replace(/\s+/g, ' ').trim();

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the chat with AI (block 3)', () => {
  it.each([['uk', ukHtml, 'ти:', 'ШІ:'], ['en', enHtml, 'you:', 'AI:']] as const)('%s: the whole chat is in the page, each line says who speaks, no AI service named', (_lang, html, me, ai) => {
    load(html);
    expect(messages()).toHaveLength(12);
    expect(text(messages()[0]!)).toMatch(new RegExp(`^${me} `));
    expect(text(messages()[1]!)).toMatch(new RegExp(`^${ai} `));
    const chat = document.querySelector('[data-ai-chat]')!.textContent!;
    expect(chat).not.toMatch(/chatgpt|claude|gemini|deepseek|kimi|openai|anthropic/i);
  });

  it('the lines are the structure\'s: the list of nine, case 1\'s four exercises, the code block last', () => {
    load(ukHtml);
    const all = messages().map(text);
    expect(all[3]).toContain('9. колір');
    expect(all[8]).toContain('підйоми на носки 3×15');
    expect(all[9]).toContain('4 вправи від фізіотерапевта');
    expect(all[11]).toContain('"format": "phys-activity-profile"');
  });

  it('the screen scrolls by keyboard and has a name', () => {
    const log = load(ukHtml);
    expect(log.getAttribute('tabindex')).toBe('0');
    expect(log.getAttribute('role')).toBe('region');
    // its own name; the caption about scrolling stays under it, read once
    expect(log.getAttribute('aria-label')).toBe('приклад розмови з ШІ');
    expect(log.hasAttribute('aria-labelledby')).toBe(false);
    expect(document.getElementById('chat-caption')!.textContent).toContain('погортай угору');
  });

  it('with «reduce motion»: the whole chat at once, scrolled to the bottom', () => {
    const log = load(ukHtml);
    mountChat(document, { reducedMotion: true });
    expect(visible()).toBe(12);
    expect(log.scrollTop).toBe(1000);
  });

  it('plays once it is on screen: AI lines after the typing dots, one by one, and stays at the bottom', () => {
    vi.useFakeTimers();
    const log = load(ukHtml);
    mountChat(document, { reducedMotion: false });
    expect(visible()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(visible()).toBe(0);
    onScreen(true);
    vi.advanceTimersByTime(800);
    expect(visible()).toBe(1);
    expect(document.querySelector('.ai-chat__typing')).toBeNull();
    vi.advanceTimersByTime(900);
    expect(document.querySelector('.ai-chat__typing')).not.toBeNull();
    expect(visible()).toBe(1);
    vi.advanceTimersByTime(TYPING_MS);
    expect(visible()).toBe(2);
    vi.advanceTimersByTime(60_000);
    expect(visible()).toBe(12);
    expect(document.querySelector('.ai-chat__typing')).toBeNull();
    expect(log.scrollTop).toBe(1000);
    // once is enough: coming on screen again doesn't start it over
    onScreen(false);
    onScreen(true);
    vi.advanceTimersByTime(800);
    expect(visible()).toBe(12);
  });

  it('a tap doesn\'t end it: the chat goes on, and a finger that scrolled up keeps its place until the bottom', () => {
    vi.useFakeTimers();
    const log = load(ukHtml);
    mountChat(document, { reducedMotion: false });
    onScreen(true);
    vi.advanceTimersByTime(2500);
    const before = visible();
    log.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    log.dispatchEvent(new Event('touchstart', { bubbles: true }));
    log.scrollTop = 200;
    vi.advanceTimersByTime(5000);
    expect(visible()).toBeGreaterThan(before);
    expect(visible()).toBeLessThan(12);
    expect(log.scrollTop).toBe(200);
    log.scrollTop = 1000;
    log.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(60_000);
    expect(visible()).toBe(12);
    expect(log.scrollTop).toBe(1000);
  });

  it('a wheel or a key on the chat stops the motion and shows it all (WCAG 2.2.2)', () => {
    vi.useFakeTimers();
    const log = load(ukHtml);
    mountChat(document, { reducedMotion: false });
    onScreen(true);
    vi.advanceTimersByTime(2500);
    expect(visible()).toBeLessThan(12);
    log.dispatchEvent(new Event('keydown', { bubbles: true }));
    expect(visible()).toBe(12);
    expect(document.querySelector('.ai-chat__typing')).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(visible()).toBe(12);
  });
});
