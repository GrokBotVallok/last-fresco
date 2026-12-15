import { Rng } from '../core/Rng';
import type { Combatant, Command } from './types';

export function chooseEnemyAction(enemy: Combatant, heroes: Combatant[], rng: Rng): Command {
  const living = heroes.filter((hero) => hero.alive);
  const weakest = [...living].sort((a, b) => a.hp - b.hp || a.spd - b.spd)[0];
  const targetIndex = weakest ? heroes.indexOf(weakest) : 0;
  if (!enemy.boss && enemy.hp * 2 <= enemy.maxHp && rng.chance(0.4)) return { type: 'flee' };
  return { type: 'attack', targetIndex };
}
