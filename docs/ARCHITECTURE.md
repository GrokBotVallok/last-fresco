# Architecture

Game rules live in TypeScript modules that do not import Phaser. Scenes draw state and forward keys. `Session` is the only object that both owns a `GameState` and starts scenes.

Randomness is a mulberry32 generator (`src/core/Rng.ts`). The stored `rngState` is a uint32. Battle turn order pre-rolls tie-breaks before sorting, so a sort comparator never draws a number.

## Layout

- `src/core` — state, schemas, content loader, RNG, event bus, `Session`
- `src/systems` — party, inventory, flags, events, encounters, movement, endings, saves
- `src/battle` — `BattleEngine` and the damage formulas
- `src/scenes` — Boot, Title, Explore, UI, Battle, QTE, Document, Ending
- `src/ui` — input, touch pad, audio, debug panel
- `public/content` — JSON checked with Zod
- `public/i18n/ru.json` — every string the player reads
- `public/maps` — Tiled JSON
- `tests` — systems, battle, and a scripted walk to the five-survivor ending
- `tools/validate-content.ts` — dangling ids, and that each puzzle still has a path if any one critical item is removed

Battle flow: Init, then each living hero chooses, the party resolves in speed order, each action plays out, the outcome is checked, then the enemies act, then the outcome is checked again. A wiped group yields to the next living group. No living group ends the game.

## Where this build differs from the sketch

- **Autosave is a fourth blob.** The store is `{ slots: [3], autosave }`. A death writes the autosave and leaves the three manual slots alone.
- **Extra state fields.** `floorItems`, `stepsSinceEncounter`, and `charges` (the medkit's remaining uses, keyed by item id). Heroes also store `spd` and `maxPrayer`. `uniqueItem` becomes `null` when that item is dropped; the hero definition still names their signature item, and picking it up prefers the unique slot.
- **`rooms.onEnter`.** The intro and the corridor ambush are enter events, guarded by flags, so loading a save does not repeat them.
- **`elseIf` on events.** A door can say three different things: locked, just opened, already open.
- **Two groups at the start.** A group holds at most three people, and there are five. Q and Tab cycle groups. P opens the split and merge screen.
- **Same-room floor loot counts.** `groupHasItem` is true for an item someone is holding or for an item lying in the room the group is standing in. A dropped lighter still burns the hall door. Carrying is still required to take a tool into another room.
- **The ghost leaves if the fresco has not been read.** Starting that fight without `fresco_truth_seen` ends it as a retreat, which is not the Flee command. The atelier door checks the same flag, so the unwinnable fight is not the only way forward. Flee against the ghost always fails.
- **Enemies act after the whole party**, not interleaved by speed. Speed still orders the heroes among themselves and the monsters among themselves.
- **Movement, endings, and the session are their own modules.** Tile walks, exits and "look" live in `MovementSystem`. Which ending you get lives in `EndingSystem`. Scenes never apply those rules themselves.
- **Vite base is `./`** unless `VITE_BASE` is set. The Pages workflow sets the repository-name base. It is not run from this project.
- **Query hooks.** `?seed=`, `?touch=1`, `?debug=1` with `god=1` or `noenc=1`, and `?shot=explore|battle|fresco` (consumed once, so a later new game is a normal game).

Doors and puzzles are flags. Content files do not name Capcom titles, characters or places; the validator rejects those words.
