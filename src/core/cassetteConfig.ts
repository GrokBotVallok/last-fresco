/**
 * Cassette playback and stationary recorder contract (docs/FULL-DESIGN.md §3.3, §5.5, §7.2).
 * F2 decides that a cassette enters `notesFound` on first listen, not on pickup.
 */

/** Truth cassette from the Z4 studio shelf (docs/FULL-DESIGN.md §3.1). */
export const CASSETTE_01_ID = 'cassette_01';

/** Cellar-code cassette from the Z6 workshop shelf (docs/FULL-DESIGN.md §3.1). */
export const CASSETTE_02_ID = 'cassette_02';

/** Canonical cassette ids; sources give no third cassette. */
export const CASSETTE_IDS = [CASSETTE_01_ID, CASSETTE_02_ID] as const;

/** Mark's unique recorder (docs/FULL-DESIGN.md §7.1). */
export const DICTAPHONE_ITEM_ID = 'dictaphone';

/** Stationary reel-to-reel in `z4_studio`, always available (docs/FULL-DESIGN.md §5.5, §7.2). */
export const DICTAPHONE_SPARE_ITEM_ID = 'dictaphone_spare';

/** Room that hosts the stationary recorder (docs/FULL-DESIGN.md §2.2, §5.5). */
export const STUDIO_ROOM_ID = 'z4_studio';

/** Mark's hero id; his dictaphone is the portable playback device while he lives. */
export const MARK_HERO_ID = 'mark';

/** Group prayer bonus of Mark's dictaphone (docs/FULL-DESIGN.md §7.1). */
export const DICTAPHONE_PRAYER_BONUS = 2;

/** Group prayer bonus of `dictaphone_spare` (docs/FULL-DESIGN.md §7.2). */
export const DICTAPHONE_SPARE_PRAYER_BONUS = 1;

/** Prefix of the one-shot truth flag `record_<id>` (01 §0; docs/FULL-DESIGN.md §3.2). */
export const RECORD_FLAG_PREFIX = 'record_';

export function recordFlag(documentId: string): string {
  return `${RECORD_FLAG_PREFIX}${documentId}`;
}
