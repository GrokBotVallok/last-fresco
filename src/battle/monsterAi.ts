import type { Combatant, Command } from './types';

export function chooseEnemyAction(_enemy: Combatant, heroes: Combatant[]): Command {
  const living = heroes.filter((hero) => hero.alive);
  const weakest = [...living].sort((a, b) => a.hp - b.hp || a.spd - b.spd)[0];
  const targetIndex = weakest ? heroes.indexOf(weakest) : 0;
  return { type: 'attack', targetIndex };
}
