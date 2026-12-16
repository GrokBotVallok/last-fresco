import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { I18nTree } from '../../src/core/schemas';
import { TOUCH_ACTIONS, touchLabels } from '../../src/ui/touchControls';

describe('touchControls prototype layout', () => {
  it('maps the new action buttons to the prototype keys', () => {
    expect(TOUCH_ACTIONS.map((action) => [action.label, action.tap])).toEqual([
      ['action', 'Enter'],
      ['party', 'Tab'],
      ['inventory', 'KeyI'],
      ['journal', 'KeyJ'],
      ['map', 'KeyM'],
      ['pause', 'Escape'],
      ['qte', 'TouchConfirm'],
    ]);
  });

  it('resolves the canonical Russian captions from the i18n tree', () => {
    const tree = {
      touch: {
        action: 'Действие',
        party: 'Связка',
        inventory: 'Инвентарь',
        journal: 'Журнал',
        map: 'Карта',
        pause: 'Пауза/Назад',
        qte: 'Нажать!',
      },
    } as I18nTree;
    expect(touchLabels(tree)).toEqual({
      action: 'Действие',
      party: 'Связка',
      inventory: 'Инвентарь',
      journal: 'Журнал',
      map: 'Карта',
      pause: 'Пауза/Назад',
      qte: 'Нажать!',
    });
  });

  it('falls back to legacy touch keys when the new tree is not loaded yet', () => {
    const legacy = {
      touch: { look: 'Осм', items: 'Вещи', party: 'Отряд', menu: 'Меню', qte: 'Жми' },
    } as I18nTree;
    const labels = touchLabels(legacy);
    expect(labels.action).toBe('Осм');
    expect(labels.inventory).toBe('Вещи');
    expect(labels.party).toBe('Отряд');
    expect(labels.pause).toBe('Меню');
    expect(labels.qte).toBe('Жми');
  });

  it('ships the prototype captions in the current ru.json', () => {
    const tree = JSON.parse(readFileSync(path.resolve('public/i18n/ru.json'), 'utf8')) as I18nTree;
    expect(touchLabels(tree)).toEqual({
      action: 'Действие',
      party: 'Связка',
      inventory: 'Инвентарь',
      journal: 'Журнал',
      map: 'Карта',
      pause: 'Пауза/Назад',
      qte: 'Нажать!',
    });
  });
});
