import { describe, expect, it } from 'vitest';
import { t } from '../../src/core/i18n';
import type { I18nTree } from '../../src/core/schemas';

const tree: I18nTree = {
  game: { title: 'Последняя фреска' },
  item: { picked: 'Подобрано: {name}', count: 'Осталось {n}' },
  flat: 'Простой текст',
  nested: { deep: { value: 'Глубоко' } },
};

describe('i18n', () => {
  it('resolves nested keys and flat keys', () => {
    expect(t(tree, 'game.title')).toBe('Последняя фреска');
    expect(t(tree, 'nested.deep.value')).toBe('Глубоко');
    expect(t(tree, 'flat')).toBe('Простой текст');
  });

  it('substitutes variables including zero and ignores missing ones', () => {
    expect(t(tree, 'item.picked', { name: 'Аптечка' })).toBe('Подобрано: Аптечка');
    expect(t(tree, 'item.count', { n: 0 })).toBe('Осталось 0');
    expect(t(tree, 'item.count', {})).toBe('Осталось {n}');
    expect(t(tree, 'item.count')).toBe('Осталось {n}');
  });

  it('returns the key for missing or non-string values', () => {
    expect(t(tree, 'missing.key')).toBe('missing.key');
    expect(t(tree, 'game')).toBe('game');
    expect(t(tree, 'flat.too.deep')).toBe('flat.too.deep');
    expect(t({}, 'anything')).toBe('anything');
  });
});
