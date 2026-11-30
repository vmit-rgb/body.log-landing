import { beforeEach, describe, expect, it, vi } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';
import { ACCENTS, KEYS, safeStore, startLook, type Store, THEME_SCRIPT } from './look';

function load(html: string) {
  document.documentElement.innerHTML = html.replace(/<script type="module"[\s\S]*?<\/script>/g, '').replace(/<script>[\s\S]*?<\/script>/g, '');
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-accent');
}
function memory(start: Record<string, string> = {}): Store & { data: Record<string, string> } {
  const data = { ...start };
  return { data, get: (k) => data[k] ?? null, set: (k, v) => { data[k] = v; } };
}
const system = (light: boolean) => ({ matches: light, addEventListener: vi.fn() });
const root = () => document.documentElement;
const swatch = (name: string) => document.querySelector<HTMLButtonElement>(`[data-accent-pick="${name}"]`)!;
const toggle = () => document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!;

beforeEach(() => {
  // «reduce motion»: the flicker puts the change on at once
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener: () => {} }));
});

describe('the script in <head>', () => {
  it.each([['uk', ukHtml], ['en', enHtml]] as const)('%s: has exactly THEME_SCRIPT, before the stylesheets and the page script', (_lang, html) => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline).toEqual([THEME_SCRIPT]);
    expect(html.indexOf(THEME_SCRIPT)).toBeLessThan(html.indexOf('<script type="module"'));
    expect(html.indexOf(THEME_SCRIPT)).toBeLessThan(html.indexOf('</head>'));
  });

  it('agrees with the module: the same keys and the same 11 accents', () => {
    expect(THEME_SCRIPT).toContain(KEYS.theme);
    expect(THEME_SCRIPT).toContain(KEYS.accent);
    expect(THEME_SCRIPT).toContain(`^(${ACCENTS.join('|')})$`);
    expect(ACCENTS).toHaveLength(11);
  });

  it('puts the kept look on, and falls back to the phone\'s theme and pink when the storage throws or holds junk', () => {
    const run = (storage: Partial<Storage> | null, light: boolean) => {
      root().removeAttribute('data-theme');
      root().removeAttribute('data-accent');
      vi.stubGlobal('localStorage', storage ?? { getItem: () => { throw new Error('blocked'); } });
      vi.stubGlobal('matchMedia', () => ({ matches: light }));
      new Function(THEME_SCRIPT)();
      return [root().dataset.theme, root().dataset.accent];
    };
    expect(run({ getItem: (k: string) => (k === KEYS.theme ? 'light' : 'mint') }, false)).toEqual(['light', 'mint']);
    expect(run(null, true)).toEqual(['light', 'pink']);
    expect(run({ getItem: () => 'nonsense' }, false)).toEqual(['dark', 'pink']);
  });
});

describe('the colour and ☼/☾ row', () => {
  it.each([['uk', ukHtml, 'сірий', 'зелений'], ['en', enHtml, 'grey', 'green']] as const)('%s: hidden without JS; 11 named swatches in the app\'s order', (_lang, html, first, last) => {
    load(html);
    const row = document.querySelector<HTMLElement>('[data-look]')!;
    expect(row.hidden).toBe(true);
    const all = [...document.querySelectorAll<HTMLButtonElement>('[data-accent-pick]')];
    expect(all.map((b) => b.dataset.accentPick)).toEqual([...ACCENTS]);
    expect(all[0]!.getAttribute('aria-label')).toBe(first);
    expect(all[10]!.getAttribute('aria-label')).toBe(last);
  });

  it('shows the row with pink pressed and ☼ «світла тема» on a dark phone', () => {
    load(ukHtml);
    startLook(document, { lang: 'uk', store: memory(), systemLight: system(false) });
    expect(document.querySelector<HTMLElement>('[data-look]')!.hidden).toBe(false);
    expect(root().dataset.theme).toBe('dark');
    expect(swatch('pink').getAttribute('aria-pressed')).toBe('true');
    expect(swatch('mint').getAttribute('aria-pressed')).toBe('false');
    expect(toggle().getAttribute('aria-label')).toBe('світла тема');
    expect(toggle().querySelector('svg')).not.toBeNull();
  });

  it('a swatch recolours the page and is kept; ☼ turns the theme, kept too, and offers ☾ back', () => {
    load(ukHtml);
    const store = memory();
    startLook(document, { lang: 'uk', store, systemLight: system(false) });
    swatch('cyan').click();
    expect(root().dataset.accent).toBe('cyan');
    expect(store.data[KEYS.accent]).toBe('cyan');
    expect(swatch('cyan').getAttribute('aria-pressed')).toBe('true');
    expect(swatch('pink').getAttribute('aria-pressed')).toBe('false');
    toggle().click();
    expect(root().dataset.theme).toBe('light');
    expect(store.data[KEYS.theme]).toBe('light');
    expect(toggle().getAttribute('aria-label')).toBe('темна тема');
    expect([...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content)).toEqual(['#f6f5f7', '#f6f5f7']);
  });

  it('a kept choice wins over the phone; junk in the storage is ignored', () => {
    load(enHtml);
    startLook(document, { lang: 'en', store: memory({ [KEYS.theme]: 'light', [KEYS.accent]: 'nope' }), systemLight: system(false) });
    expect(root().dataset.theme).toBe('light');
    expect(root().dataset.accent).toBe('pink');
    expect(toggle().getAttribute('aria-label')).toBe('dark theme');
  });

  it('follows the phone\'s theme while nothing is chosen, not after a choice', () => {
    load(ukHtml);
    const phone = system(false);
    const store = memory();
    startLook(document, { lang: 'uk', store, systemLight: phone });
    const changed = phone.addEventListener.mock.calls[0]![1] as () => void;
    phone.matches = true;
    changed();
    expect(root().dataset.theme).toBe('light');
    store.data[KEYS.theme] = 'dark';
    phone.matches = false;
    changed();
    expect(root().dataset.theme).toBe('light');
  });

  it('a storage that throws never breaks the page', () => {
    const broken = safeStore(() => { throw new Error('blocked'); });
    expect(broken.get(KEYS.theme)).toBeNull();
    expect(() => broken.set(KEYS.theme, 'dark')).not.toThrow();
  });
});
