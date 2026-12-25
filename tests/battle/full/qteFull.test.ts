import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { signatureOf } from '../../../src/core/ContentLoader';
import {
  FULL_QTE_EXPECTED,
  QTE_BEAM_FAIL_DAMAGE,
  QTE_BEAM_ID,
  QTE_BEAM_WINDOW_MS,
  QTE_FAIL_TARGET_LEADER,
  QTE_GLASS_FAIL_DAMAGE,
  QTE_GLASS_ID,
  QTE_GLASS_WINDOW_MS,
} from '../../../src/core/qteConfig';
import { Rng } from '../../../src/core/Rng';
import { EventSchema, type I18nTree } from '../../../src/core/schemas';
import { activeGroup, heroById } from '../../../src/core/state';
import { t } from '../../../src/core/i18n';
import { qteWindowMs } from '../../../src/ui/settings';
import { runEvent, type EventIO } from '../../../src/systems/EventRunner';
import { createNewGame } from '../../../src/systems/GameFactory';
import { QTE_EXPECTED } from '../../../src/systems/PrototypeSpec';
import { content } from '../../helpers';

const i18n = JSON.parse(readFileSync(path.resolve('public/i18n/ru.json'), 'utf8')) as I18nTree;

function io(qteOk: boolean): EventIO {
  return {
    say: async () => undefined,
    qte: async () => qteOk,
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (state) => ({ outcome: 'victory', state }),
    autosave: async () => undefined,
    ending: async () => undefined,
    sync: () => undefined,
  };
}

describe('full-version QTE qte_glass and qte_beam (#101)', () => {
  it('keeps prototype QTE windows and adds 1500/12 and 1200/14 without changing PrototypeSpec', () => {
    expect(QTE_EXPECTED.qte_plaster.windowMs).toBe(1500);
    expect(QTE_EXPECTED.qte_chandelier.windowMs).toBe(1200);
    expect(FULL_QTE_EXPECTED[QTE_GLASS_ID]).toMatchObject({
      windowMs: QTE_GLASS_WINDOW_MS,
      failDamage: QTE_GLASS_FAIL_DAMAGE,
      failTarget: QTE_FAIL_TARGET_LEADER,
    });
    expect(FULL_QTE_EXPECTED[QTE_BEAM_ID]).toMatchObject({
      windowMs: QTE_BEAM_WINDOW_MS,
      failDamage: QTE_BEAM_FAIL_DAMAGE,
    });
    expect(qteWindowMs(QTE_GLASS_WINDOW_MS, { qteWindowPlus: true })).toBe(2250);
    expect(qteWindowMs(QTE_BEAM_WINDOW_MS, { qteWindowPlus: true })).toBe(1800);
  });

  it('exposes Russian titles for the new QTE ids', () => {
    expect(t(i18n, `qte.${QTE_GLASS_ID}`)).not.toBe(`qte.${QTE_GLASS_ID}`);
    expect(t(i18n, `qte.${QTE_BEAM_ID}`)).not.toBe(`qte.${QTE_BEAM_ID}`);
    expect(t(i18n, 'battle.layers')).toBe('Слои не поддаются.');
  });

  it('EventRunner applies fail damage 12/14 to the leader and leaves HP on success', async () => {
    const db = await content();
    for (const [id, windowMs, failDamage] of [
      [QTE_GLASS_ID, QTE_GLASS_WINDOW_MS, QTE_GLASS_FAIL_DAMAGE],
      [QTE_BEAM_ID, QTE_BEAM_WINDOW_MS, QTE_BEAM_FAIL_DAMAGE],
    ] as const) {
      const event = EventSchema.parse({
        id: `ev_${id}`,
        trigger: 'interact',
        then: [
          {
            qte: {
              id,
              keys: ['Space', 'Enter'],
              windowMs,
              onFail: [{ damage: { target: 'leader', amount: failDamage } }],
            },
          },
        ],
      });
      const start = createNewGame(db, 4);
      const group = activeGroup(start);
      if (!group) throw new Error('group');
      const leaderId = group.members[0];
      if (!leaderId) throw new Error('leader');
      const leaderHp = heroById(start, leaderId).hp;
      const ctx = {
        groupId: group.id,
        content: db,
        rng: Rng.fromState(start.rngState),
        god: false,
        signatureOf: (heroId: string) => signatureOf(db, heroId),
      };
      const passed = await runEvent(start, event, ctx, io(true));
      expect(heroById(passed, leaderId).hp).toBe(leaderHp);
      const failed = await runEvent(start, event, { ...ctx, rng: Rng.fromState(start.rngState) }, io(false));
      expect(heroById(failed, leaderId).hp).toBe(leaderHp - failDamage);
    }
  });
});
