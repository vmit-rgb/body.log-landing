// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';

/* LANDING-CUT.md, «перевірка перед PR»: the shortened page keeps this shape in both languages. */

function load(html: string): void {
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
}

describe.each([
  ['uk', ukHtml],
  ['en', enHtml],
])('%s page after the cut', (_lang, html) => {
  it('«що варто знати» has exactly 4 lines: three [!] and one [i]', () => {
    load(html);
    const markers = [...document.querySelectorAll('.list--console .marker')].map((m) => m.textContent);
    expect(markers).toEqual(['[!]', '[!]', '[!]', '[i]']);
  });

  it('has 9 questions, the first open', () => {
    load(html);
    const questions = [...document.querySelectorAll<HTMLDetailsElement>('.section--faq details.faq')];
    expect(questions).toHaveLength(9);
    expect(questions.map((q) => q.open)).toEqual([true, false, false, false, false, false, false, false, false]);
  });

  it('«що це й навіщо» goes straight from its title to 5 accordions', () => {
    load(html);
    const about = document.querySelector('[aria-labelledby="about-title"]')!;
    expect([...about.children].map((el) => el.tagName)).toEqual(['H2', 'DIV']);
    expect(about.querySelectorAll('details.feature')).toHaveLength(5);
  });
});
