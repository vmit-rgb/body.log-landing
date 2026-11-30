/*
 * «а колір теж твій. потицяй:» (LANDING-STRUCTURE.md; Olesia 2026-11-29/30):
 * 11 accents and ☼/☾ under the scrolling settings. A swatch recolours the
 * whole page, only the accent flickering; ☼/☾ turns the theme with the TV
 * noise, as in the app (flicker.ts). The screenshots and the hero scene keep
 * their own dark look.
 *
 * The choice is kept in this browser (localStorage, always in try/catch): a
 * convenience for one person, no data. The small script in each page's
 * <head> (THEME_SCRIPT, checked by look.test.ts) puts it on before the first
 * paint; nothing chosen: the phone's theme, pink. Without JavaScript the row
 * stays hidden: «потицяй» would do nothing.
 */

import { accentFlicker, tvFlicker } from './flicker';
import { MOON, SUN } from './look-icons';

export const ACCENTS = ['gray', 'orange', 'pink', 'magenta', 'purple', 'violet', 'blue', 'sky', 'cyan', 'mint', 'green'] as const;
export type Accent = (typeof ACCENTS)[number];
export type Theme = 'dark' | 'light';
export const KEYS = { theme: 'bodylog-landing-theme', accent: 'bodylog-landing-accent' } as const;
export const DEFAULT_ACCENT: Accent = 'pink';

/** The page colour of each theme, for the browser's bar (meta theme-color). */
const BG: Record<Theme, string> = { dark: '#161616', light: '#f6f5f7' };

const WORDS = {
  uk: { light: 'світла тема', dark: 'темна тема' },
  en: { light: 'light theme', dark: 'dark theme' },
} as const;
export type Lang = keyof typeof WORDS;

export const parseTheme = (value: string | null | undefined): Theme | null => (value === 'dark' || value === 'light' ? value : null);
export const parseAccent = (value: string | null | undefined): Accent | null => (ACCENTS as readonly string[]).includes(value ?? '') ? (value as Accent) : null;

/** The browser's storage, or nothing when it is blocked, full or missing: every call in try/catch. */
export interface Store {
  get(key: string): string | null;
  set(key: string, value: string): void;
}
export function safeStore(storage: () => Storage): Store {
  return {
    get: (key) => { try { return storage().getItem(key); } catch { return null; } },
    set: (key, value) => { try { storage().setItem(key, value); } catch { /* kept for this visit only */ } },
  };
}

export interface LookEnv {
  readonly lang: Lang;
  readonly store: Store;
  /** The phone's light theme, followed while nothing is chosen. */
  readonly systemLight: { matches: boolean; addEventListener(type: 'change', listener: () => void): void };
}

/** Puts the look on the root (the head script did it already in the browser) and wires the row. */
export function startLook(doc: Document, { lang, store, systemLight }: LookEnv): void {
  const root = doc.documentElement;
  const system = (): Theme => (systemLight.matches ? 'light' : 'dark');
  const theme = (): Theme => parseTheme(root.dataset.theme) ?? system();
  const putTheme = (next: Theme) => {
    root.dataset.theme = next;
    doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => { meta.content = BG[next]; });
  };
  putTheme(parseTheme(store.get(KEYS.theme)) ?? theme());
  root.dataset.accent = parseAccent(store.get(KEYS.accent)) ?? parseAccent(root.dataset.accent) ?? DEFAULT_ACCENT;
  systemLight.addEventListener('change', () => {
    if (!parseTheme(store.get(KEYS.theme))) putTheme(system());
  });

  const row = doc.querySelector<HTMLElement>('[data-look]');
  if (!row) return;
  const swatches = [...row.querySelectorAll<HTMLButtonElement>('[data-accent-pick]')];
  const toggle = row.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  const showPicked = () => swatches.forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.accentPick === root.dataset.accent)));
  const showToggle = () => {
    if (!toggle) return;
    // as the app's menu: the dark theme offers ☼, the light one ☾
    const other: Theme = theme() === 'dark' ? 'light' : 'dark';
    toggle.innerHTML = other === 'light' ? SUN : MOON;
    toggle.setAttribute('aria-label', WORDS[lang][other]);
  };

  for (const swatch of swatches) {
    swatch.addEventListener('click', () => {
      const next = parseAccent(swatch.dataset.accentPick);
      if (!next || next === root.dataset.accent) return;
      accentFlicker(root, () => {
        root.dataset.accent = next;
        store.set(KEYS.accent, next);
        showPicked();
      });
    });
  }
  toggle?.addEventListener('click', () => {
    const next: Theme = theme() === 'dark' ? 'light' : 'dark';
    tvFlicker(() => {
      putTheme(next);
      store.set(KEYS.theme, next);
      showToggle();
    });
  });
  showPicked();
  showToggle();
  row.hidden = false;
}

/**
 * The script in each page's <head>, before the stylesheets: the kept theme
 * and accent on the root before the first paint, so nothing blinks pink or in
 * the phone's theme first. Minified by hand; look.test.ts checks the page has
 * exactly this and that it agrees with ACCENTS and KEYS.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,t,a;try{t=localStorage.getItem('${KEYS.theme}');a=localStorage.getItem('${KEYS.accent}')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';if(!/^(${ACCENTS.join('|')})$/.test(a||''))a='${DEFAULT_ACCENT}';d.dataset.theme=t;d.dataset.accent=a})()`;
