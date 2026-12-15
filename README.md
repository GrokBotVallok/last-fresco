# Последняя фреска

Top-down survival-horror RPG in the browser. A five-person film crew is locked in the abandoned mansion «Янтарная», autumn 1991. The painter Вера Солнцева left frescoes; the house answers when someone reads them aloud.

Original story, names, maps, text, music and pixel art. All in-game text is Russian.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173/. The dev server listens on `0.0.0.0:5173`.

```bash
npm test
npm run lint
npm run validate-content
npm run build
npm run preview
```

`npm run build` typechecks and writes `dist/`. Vite's base path is `./` unless `VITE_BASE` is set. `.github/workflows/pages.yml` is the GitHub Pages definition (it sets `VITE_BASE` to the repository name). This repository does not publish that site.

A fixed seed is `?seed=11`. Without it, a new game draws a seed from the clock. `?touch=1` forces the on-screen pad. `?debug=1` opens a debug toggle (god mode, no random encounters, warp, test endings).

## Controls

| Key | Action |
| --- | --- |
| Arrows or WASD | Walk. Hold the key. |
| E, Enter, Space | Look at what you face, advance text, confirm |
| I | Inventory: use, drop, give |
| Q or Tab | Switch to the other group |
| P | Split or merge the party (at most 3 in a group) |
| N | Notes |
| Esc | Menu: save, load, sound, touch, title |

On a phone, or with `?touch=1`, a d-pad and the same actions sit under the picture. Dead heroes stay dead. Their items fall on the floor of that room and anyone can pick them up.

Saves: three manual slots plus a separate autosave. The autosave writes at save statues and immediately after a death, and it does not overwrite a manual slot. The store keeps `schemaVersion` and migrates older blobs.

## Short walkthrough

The crew starts in the hall as two groups. Отряд 1 is Лев Сорин (lighter), Ася Кольт (vacuum «Сушь») and Нина Вереск (medkit). Отряд 2 is Глеб Ремезов (camera) and Мира Лель (lockpick).

1. Face the broken glass and look. Ася's vacuum clears it and leaves a note and a bandage.
2. Face the scorched north door and look. Лев's lighter takes the paint; press Space before the beam falls.
3. Press Q, take Отряд 2 through that door into the gallery. Read the fresco with the camera. Press Up when the chandelier drops.
4. Leave south, then take the east door into the corridor. A soot-stain ambush starts. Attack, items, prayer or flee.
5. Face the north door. Мира's lockpick opens the study.
6. Press Q back to Отряд 1 (they carry the medkit). Walk corridor, study, then the east door of the study. It opens only after the gallery fresco has been read.
7. In the atelier, speak to the figure in the middle. The walled ghost cannot be fled from. Prayer and the medkit keep the group up. After the fight, the stairs at the back end the game.

## Puzzles

- **Glass.** Vacuum clears the shards in the hall. Optional for the ending; it gives a note and a bandage.
- **Scorched door.** Lighter, then a Space QTE (a miss still opens the door and hurts someone).
- **Chandelier.** Up-arrow QTE on the gallery step.
- **Gallery fresco.** The camera reveals the name the house was painted to hide. That flag is what lets you reach the atelier and what makes the ghost take damage.
- **Study door.** Lockpick.
- **Boss.** «Замурованный» in the atelier. Without the fresco, the fight breaks off. Flee does not work.

## Endings

Counted from whoever is still alive when the stairs are taken, or when no group is left.

| Survivors | Title |
| --- | --- |
| 5 | Последний слой |
| 2–4 | Имена на плёнке |
| 1 | Одинокий выход |
| 0 | Никого |

`?debug=1` can show each of these from the test saves in `public/content/test-saves.json`.

## Battle

Attack, Item, Pray, Flee. The whole living party acts, then the monsters. Encounters wait for a minimum number of steps, then roll. Seeds replay: the same seed and the same commands produce the same log.
