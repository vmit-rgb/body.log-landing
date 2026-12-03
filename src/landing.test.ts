import { beforeEach, describe, expect, it, vi } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';
import sitemap from '../public/sitemap.xml?raw';
import { initLanding, type PromptEnv, TOAST_MS } from './landing';
import { wireToTop } from './totop';

const PAGES = {
  uk: {
    html: ukHtml,
    screens: /^\/screens\/[\w-]+\.webp$/,
    copied: 'промпт 0.1 скопійовано',
    failed: 'не вдалося скопіювати',
    codeLink: 'код на GitHub',
    firstFeature: 'під тебе, а не навпаки',
    howWeWork: 'як ми працюємо',
  },
  en: {
    html: enHtml,
    screens: /^\/screens\/en\/[\w-]+\.webp$/,
    copied: 'prompt 0.1 copied',
    failed: "couldn't copy",
    codeLink: 'code on GitHub',
    firstFeature: 'built around you, not the other way round',
    howWeWork: 'how we work',
  },
} as const;
type Lang = keyof typeof PAGES;

const PROMPT_URL = 'https://vmit-rgb.github.io/body.log/prompt.json';
let writeText = vi.fn((_text: string) => Promise.resolve());
let loadPrompt = vi.fn((_url: string) => Promise.resolve({ version: '0.1', text: 'You are helping…' }));
const env = (): PromptEnv => ({ load: loadPrompt, clipboard: { writeText } });

function load(platform: 'android' | 'iphone' | 'unknown', isWide = false, lang: Lang = 'uk', prompt: PromptEnv = env()) {
  document.documentElement.innerHTML = PAGES[lang].html.replace(/<script[\s\S]*?<\/script>/g, '');
  initLanding(document, platform, isWide, prompt);
}

beforeEach(() => {
  writeText = vi.fn((_text: string) => Promise.resolve());
  loadPrompt = vi.fn((_url: string) => Promise.resolve({ version: '0.1', text: 'You are helping…' }));
});

