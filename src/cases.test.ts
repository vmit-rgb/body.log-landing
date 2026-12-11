import { describe, expect, it } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';
import { wireCases } from './cases';

function load(html: string) {
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
}
const cases = () => [...document.querySelectorAll<HTMLElement>('[data-case]')];
const shown = (c: HTMLElement) => [...c.querySelectorAll<HTMLImageElement>('.case__phone img')].filter((img) => !img.hidden).map((img) => img.getAttribute('src'));
const next = (c: HTMLElement) => c.querySelector<HTMLButtonElement>('[data-case-next]')!;

describe('three cases', () => {
  it.each([['uk', ukHtml], ['en', enHtml]] as const)('%s: three cases, each shows its home first; without JS the link is hidden', (_lang, html) => {
    load(html);
    expect(cases()).toHaveLength(3);
    for (const [i, c] of cases().entries()) {
      expect(shown(c)).toEqual([expect.stringMatching(new RegExp(`/p${i + 1}-home\\.webp$`))]);
      expect(next(c).hidden).toBe(true);
    }
  });

  it('every screen is described and keeps its size', () => {
    load(ukHtml);
    for (const img of document.querySelectorAll<HTMLImageElement>('.case__phone img')) {
      expect(img.alt.length).toBeGreaterThan(20);
      expect(img.getAttribute('width')).toBe('480');
      expect(img.getAttribute('height')).toBe('1030');
    }
  });

  it('the link names the next screen and turns the screens round, home again after the last', () => {
    load(ukHtml);
    wireCases(document, 'uk');
    const third = cases()[2]!;
    expect(next(third).hidden).toBe(false);
    expect(next(third).textContent).toBe('показати: самопочуття');
    next(third).click();
    expect(shown(third)).toEqual(['/screens/p3-section.webp']);
    expect(next(third).textContent).toBe('показати: їжу');
    next(third).click();
    expect(shown(third)).toEqual(['/screens/p3-food.webp']);
    expect(next(third).textContent).toBe('показати: головну');
    next(third).click();
    expect(shown(third)).toEqual(['/screens/p3-home.webp']);
  });

  it('a tap on the phone turns its screen as the link does', () => {
    load(ukHtml);
    wireCases(document, 'uk');
    const first = cases()[0]!;
    first.querySelector<HTMLElement>('.case__phone')!.click();
    expect(shown(first)).toEqual(['/screens/p1-section.webp']);
    expect(next(first).textContent).toBe('показати: головну');
  });

  it('loads every screen once the page has loaded, the hidden ones too', () => {
    load(ukHtml);
    wireCases(document, 'uk');
    const lazy = [...document.querySelectorAll('.case__phone img')].filter((img) => img.getAttribute('loading') !== 'eager');
    expect(lazy).toEqual([]);
  });

  it('a case turns on its own; English says «show»', () => {
    load(enHtml);
    wireCases(document, 'en');
    const [first, second] = cases();
    expect(next(first!).textContent).toBe('show: workout');
    next(first!).click();
    expect(shown(first!)).toEqual(['/screens/en/p1-section.webp']);
    expect(shown(second!)).toEqual(['/screens/en/p2-home.webp']);
  });
});
