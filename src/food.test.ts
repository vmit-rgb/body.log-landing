import { describe, expect, it } from 'vitest';
import ukHtml from '../index.html?raw';
import enHtml from '../en/index.html?raw';

/* «їжа» on the landing (Olesia, 2026-11-23): one warning in «що варто знати»; the line in «під тебе» left with its examples (LANDING-CUT.md). */

describe('food on the landing', () => {
  it('is never called «КБЖУ»', () => {
    expect(ukHtml).not.toMatch(/кбжу/i);
  });

  it('has its warning as the third of the three [!] lines', () => {
    for (const [html, line] of [
      [ukHtml, 'рахувати їжу комусь допомагає, а комусь шкодить. тому секція «їжа» вмикається, тільки якщо хочеш, і без норм та оцінок.'],
      [enHtml, "tracking food helps some people and harms others. so the “food” section is on only if you want it. it sets no targets and doesn't judge."],
    ] as const) {
      const warning = /marker--warn[^>]*>\[!\]<\/span><span class="sr-only">[^<]*<\/span><span class="t-body2">([^<]*)/g;
      const warnings = [...html.matchAll(warning)].map((m) => m[1]);
      expect(warnings).toHaveLength(3);
      expect(warnings[2]).toBe(line);
    }
  });
});