const tab = (name: string) => document.querySelector<HTMLButtonElement>(`[data-tab="${name}"]`)!;
const panel = (name: string) => document.querySelector<HTMLElement>(`#steps-${name}`)!;
const toast = () => document.querySelector<HTMLElement>('.toast')!;
/** Lets the copy's promises settle without moving the (fake) clock. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('install tabs', () => {
  it('opens the steps for the detected iPhone', () => {
    load('iphone');
    expect(tab('iphone').getAttribute('aria-selected')).toBe('true');
    expect(panel('iphone').hidden).toBe(false);
    expect(panel('android').hidden).toBe(true);
  });

  it('opens the Android steps on a computer', () => {
    load('unknown');
    expect(tab('android').getAttribute('aria-selected')).toBe('true');
    expect(panel('android').hidden).toBe(false);
  });

  it('switches steps when the other tab is tapped', () => {
    load('android');
    tab('iphone').click();
    expect(panel('iphone').hidden).toBe(false);
    expect(panel('android').hidden).toBe(true);
    expect(tab('android').getAttribute('aria-selected')).toBe('false');
    expect(tab('iphone').tabIndex).toBe(0);
    expect(tab('android').tabIndex).toBe(-1);
  });

  it('moves between tabs with the arrow keys', () => {
    load('android');
    tab('android').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(panel('iphone').hidden).toBe(false);
    expect(document.activeElement).toBe(tab('iphone'));
  });

  it('moves back with the left arrow', () => {
    load('iphone');
    tab('iphone').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(panel('android').hidden).toBe(false);
    expect(document.activeElement).toBe(tab('android'));
  });

  it('ignores other keys', () => {
    load('android');
    tab('android').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(panel('android').hidden).toBe(false);
  });

  it('refuses to start on markup without the install tabs', () => {
    document.body.innerHTML = '<main></main>';
    expect(() => initLanding(document, 'android')).toThrow('[data-tab="android"]');
  });
});

describe('copy prompt', () => {
  it.each([
    ['toastCopied', 'data-toast-copied'],
    ['toastFailed', 'data-toast-failed'],
    ['promptSrc', 'data-prompt-src'],
  ])('refuses to start when the button has no %s', (key, attribute) => {
    load('android');
    const button = document.querySelector<HTMLElement>('[data-copy-prompt]')!;
    delete button.dataset[key];
    expect(() => initLanding(document, 'android', false, env())).toThrow(attribute);
  });

  it('fetches the app prompt as the page opens, once', async () => {
    load('android');
    expect(loadPrompt).toHaveBeenCalledWith(PROMPT_URL);
    document.querySelector<HTMLButtonElement>('[data-copy-prompt]')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('You are helping…'));
    expect(loadPrompt).toHaveBeenCalledTimes(1);
  });

  it('says it could not copy when the page has no clipboard', async () => {
    load('android', false, 'uk', { load: loadPrompt, clipboard: undefined });
    document.querySelector<HTMLButtonElement>('[data-copy-prompt]')!.click();
    await vi.waitFor(() => expect(toast().textContent).toContain('не вдалося скопіювати >_<'));
  });
});

describe.each(['uk', 'en'] as const)('%s page', (lang) => {
  const page = PAGES[lang];

  describe('copy prompt', () => {
    beforeEach(() => load('android', false, lang));

    it('copies the prompt and says its version; × closes the toast', async () => {
      document.querySelector<HTMLButtonElement>('[data-copy-prompt]')!.click();
      await vi.waitFor(() => expect(toast().textContent).toContain(`${page.copied} :)`));
      expect(toast().querySelector('.emo')!.getAttribute('aria-hidden')).toBe('true');
      expect(writeText).toHaveBeenCalledWith('You are helping…');
      document.querySelector<HTMLButtonElement>('.toast__close')!.click();
      expect(toast().hidden).toBe(true);
    });

    it('the «copied» toast goes by itself in 4 s, with the melting stripe', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      try {
        document.querySelector<HTMLButtonElement>('[data-copy-prompt]')!.click();
        await settle();
        expect(toast().hidden).toBe(false);
        expect(toast().querySelector<HTMLElement>('.toast__life')!.hidden).toBe(false);
        vi.advanceTimersByTime(TOAST_MS - 1);
        expect(toast().hidden).toBe(false);
        vi.advanceTimersByTime(1);
        expect(toast().hidden).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('the toast waits while the pointer is on it', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      try {
        document.querySelector<HTMLButtonElement>('[data-copy-prompt]')!.click();
        await settle();
        expect(toast().hidden).toBe(false);
        toast().dispatchEvent(new Event('pointerenter'));
        vi.advanceTimersByTime(TOAST_MS * 2);
        expect(toast().hidden).toBe(false);
        toast().dispatchEvent(new Event('pointerleave'));
        vi.advanceTimersByTime(TOAST_MS);
        expect(toast().hidden).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('says it could not copy when the prompt does not come, and that stays until ×', async () => {
      loadPrompt.mockRejectedValue(new Error('offline'));
      load('android', false, lang);
      document.querySelector<HTMLButtonElement>('[data-copy-prompt]')!.click();
      await vi.waitFor(() => expect(toast().textContent).toContain(`${page.failed} >_<`));
      expect(writeText).not.toHaveBeenCalled();
      expect(toast().querySelector<HTMLElement>('.toast__life')!.hidden).toBe(true);
      vi.useFakeTimers();
      try {
        vi.advanceTimersByTime(TOAST_MS * 3);
        expect(toast().hidden).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('back to top', () => {
    beforeEach(() => {
      load('android', false, lang);
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
      wireToTop(document);
    });

    it('shows ↑ once the page is scrolled past 500 px and scrolls back to the top', () => {
      const button = document.querySelector<HTMLButtonElement>('.to-top')!;
      expect(button.getAttribute('aria-label')).toBe(lang === 'uk' ? 'вгору' : 'back to top');
      expect(button.hidden).toBe(true);
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 501 });
      window.dispatchEvent(new Event('scroll'));
      expect(button.hidden).toBe(false);
      const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
      button.click();
      expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
      scrollTo.mockRestore();
    });
  });

  describe('links', () => {
    beforeEach(() => load('android', false, lang));

    it('switches language with plain links and marks the current one', () => {
      const uk = document.querySelector<HTMLAnchorElement>('[data-lang="uk"]')!;
      const en = document.querySelector<HTMLAnchorElement>('[data-lang="en"]')!;
      expect([uk.getAttribute('href'), en.getAttribute('href')]).toEqual(
        lang === 'uk' ? ['./', 'en/'] : ['../', './'],
      );
      expect(document.querySelector('[aria-current="page"]')).toBe(lang === 'uk' ? uk : en);
      expect(page.html).toContain(`<html lang="${lang}">`);
    });

    it('sends every install link to the app, in the page\'s language', () => {
      const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-app-link]')];
      // Each install tab: the link in step 1 and «перейти в застосунок»; the hero button leads to the start block instead.
      expect(links.length).toBe(4);
      const url = lang === 'uk' ? '%VITE_APP_URL%' : '%VITE_APP_URL%?lang=en';
      for (const link of links) expect(link.getAttribute('href')).toBe(url);
    });

    it('opens the author profiles in a new tab without sending the referrer', () => {
      const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-author-link]')];
      expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
        ['LinkedIn', 'https://www.linkedin.com/in/kishtanovao/'],
        ['Behance', 'https://www.behance.net/7c29d01a'],
        [page.codeLink, 'https://github.com/vmit-rgb/body.log'],
      ]);
      for (const link of links) {
        expect(link.target).toBe('_blank');
        expect(link.rel).toBe('noopener noreferrer');
      }
    });

    it('opens every other outside link in a new tab without sending the referrer', () => {
      const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-external]')];
      expect(links.map((a) => a.getAttribute('href'))).toEqual([
        'https://github.com/vmit-rgb/body.log',
        'https://github.com/neethanwu/ascii-art',
        'https://github.com/unclebob/ub-mode',
      ]);
      for (const link of links) {
        expect(link.target).toBe('_blank');
        expect(link.rel).toBe('noopener noreferrer');
      }
    });

    it('leads the hero button to the start block', () => {
      const button = document.querySelector<HTMLAnchorElement>('.section--hero .button-primary')!;
      expect(button.getAttribute('href')).toBe('#start');
      expect(document.getElementById('start')).not.toBeNull();
    });

    it('opens the feedback form in a new tab', () => {
      const link = document.querySelector<HTMLAnchorElement>('[data-feedback-link]')!;
      expect(link.getAttribute('href')).toMatch(/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/);
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    });
  });

  describe('accordions', () => {
    const openTitles = () =>
      [...document.querySelectorAll<HTMLDetailsElement>('[data-accordion]')]
        .filter((d) => d.open)
        .map((d) => d.querySelector('summary')!.textContent!.trim());

    it('on a phone opens only the first feature; every question starts closed', () => {
      load('android', false, lang);
      expect(openTitles()).toEqual([expect.stringContaining(page.firstFeature)]);
    });

    it('on a wide screen opens every feature, and no question', () => {
      load('unknown', true, lang);
      // 5 features and 9 questions (LANDING-CUT.md); «як ми працюємо» is always open, a plain title (Olesia, 2026-12-03)
      expect(document.querySelectorAll('[data-accordion]')).toHaveLength(14);
      expect(document.querySelector('.faq--static h3')!.textContent).toBe(page.howWeWork);
      expect(document.querySelector('.faq--static .icon-pm')).toBeNull();
      expect(openTitles()).toHaveLength(5);
      expect(document.querySelectorAll('details.faq[open]')).toHaveLength(0);
    });
  });

  describe('link preview', () => {
    const meta = (key: string) =>
      document.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute('content');
    const address = (path: string) => `https://vmit-rgb.github.io/body.log-landing/${path}`;

    beforeEach(() => load('unknown', false, lang));

    it('repeats the words of the hero', () => {
      const heading = document.querySelector('.hero__title')!.textContent;
      // the line breaks after the first comma on the page; the preview reads it as a space
      const sub = document.querySelector('.hero__sub')!;
      sub.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
      const line = sub.textContent;
      expect(meta('og:title')).toBe(`body.log — ${heading}`);
      expect(meta('og:description')).toBe(line);
    });

    it('gives the address, language and image of its own page', () => {
      const own = lang === 'uk'
        ? { url: address(''), locale: 'uk_UA', image: address('og.png') }
        : { url: address('en/'), locale: 'en_GB', image: address('og-en.png') };
      expect(meta('og:url')).toBe(own.url);
      expect(meta('og:locale')).toBe(own.locale);
      expect(meta('og:image')).toBe(own.image);
      expect(meta('twitter:card')).toBe('summary_large_image');
    });
  });

  describe('search', () => {
    const address = (path: string) => `https://vmit-rgb.github.io/body.log-landing/${path}`;
    const own = lang === 'uk' ? address('') : address('en/');
    const description = () => document.querySelector('meta[name="description"]')!.getAttribute('content')!;
    const structured = () => {
      const json = page.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '';
      return JSON.parse(json) as Record<string, unknown>;
    };

    beforeEach(() => load('unknown', false, lang));

    // search results cut a description at about 160 characters
    it('describes the page in the words of the heading, short enough to show whole', () => {
      const heading = document.querySelector('.hero__title')!.textContent!;
      expect(description().startsWith(heading)).toBe(true);
      expect(description().length).toBeLessThanOrEqual(160);
    });

    it('names its own address as the one to index and points to both languages', () => {
      expect(document.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe(own);
      const alternates = [...document.querySelectorAll('link[rel="alternate"]')].map((link) => [
        link.getAttribute('hreflang'),
        link.getAttribute('href'),
      ]);
      expect(alternates).toEqual([
        ['uk', address('')],
        ['en', address('en/')],
        ['x-default', address('')],
      ]);
    });

    it('describes the app for search engines in the language of the page', () => {
      const data = structured();
      expect(data['@type']).toBe('WebApplication');
      expect(data.name).toBe('body.log');
      expect(data.inLanguage).toBe(lang);
      expect(data.description).toBe(description());
      const app = 'https://vmit-rgb.github.io/body.log/';
      expect(data.url).toBe(lang === 'uk' ? app : `${app}?lang=en`);
      expect(data.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'UAH' });
    });

    it('is listed in the sitemap with the same language links', () => {
      const xml = new DOMParser().parseFromString(sitemap, 'application/xml');
      const urls = [...xml.getElementsByTagName('url')];
      expect(urls).toHaveLength(2);
      const entry = urls.find((url) => url.getElementsByTagName('loc')[0]?.textContent === own)!;
      const links = [...entry.getElementsByTagName('xhtml:link')].map((link) => [
        link.getAttribute('hreflang'),
        link.getAttribute('href'),
      ]);
      expect(links).toEqual([
        ['uk', address('')],
        ['en', address('en/')],
        ['x-default', address('')],
      ]);
    });
  });

  describe('screenshots', () => {
    beforeEach(() => load('android', false, lang));

    it('describe every screen for screen readers and reserve its size', () => {
      const shots = [...document.querySelectorAll<HTMLImageElement>('img')];
      // the hero's three phones gave way to the ASCII scene, the cases bring 7, the warm-ups left with
      // accordion 3 (LANDING-STRUCTURE.md, blocks 1–3); the workout left with the merged accordion 2 (LANDING-CUT.md)
      expect(shots.length).toBe(11);
      for (const img of shots) {
        expect(img.alt.length).toBeGreaterThan(10);
        expect(img.getAttribute('width')).toMatch(/^\d+$/);
        expect(img.getAttribute('height')).toMatch(/^\d+$/);
        expect(img.getAttribute('src')).toMatch(page.screens);
      }
    });

    it('lets the keyboard reach the screen that scrolls inside the still frame', () => {
      const screen = document.querySelector<HTMLElement>('.settings-scroll__frame > .settings-scroll__screen')!;
      expect(screen.tabIndex).toBe(0);
      // a name of its own, so the caption above is not read twice
      expect(screen.getAttribute('aria-label')).toBeTruthy();
      expect(screen.hasAttribute('aria-labelledby')).toBe(false);
      expect(document.querySelector<HTMLElement>('.settings-scroll__frame')!.hasAttribute('tabindex')).toBe(false);
    });
  });
});

describe('the English page mirrors the Ukrainian one', () => {
  /**
   * Tag names, classes and data attributes in document order: the page without its words.
   * Bold inside a sentence is part of the copy, and the languages order their words
   * differently, so <b> without a class and the highlights (.hl) are left out.
   */
  function skeleton(html: string): string[] {
    document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
    const elements = [...document.body.querySelectorAll('*')].filter((el) => !(el.tagName === 'B' && (!el.className || el.className === 'hl')));
    return elements.map((el) => {
      const data = Object.keys((el as HTMLElement).dataset).sort().join(',');
      return `${el.tagName}.${el.className}[${data}]`;
    });
  }

  it('has the same blocks, controls and screenshots in the same order', () => {
    const uk = skeleton(ukHtml);
    // The English long settings screenshot is taller, so its crop has its own offsets.
    const en = skeleton(enHtml).map((s) => s.replace(' crop--accessibility-en', ''));
    expect(en).toEqual(uk);
  });
});

describe('screen readers hear words, not ASCII signs', () => {
  /** Arrows, emoticons and markers drawn with ASCII: read aloud they are punctuation. */
  const SIGNS = [' -> ', '\\/', '/\\', '<3', ':)', '[!]', '[i]'];

  it.each([['uk', ukHtml], ['en', enHtml]])('%s: every sign in the text is hidden from them', (_lang, html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const heard: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = ` ${node.textContent} `;
      const parent = node.parentElement!;
      if (parent.closest('script, style, pre, [aria-hidden="true"]')) continue;
      if (SIGNS.some((sign) => text.includes(sign))) heard.push(node.textContent!.trim().slice(0, 40));
    }
    expect(heard).toEqual([]);
  });
});
