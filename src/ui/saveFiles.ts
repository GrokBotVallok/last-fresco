import type { GameState } from '../core/schemas';
import type { SaveBlob, SaveTarget } from '../systems/SaveSystem';
import { formatPlayTime } from './views';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local browser date/time shown on a title-screen slot card (03 §4.1). */
export function formatSavedAt(iso: string, fallback = ''): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback || iso;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Download file name: `lastfresco-save-<slot|auto>-<YYYYMMDD-HHMM>.json`. */
export function saveDownloadName(target: SaveTarget, now = new Date()): string {
  const slot = target === 'auto' ? 'auto' : `slot${target + 1}`;
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `lastfresco-save-${slot}-${stamp}.json`;
}

/** Living member ids of the saved active group (fallback to the first group). */
export function activeLineupIds(state: GameState): string[] {
  const group = state.groups.find((entry) => entry.id === state.activeGroupId) ?? state.groups[0];
  if (!group) return [];
  return group.members.filter((id) => state.heroes.find((hero) => hero.id === id)?.alive !== false);
}

/**
 * Slot card summary per 03 §4.1: local date/time, game time in mm:ss and the
 * active group composition. `heroName` resolves canonical hero names.
 */
export function slotSummary(blob: SaveBlob, heroName: (id: string) => string = (id) => id): string {
  const when = formatSavedAt(blob.savedAt);
  const playTime = formatPlayTime(blob.state.playTimeSec ?? 0);
  const lineup = activeLineupIds(blob.state).map(heroName).filter((name) => name.length > 0);
  return [when, playTime, lineup.join(', ')].filter((part) => part.length > 0).join(' · ');
}

/** Browser-only helper: triggers a JSON file download. */
export function downloadJsonFile(name: string, text: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Browser-only helper: opens a `.json` file picker and resolves its text (or null on cancel). */
export function pickJsonFile(): Promise<string | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    const cleanup = () => input.remove();
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        cleanup();
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        cleanup();
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => {
        cleanup();
        resolve(null);
      };
      reader.readAsText(file);
    });
    input.addEventListener('cancel', () => {
      cleanup();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}
