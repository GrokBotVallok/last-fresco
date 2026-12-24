# Архитектура

Актуализировано под прототип Z1–Z3 и итог пилота ×16 (влиты #42–#54, #63, #65–#67, #70–#73, #76, #35; #32 — гибель, трупы и декали крови). Архитектурные решения следующего этапа (режим `full`, снимок прототипа, сейвы v3, ленивая загрузка зон) — ADR [`ADR-full-mode.md`](ADR-full-mode.md), см. раздел «ADR: режим `full` и контент-пак». Правила игры живут в TypeScript-модулях `src/core`, `src/systems`, `src/battle`, которые не импортируют Phaser (это проверяет `tests/core/noEngine.test.ts`). Сцены только рисуют состояние и пробрасывают ввод. `Session` — единственный объект, который владеет `GameState` и запускает сцены/режимы.

Случайность — детерминированный mulberry32 (`src/core/Rng.ts`), состояние `rngState` хранится в `GameState` и сохраняется. Порядок обращений к RNG в бою, событиях и встречах фиксирован; `Math.random()` в правилах не используется.

## Экран и мир

| Константа | Значение | Где |
| --- | --- | --- |
| `SCREEN_W × SCREEN_H` | 1920×1080 (база 480×270 × `SCREEN_SCALE = 4`) | `src/core/constants.ts` |
| `WORLD_SCALE`, `SCREEN_SCALE` | 16, 4 | `src/core/constants.ts` |
| `TILE` | 16 (логический тайл координат, карт и сохранений) | `src/core/constants.ts` |
| `WORLD_TILE` | 256 (= `TILE × WORLD_SCALE`, мировой тайл на экране) | `src/core/constants.ts` |
| `MAP_W × MAP_H` | 30×14 логических тайлов = 7680×3584 мировых px | `src/core/constants.ts` |
| `MAP_OX / MAP_OY` | 0 / 0 | `src/core/constants.ts` |
| `TOP_BAR_H` | 120 px (30 × 4) | `src/core/constants.ts` |
| `HUD_H`, `HUD_Y` | 184 px (46 × 4), 896 (полоса 896..1079) | `src/core/constants.ts` |
| `CAMERA_MARGIN_TOP/BOTTOM/SIDE` | 412 / 476 / 832 px | `src/core/constants.ts` |
| `CAMERA_ZOOM_BASE/MAX/STEP/LERP` | 0.6 / 2 / 0.1 / 0.2 (базовый отдалённый зум и зум колесом, #79) | `src/core/constants.ts` |
| `CAMERA_ZOOM_WHEEL_DIRECTION` | −1 (`deltaY < 0` — приближение, `deltaY > 0` — отдаление) | `src/core/constants.ts` |
| `SCHEMA_VERSION` | 2 | `src/core/constants.ts` |

`src/ui/theme.ts` не дублирует геометрию, а реэкспортирует константы из `core/constants.ts`. Phaser создаётся в `src/main.ts` с `width/height = SCREEN_W/SCREEN_H` и настройками из `src/renderConfig.ts`: `pixelArt: false`, `antialias: true`, `roundPixels: true`, `Phaser.Scale.FIT`, `autoCenter: CENTER_BOTH`; текстуры используют линейную фильтрацию `LINEAR` (#46, `BootScene` больше не ставит `NEAREST`). `ExploreScene` рисует карту тайлами `WORLD_TILE = 256` без `setScale(16)` (#43); камера скроллится за точкой активной группы с плавностью 0.15 и мёртвой зоной 64 px, границы комнаты расширены запасом 412/476/832 (#45), при смене комнаты камера сразу встаёт на точку входа с текущим зумом (`centerOn`) и пересчётом границ/смещения. Базовый зум — `CAMERA_ZOOM_BASE = 0.6` (#79, [`PLAN-NEXT.md`](PLAN-NEXT.md) §3.5): между полосами видно ~12.5 × 5.05 мировых тайла (`cameraVisibleWorld(0.6)` = 3200 × 1293.3 мир. px) вместо ~7.5 × 3; колесо мыши в режиме `explore` меняет зум шагом `CAMERA_ZOOM_STEP = 0.1` в `[0.6, 2]` с clamp, сглаживанием `CAMERA_ZOOM_LERP = 0.2` (при `reduceAnimations` — сразу) и `preventDefault`; в диалоге/бою/документах/модалках зум не меняется. На `zoom > ~1.09` вертикальный followOffset `cameraVerticalOffset(zoom, HERO_FRAME_H)` держит ноги на `max(540, 120 + 384 × zoom)` экранных px (при 2: ноги 888, голова 120 — герой в просвете 120..896). Чистые функции зума — `clampCameraZoom`/`nextCameraZoom`/`cameraVerticalOffset`/`cameraVisibleWorld` в `src/exploreLayout.ts`; зум — презентация сцены, в `GameState` не пишется. `UIScene` лежит поверх окна с неподвижной камерой: верхняя полоса 120 px, нижняя HUD/диалоговая полоса 184 px (`HUD_Y = 896`), между ними 776 экранных px.

## Константы и конфигурация

**Обязательное требование:** не допускайте магических литералов в коде. Все размеры, координаты, отступы, тайминги, скорости, шансы, цвета, идентификаторы, ключи, строковые литералы-метки и аналогичные значения храните как именованные константы или в конфигурационных модулях/файлах:

| Что | Где хранить |
| --- | --- |
| Геометрия экрана/мира, тайлы, масштабы, тайминги и пороги правил | `src/core/constants.ts`, профильные `*Config`-модули в `src/core`, `src/systems`, `src/battle` |
| Палитра, шрифты, размеры/отступы UI, цвета состояний | `src/ui/theme.ts`, layout-модули (`src/ui/titleLayout.ts`, профильные `*Layout`/`*Config` для сцен) |
| Идентификаторы, ключи, флаги, координаты и тексты контента | `public/content/*.json`, `public/i18n/ru.json` |
| Символы карт, размеры ассетов и параметры генераторов | `content-src/map-legend.md`, `tools/lib/*.mjs`, `src/systems/PrototypeSpec.ts` |

- **Имена и происхождение:** имя константы — осмысленное (`HUD_Y`, `MAP_W`, `SCREEN_W`); рядом комментарий, откуда взято значение (документ/раздел, задача, дизайн-решение). Не дублируйте значения — импортируйте существующую константу.
- **Запрет:** в сценах, системах, бою, UI и утилитах не должно быть россыпей магических чисел и строк; строковые метки — только через константы/конфиг, контент или i18n. Единственное допустимое место для литерала — объявление именованной константы/конфига или контентный JSON/i18n.
- **План ×16 (пилот завершён: #42–#54, #63, #65–#67, #70–#73):** `WORLD_SCALE = 16` и `SCREEN_SCALE = 4`, масштабирование сцены, перенос координат, размеров, отступов, шрифтов и таймингов выполняйте через константы/конфиги и производные (`base × scale`), а не через новые литералы; вынесенные значения сопровождайте комментарием о происхождении. Профильные модули: `src/bootConfig.ts`, `src/renderConfig.ts`, `src/documentConfig.ts`, `src/exploreLayout.ts`, `src/core/tilemapConfig.ts`, `src/ui/*Layout/config.ts`. См. `PLAN.md` §1.1 п. 8, §1.3 и `план-х16.md`.

## ADR: режим `full` и контент-пак (принято 20.12.2026; документ — [`ADR-full-mode.md`](ADR-full-mode.md))

Архитектурные решения следующего этапа зафиксированы в [`ADR-full-mode.md`](ADR-full-mode.md) (источники: [`PLAN-NEXT.md`](PLAN-NEXT.md) §2.2, §3.1, §9.1 п. 3–4). Ниже — сводка; разделы ниже по документу описывают **фактическое состояние на `main` @ `3a069aa`** (прототип Z1–Z3) и не переписываются.

| # | Решение | Суть | Где меняется (волна F1, `PLAN-NEXT.md` §7 п. 9–12) |
|---|---|---|---|
| 1 | `public/content/` = полная версия | Один активный контент-пак — надмножество прототипа: `manifest.mode = "full"`, `manifest.schemaVersion = 2` (схема уже допускает `'full'` — `src/core/schemas.ts:547`); id Z1–Z3 сохраняются (`01` §0); прототипного контента в `public/` не остаётся. Конец прототипа решает контент: в снимке `z4_corridor` — stub с `ev_proto_end`, в полном контенте — реальная Z4; проверок `manifest.mode` в `EventRunner`/`Session` нет | F4–F6 (#86, #89 — контракты и снимок) |
| 2 | Снимок прототипа Z1–Z3 | `content-src/prototype/content/*.json`, `content-src/prototype/maps/*.tmj`, `content-src/prototype/i18n/ru.json`, `manifest.json` (`schemaVersion: 2`, `mode: "prototype"`). Регрессия: `validate-content --mode prototype --root content-src/prototype` (`tools/validate-content.ts`) + `PrototypeSpec`/`PrototypeValidator` без изменений. Снимок не ломается бампом состояния: версии отвязаны, в снимке нет `GameState`-сейвов (`test-saves.json` — только `id/endingId/alive/flags`), контентные схемы расширяются только необязательными полями | F1 (#89) |
| 3 | Сохранения `schemaVersion: 3` | `SCHEMA_VERSION = 3` для `GameState`/сейвов (`src/core/constants.ts`, `GameFactory` пишет 3); `MIGRATIONS[2→3]` в существующий цикл `migrate` (`SaveSystem.ts:346-362`, `MIGRATIONS` — `SaveSystem.ts:217-219`): цепочка v0/v1 → v2 → v3, дефолты `finalChoice: null`, `repaint: {}`, `timers: []` без потери данных, типизация по §3.1; **`ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2`** (не бампается, снимок валиден без изменений); ключи `game.save.v2.slot1..3`/`game.save.v2.auto` по умолчанию не переименовываются (версия — в `state.schemaVersion`; опция F1 — `game.save.v3.*` с одноразовым чтением v2-ключей); сейв прототипа v2 читается, мигрирует 2→3 и загружается (тест F1/F10); даунгрейд v3 → v2 не поддерживается и отклоняется существующим `SaveError` | F1 (#86, #88) |
| 4 | Ленивая загрузка зон | При росте с 10 до 22 карт и арта видеопамять и время старта растут: загрузка ассетов по зонам (конфиг `zoneAssets`/`*Assets` по образцу `BOOT_SPRITESHEETS`/`BOOT_IMAGES`, `src/bootConfig.ts:43,62`), прогресс-бар и метрика старта < 5 с сохраняются; **включается/уточняется по замерам** #64 — при запасе допустима полная предзагрузка | F1 (контракт), F7 |

- Последствия для F1: `GameState` v3 (#86), `MonsterDef`/`ItemDef.battleEffect` (#87), `MIGRATIONS[2→3]` и тест-фикстура сейва прототипа v2 → v3 (#88), снимок `content-src/prototype/` и CLI `--root` (#89); карты/ассеты общие (`content-src/maps/*.json` → `public/maps/*.tmj`, тайлсет `margin`/`spacing` 2 px, `WORLD_TILE = 256`). Детали, альтернативы и риски — [`ADR-full-mode.md`](ADR-full-mode.md); канон id/текстов — `docs/FULL-DESIGN.md` (F0, после его создания), в ADR не выдумывается.
- Строка `SCHEMA_VERSION | 2` в таблице §Экран и мир — исторический факт на `main` @ `3a069aa`; по ADR станет `SCHEMA_VERSION = 3` и отдельная `CONTENT_SCHEMA_VERSION = 2` для манифеста.

## Состояние (`GameState` v2)

> Историческое описание v2 на `main` @ `3a069aa`. По ADR ([`ADR-full-mode.md`](ADR-full-mode.md)) в F1 состояние станет **v3**: `schemaVersion: 3` (`SCHEMA_VERSION = 3`), `finalChoice: string | null`, типизированные `repaint`/`timers`; `ManifestSchema.schemaVersion` останется `2` (`CONTENT_SCHEMA_VERSION = 2`).

Схемы — Zod в `src/core/schemas.ts`.

```ts
interface GameState {
  schemaVersion: 2;
  seed: number;
  rngState: number;
  playTimeSec: number;
  activeGroupId: string;                 // канонически group_a | group_b
  heroes: HeroState[];                   // id, hp, maxHp, prayer, maxPrayer, atk, def, spd, alive, groupId, uniqueItem, slots[2]
  groups: GroupState[];                  // 1–2 группы: { id, members[1..3], roomId, x, y, dir }
  storyBag: string[];                    // общий мешок без лимита; повторов нет; при гибели не теряется
  floorItems: Record<string, FloorItem[]>; // v2: предметы по комнатам, FloorItem = { itemId, x, y }
  deaths: DeathRecord[];                 // #32: { heroId, roomId, x, y, dir, decal 0..2 }; по умолчанию []
  flags: Record<string, boolean>;
  counters: Record<string, number>;      // truth_count, encounter_cooldown; старт { truth_count: 0, encounter_cooldown: 0 }
  notesFound: string[];
  roomsVisited: string[];
  timers: unknown[];                     // []
  repaint: Record<string, unknown>;      // {} — перекраска относится к полной версии
  finalChoice: null;                     // null
}
```

- `counters.truth_count` — число открытых записей правды (в прототипе максимум 3: `fresco_01`, `note_02`, `fresco_02`); `counters.encounter_cooldown` — оставшиеся шаги без случайных встреч.
- `floorItems` v2 сгруппирован по `roomId`; элемент — `{ itemId, x, y }`. Плоский формат v1 и строковые элементы преобразуются миграцией.
- `HeroState` больше не хранит заряды предметов. `uniqueItem` становится `null`, если уникальный предмет выброшен/потерян; при подборе уникальный предмет возвращается в слот `uniqueItem`, если он свободен.
- Инварианты (нормализуются/проверяются `PartySystem` и `SaveSystem`): 1–2 живые группы по 1–3 живых героя, каждый живой герой ровно в одной группе, `hero.groupId` совпадает с группой, мёртвые не в `members`, `activeGroupId` указывает на живую группу, `storyBag` независим от слотов.
- `src/core/state.ts` — хелперы состояния (`activeGroup`, `heroById`, `survivors`, `mapHero` и др.); `src/core/roomRuntime.ts` — коллизии, слои `walls`/`objects`, `untilFlag`, спавны.

## Системы (`src/systems`)

### `GameFactory.ts`

`GROUP_IDS = ['group_a', 'group_b']`, `START_COUNTERS = { truth_count: 0, encounter_cooldown: 0 }`. `createNewGame(content, seed)` строит стартовое состояние из `manifest`: группы манифеста по порядку получают канонические id `group_a`/`group_b` (более двух групп — ошибка), герои стартуют с полными HP/молитвой, уникальным предметом и `startSlots` в двух слотах, пустыми `storyBag`/`floorItems`, `notesFound`, `roomsVisited: [startRoom]`, `finalChoice: null`. Старт прототипа: `group_a = [gleb, lera, sonya]`, `group_b = [timur, mark]`, комната `z1_porch`, спавны `party_a`/`party_b`; у `gleb` стартовый слот `medkit`. `Session.groupLabel(id)` переводит `group_a`/`group_b` → `A`/`B`, legacy `g<N>` → `N`, прочее — как есть; эта же логика продублирована в `ui/views.ts` (`groupLetter`).

### `PartySystem.ts`

- `switchGroup` — только при `flags.intro_vestibule_seen === true` и двух живых группах; иначе отказ `party.no_second`.
- `transferHero` — обе группы живы и в одной комнате, в источнике >1 живого, в цели <3; герой добавляется в конец `members`, `hero.groupId` обновляется, позиции и `activeGroupId` не меняются.
- `splitGroup` — только при одной живой группе и ≥2 живых в ней; новая группа получает свободный id `group_a`/`group_b`, встаёт на тот же тайл/направление, неактивна.
- `mergeGroups` — обе группы в одной комнате, суммарно ≤3; выживает активная группа (её id/позиция/порядок), вторая удаляется; запрещено до `intro_vestibule_seen`.
- Операции групп запрещены вне режимов `explore`/`groups`.
- `killHero` выставляет `flags.hero_<id>_dead`, `alive=false`, `hp=0`, убирает героя из группы, роняет `uniqueItem` и непустые слоты в `floorItems[roomId]` на тайл группы (кроме `*_spare`; `storyBag` не трогается), записывает труп и детерминированную декаль в `state.deaths` на тайле гибели (с учётом `roomId` из боя/QTE/события, #32), удаляет опустевшую группу, переключает активную группу и вызывает хуки `onBecomeActive`/`onGroupWipe`; при потере группы ставит `counters.encounter_cooldown = 20`.
- `onBecomeActive` реализован повторным запуском `onEnter`-события текущей комнаты (события защищены флагами); `regroupAt` используется тест-сейвами.

### `DeathSystem.ts` и `core/deathConfig.ts` (#32)

- `DeathRecord` (`{ heroId, roomId, x, y, dir, decal }`) хранится в `state.deaths`; `decal` — вариант 0..2 (`blood_decal_01..03`), `spawnDeath` пишет запись один раз на героя.
- `pickBloodDecal(state, heroId, point)` детерминированно выбирает декаль через отдельный `Rng(seed ^ hash(подпись))`; `state.rngState` не меняется, порядок боевых/событийных бросков сохранён. `deathKey`, `deathsInRoom`, `deathSlotIndex` — стабильный ключ, фильтр по комнате и слот трупа при нескольких смертях на одном тайле.
- `deathAnimationFrames(heroId, spriteFrame)` — 6 кадров по `DEATH_ANIMATION.frameMs = 90` мс: пять кадров наклона/угасания листа `heroes` и последний кадр `hero_<id>_corpse`; `corpseTextureKey`/`corpseAssetUrl`/`bloodDecalTextureKey`/`bloodDecalAssetUrl` — контракт ключей и путей `art/world/*`.

### `InventorySystem.ts`

- `storyBag`: `bagHasItem`, `bagAdd` (идемпотентно), `bagRemove`.
- `hasItem(state, itemId, scope, groupId)`:
  - `bag` — только `storyBag`;
  - `group` — `storyBag` или `uniqueItem`/`slots` живых героев указанной (по умолчанию активной) группы; **пол комнаты не учитывается**;
  - `any` — `storyBag` или предметы любого живого героя партии.
- `groupHasFreeSlot` — есть ли у живого героя группы свободный слот.
- Подбор с пола (`pickupFloor`/`pickupFloorAction`) выполняется взаимодействием: `unique`/`spare`/`story` → `storyBag`, `normal` → первый живой герой активной группы со свободным слотом; без слота предмет остаётся на полу.
- Вне боя `useFieldItem`: `medkit` лечит +15 HP живому герою активной группы (не выше `maxHp`) и расходуется; при полном HP — отказ.
- `dropItem`, `transferItem`, `deathDropItems` (уникальный + слоты, без `*_spare`), `carriedItems`, `grantItem`.

### `Conditions.ts`

Общий вычислитель условий `conditionOk(state, condition, ctx)` / `conditionsOk(state, conditions, ctx)` с контекстом `{ groupId }` (по умолчанию `state.activeGroupId`). Его используют `EventRunner` и `EncounterSystem` (условия комнаты `when`). Поддерживаются `flag`, `flagNot`, `hasItem` (scope `bag|group|any`), `heroAlive`, `heroDead`, `groupHasFreeSlot`, `anyOf`, `allOf`, `not`. Legacy-условие с именем группового предмета трактуется как алиас `hasItem` со scope `group` (пол комнаты и герои неактивной группы не учитываются).

### `EventRunner.ts`

События — data-driven (`public/content/events.json`) с триггерами `interact | step | enter`, ветвлением `if`/`elseIf`/`else`, `autoMs`/`skippable` для сцены. Действия: `say`, `qte`, `longAction`, вложенный `if`, `runEvent`, `setFlag`/`clearFlag`, `incCounter` (с `onceFlag`), `damage`, `heal`, `giveItem` (`slot|bag|floor`), `removeItem` (`bag|group|floor`), `pickupFloor`, `addNote`/`openNote`/`openFresco`, `teleport` (`active|all`), `startBattle { encounter }`, `autosave`, `ending`, `prototypeEnd`, `openMap`, `openSave`, `fx` (`flash|fade`).

`longAction` возвращает `done | interrupted | cancelled`; при неуспехе оставшиеся действия ветки не выполняются. `fastIfSecondGroupInRoom` выбирает `fastDurationMs`, если в комнате активной группы есть вторая живая группа. `pickupFloor` без результата останавливает ветку. Реплики мёртвых героев пропускаются. Если `damage`/`qte.onFail`/`startBattle` приводят к потере активной группы (`GroupWipe`), событие прекращается; критичные флаги (например, `z2_plaster_trap_done`, `z3_chandelier_down`) ставятся в событии до опасного действия. `teleport` запускает `onEnter` целевой комнаты после завершения события.

### `EncounterSystem.ts`

- `ENCOUNTER_COOLDOWN = 20`, `VIRTUAL_STEP_MS = 800`.
- `rollEncounter(state, encounter, encounters, rng, roomId)`:
  1. если `counters.encounter_cooldown > 0` — уменьшает его на 1 и не тратит RNG;
  2. если `chancePercent <= 0` или `when` комнаты ложно (через `conditionsOk`) — RNG не тратится;
  3. бросок `rng.chance(chancePercent / 100)`; при успехе `pickWeighted` выбирает случайную встречу из пула `kind:'random'` с этой комнатой (вес `weight ?? 1`, порядок пула — порядок `encounters.json`) и ставит `encounter_cooldown = 20`.
- `virtualSteps(..., elapsedMs, accumulatorMs)` копит реальное время для `longAction` с `interruptOnEncounter`: каждые 800 мс выполняется тот же алгоритм; при срабатывании аккумулятор сбрасывается, `longAction` отменяется с `interrupted` и начинается бой.
- `randomEncounterPool`, `expandEncounter`, `encounterCooldown`, `resetEncounterCooldown` (20 после любого боя).
- Поле комнаты `RoomEncounterDef`: `chancePercent`, `when?`, `minSteps?`. `minSteps` — legacy: схема его принимает, логика не читает (счётчика шагов нет).

### `MovementSystem.ts`

- Шаг — только успешный переход на новый проходимый тайл; поворот шагом не считается. Шаг в `Session.holdMove` ограничен интервалом 170 мс (клавиши удерживаются). Автоподбора на шаге и авто-выхода с тайла нет: `planMove` лишь двигает группу, бросает встречу (если включены встречи) и возвращает `stepEvent` для объекта с `trigger: 'step'`.
- Двери, окна, лестницы — только взаимодействием (`E/Enter/Z`) с объектом на текущем тайле или тайле перед героем. Приоритет `findInteract`: (1) лежащие предметы на текущем тайле группы; (2) первый не-`step` объект/дверь/предмет на тайле перед героем; (3) не-`step` объекты на текущем тайле. Для объекта-выхода: при выполненном `requires.flag` (или без него) выполняется переход, иначе ищется interact-событие на том же объекте, иначе `locked`.
- Дверные клетки (`D`) и скрытые проходы (`?`) статично непроходимы; переход выполняется с соседней клетки-подхода.
- `transitionTo`, `teleportGroup`, `teleportGroups` (в т.ч. `groups:'all'` с поиском ближайшего свободного тайла) обновляют `roomsVisited`; переход комнаты не считается шагом и не меняет `encounter_cooldown`.

### `SaveSystem.ts`

> *Планируемое по ADR ([`ADR-full-mode.md`](ADR-full-mode.md)):* в F1 (`#88`) в цикл `migrate` добавляется `MIGRATIONS[2→3]` (цепочка v0/v1 → v2 → v3), `GameFactory` пишет `schemaVersion: 3`; ключи `game.save.v2.*` по умолчанию сохраняются, даунгрейд v3 → v2 не поддерживается. Описание ниже — фактическое состояние на `main` @ `3a069aa`.

- Ключи: `SAVE_SLOT_KEYS = ['game.save.v2.slot1', 'game.save.v2.slot2', 'game.save.v2.slot3']`, `SAVE_AUTO_KEY = 'game.save.v2.auto'`; blob — `{ savedAt, label, state }`. `SAVE_KEY` из `core/constants.ts` — legacy-ключ `poslednyaya-freska:v1`, реэкспортируется как `LEGACY_SAVE_KEY`.
- `readStore(storage, context)` возвращает `SaveStore { slots: [3], autosave, errors }`: ошибки чтения/миграции собираются отдельно в `errors`, валидные слоты при этом возвращаются.
- `migrateLegacyIfNeeded`: одноразовый перенос legacy-контейнера в v2-ключи. Существующие v2-ключи приоритетнее; несовместимый/повреждённый legacy не блокирует чтение/запись v2 и остаётся в `localStorage` резервом (удаляется только после успешной миграции всех записей); нечитаемый v2-ключ также сохраняет legacy-резерв. При ошибке записи (например, `QuotaExceededError`) частично записанные в этом проходе ключи откатываются.
- `migrate(input, context)`: версии 0/1 → 2. Добавляет `storyBag`, `counters` с дефолтами `truth_count`/`encounter_cooldown`, `timers`, `repaint`, `finalChoice`, `deaths` (по умолчанию `[]`, #32), нормализует `notesFound`/`roomsVisited`/`flags`; конвертирует `floorItems` (плоский массив `{ itemId, roomId, x, y }` или строковые элементы) в `Record<roomId, FloorItem[]>` (строки кладутся на тайл входа комнаты из `saveContextFor`); удаляет устаревшие поля v1 (заряды предметов и счётчик шагов до встречи); приводит группы к каноническим `group_a`/`group_b` для мигрированных сохранений.
- `normalizeState`: проверяет инварианты партии, отклоняет сохранения с неизвестными текущему контенту id героев (`SaveError`, `SAVE_REJECTED_MESSAGE = 'Сохранение повреждено или создано другой версией'`), поднимает/исправляет группы и `activeGroupId`.
- `saveContextFor(content)` строит `knownHeroIds` и `roomEntry`; `saveErrorMessage(error)` отдаёт текст для UI. Экспорт/импорт/удаление: `exportSaveText(storage, target)` возвращает JSON слота/автосейва как есть; `importSaveText(text, slot, storage, context)` принимает blob `{savedAt,label,state}` или сырой `GameState` v1/v2, валидирует `schemaVersion`, мигрирует v1→v2, пишет только в ручной слот 1–3 (автосейв не затрагивается) и бросает `SaveError` с кодами `save.import.format/version/write`; `deleteSaveSlot(storage, slot)` удаляет ручной слот; `saveKeyFor(target)` возвращает ключ слота/автосейва. API: `saveToSlot`/`loadSlot`, `autosave`/`loadAutosave`, `exportSaveText`, `importSaveText`, `deleteSaveSlot`, `saveKeyFor`, `readStore`, `emptyStore`, `migrate`, `SaveError`.

### `EndingSystem.ts`

`resolveEnding` возвращает `ending_0` при `aliveCount === 0` (до матрицы концовок, `truth_count`/`finalChoice` не влияют); иначе ищет точное `survivors`, затем диапазон `min..max`, затем fallback `ending_0`/первую не-legacy концовку/встроенный контракт `ending_0`. Старые id концовок (`ending_five`, `ending_some`, `ending_one`, `ending_none`) отфильтрованы. `PrototypeEndScene` — не концовка и `EndingResolver` его не выбирает. `materializeTestSave` собирает состояние из `test-saves.json`.

## Бой (`src/battle`)

- `types.ts`: `BattleOutcome = 'victory' | 'fled' | 'groupWipe'`, `ItemSource = 'unique' | 'slot' | 'bag'`, поля боевого состояния `stunned`, `lockDown`, `dazed`, `seamsUntilRound`, а также `encounterId`, `noFlee`, `tutorial` в `EngineConfig`/`BattleResult`.
- `setup.ts` `buildBattle(state, content, encounterId)`: берёт `EncounterDef`, разворачивает врагов, масштабирует их через `EnemyScaling.scaleByGroupSize` (n = число живых героев активной группы; HP/ATK по таблице, DEF/SPD не масштабируются), собирает предметы каждого героя (`uniqueItem` + `slots` + весь `storyBag`) с `source`; `noFlee` берётся из встречи или монстра.
- Предметы: основной способ описать бой — `ItemDef.battleEffect` (`type: 'heal' | 'flash' | 'lockDown' | 'dictaphone' | 'none'`, `power`/`lockAmount`/`prayerBonus`/`targets`) и `ItemDef.passive` (`kitWeakBonus`, `revealsWeakness`, `opensSeams`). Старый enum `ItemBattle` (`none | heal | burn | flash | jab | suck`) и поля `battle`/`power` оставлены в схеме как `@deprecated` только для миграции старого контента; новый контент их не использует.
- `BattleEngine.ts`: раунды; инициатива `initiativeOrder()` — сортировка всех живых участников по убыванию SPD (при равенстве герои раньше врагов, внутри героев — порядок `members`, внутри врагов — порядок массива), поэтому враги могут действовать между героями; погибшие и оглушённые пропускаются. Исход проверяется после каждого действия. Групповой бонус диктофона `dictaphoneBonus` (0/1/2, максимум, сбрасывается после боя) хранится в самом `BattleEngine`.
- `formulas.ts`: атака героя `max(2, ATK + kitBonus + rnd(-2..2) - defEff - (dazed ? 2 : 0))`, крит `10%` → `floor(base * 1.5)`; атака врага `max(2, ATK + rnd(-2..2) - DEF_героя)`, без критов; молитва `6 + prayer + floor(truth_count/2) + dictaphoneBonus + rnd(0..2)`, шанс оглушения `min(95, 40 + 5 * truth_count)%`, при `prayImmune` — ноль и без RNG; побег `clamp(0.5 + 0.05 * (avgSpdHeroes - avgSpdEnemies), 0.2, 0.9)`.
- Эффекты: `flash_camera` оглушает врага; `lockpicks`/`lockpicks_spare` накладывают `lockDown` (−4/−2 DEF до конца следующего раунда, не на боссах); `dictaphone` даёт группе `+2` к молитве до конца боя (без стака); `restorer_kit`/`restorer_kit_spare` пассивно дают +4/+2 по `kitWeak` и открывают/продлевают швы босса; `medkit` лечит +15 HP (цель только с `hp < maxHp`); `galoshes` боевого эффекта не имеют. `thermal_lamp` (`passive.revealsWeakness`) даёт пассивную подсветку уязвимостей в UI по 02 §1.3/§5.4 (`weakness.ts`): если у действующего героя среди доступных в бою предметов (`unique`/`slot`/`bag`, включая `storyBag`) есть такой предмет, в панели цели показывается метка «Уязвимости: …» (швы/вспышка/молитва — только те, что герой реально может применить: `kitWeak` + набор реставратора, `ghost` не-босс + `flash_camera`, не `prayImmune`), а в списке предметов помечаются эффективные против текущей цели; урон, формулы, лог и порядок RNG не меняются, `thermal_lamp_spare` подсветку не включает. Вне боя наличие `thermal_lamp`/`thermal_lamp_spare` позволяет сразу найти стену на кухне (`ev_kitchen_wall`).
- `monsterAi.ts`: базовая атака и детерминированный цикл `boss_butler` (`pattern: 'butler'`): «Серебряный поднос» → «Пыль в глаза» (`dazed`) → «Замах подносом» (телеграф) → «Скрип швов». `stunned` не сдвигает цикл.
- `applyBattle.ts` `applyBattleResult`: обновляет HP/молитву/предметы героев, удаляет расходники из `storyBag` (`consumedFromBag`), погибших проводит через `killHero` (дроп предметов в комнате боя, `hero_<id>_dead`, переключение/удаление группы), после любого исхода (`victory`/`fled`/`groupWipe`) ставит `counters.encounter_cooldown = 20`; флаги победы/награды случайные бои не выдают.

## Сцены, режимы и ввод (`src/scenes`, `src/ui`)

`Session.mode`: `title | explore | dialog | doc | qte | longAction | battle | menu | inventory | groups | journal | map | save | pause | settings | prototypeEnd | ending`. Модальные экраны открываются/закрываются только через `Session` (`openScreen`/`closeScreen`/`startScreen`), сцены не меняют `GameState` и `mode` (поведенчески проверяется тестами сцен: `sceneReuse.test.ts`, `modalLayout.test.ts`, `exploreScene.test.ts`, `documentScene.test.ts`).

Сцены (зарегистрированы в `src/main.ts`, ключи — в `src/scenes/flow.ts`): `Boot`, `Warning`, `Title`, `Explore`, `UI`, `Battle`, `QTE`, `Document`, `Map`, `Journal`, `Group`, `Inventory`, `Save`, `Pause`, `Settings`, `PrototypeEnd`, `Ending`. Модули W6/#36 на месте: `src/ui/tutorial.ts` (каталог подсказок, `ui_tut_*` вне `GameState`), `src/ui/settings.ts` (настройки доступности/звука/текста/QTE в `freska.settings.v1`), `src/scenes/WarningScene.ts` (18+).

- `BootScene` грузит WebP-ассеты и карты по `MAP_IDS`: спрайт-листы из `BOOT_SPRITESHEETS`, который строится из общего `src/uiSpritesheets.json` (#73; его же читают `tools/upscale-ui-sprites.mjs` и валидатор): `heroes.webp` — кадр 256×384, 4×5 кадров, лист 1024×1920; `portraits.webp` — кадр 192×192, сетка 5×3 (выражения `normal`/`scared`/`hurt`, #61), лист 960×576; `icons.webp` — кадр 256×256, сетка 4×4, лист 1024×1024; одиночные изображения из `BOOT_IMAGES` (враги 256×256, босс 320×320, записки 640×800, фрески 1280×720, маркеры мира 128×128, трупы героев 384×256 и декали крови 256×256 #32), тайлсет `mansion.webp` 2066×1034 (8×4 тайлов по 256 с запасом `margin`/`spacing` 2 px, живописный #57), контент через `ContentLoader`, аудио; во время `preload` показывает центрированный прогресс-бар 960×32 (`BOOT_PROGRESS_*`) и подпись «Загрузка N%», снимая слушатель `progress` при повторном входе (#63); валидирует контент (`validateContent` с `fileExists: () => true`, `imageSize` по реальному размеру загруженной текстуры тайлсета, `spritesheetSizes` по реальным размерам всех листов из `BOOT_SPRITESHEETS` через `textureSize`, `mode: content.manifest.mode`), подписывает тач-кнопки, текст портретной заглушки (`ui.rotate`) и debug-панель; экран ошибки загрузки — ×4 (`BOOT_ERROR_*`, #53); затем через `consumeWarning(settings, sessionStorage)` запускает `Warning` (18+ до `Title`, один раз за сессию при отключённой настройке) или сразу `Title`. В `main.ts` `mountOrientation` включает портретную заглушку и паузу `game.loop` вне QTE; в QTE заглушка скрыта CSS и таймер идёт.
- `TitleScene` — тонкий рендерер поверх чистого `ui/titleController.ts` (`TitleController`) и `ui/titleLayout.ts`; логика и раскладка покрыты тестами без Phaser. Потоки: «Новая игра» (при любом сейве — подтверждение `menu.confirm_new`), «Продолжить» (только при наличии `game.save.v2.auto`), «Загрузить» (карточки трёх слотов и автосейва: дата/время, время игры `мм:сс`, состав активной связки; страница слота: «Загрузить» с подтверждением `menu.confirm_load`, «Удалить» с подтверждением для ручных слотов, «Экспортировать» JSON, «Импортировать»), «Импортировать сохранение» (выбор слота 1–3, файл `.json`, v1→v2, ошибки `menu.error_import_format/version/write`, автосейв не затрагивается), «Настройки», «Управление». Экспорт скачивает `lastfresco-save-<slot|auto>-<YYYYMMDD-HHMM>.json` (`ui/saveFiles.ts`), внизу — предупреждение о `localStorage`; `Esc/X` возвращает на уровень назад.
- `ExploreScene` + `UIScene`: мир ×16 — карта тайлами 256, объекты, герои (кадр 256×384), предметы на полу (иконка 256×256), маркеры 128×128 (`marker_inspect`/`marker_door`/`marker_item`, #58) и подписи, трупы 384×256 и декали крови 256×256 текущей комнаты (`deathsInRoom`), 6-кадровая анимация гибели по событию `death` (90 мс/кадр, последний кадр — `hero_<id>_corpse`; #32), вспышка и затемнение по `fx`; камера следует за точкой активной группы с запасом 412/476/832 (#45), базовым зумом 0.6 и колесом мыши до ×2 только в `explore` (#79). HUD ×4: верхняя полоса 120 px (связка, зона/комната, карточки героев с портретом 72×96, чип `Tab`), нижняя полоса 184 px (контекстное действие, подсказка, чипы `I`/`J`, тосты, диалог с портретом 128×160, полоса `longAction`). Портреты в `UIScene`/`InventoryScene`/`GroupScene` выбирают строку выражения через `src/ui/portraits.ts` (#61): `hurt` при HP < 30% (`LOW_HP_RATIO`), `scared` в режимах `dialog`/`qte`/`battle`, иначе `normal`. Когда открыт диалог (`session.line !== null`), подсказки и чипы `Tab`/`I`/`J` скрыты и их зоны не кликабельны, поэтому клик «Далее» не открывает журнал (#67); подсказка вестибюля не перекрывает чипы `I`/`J` (#66). Ввод HUD идёт в `Session.handleKey`/`holdMove`. Все layout-константы — в `src/ui/hudLayout.ts` и `src/exploreLayout.ts`.
- `BattleScene`: команды «Атака»/«Предмет»/«Молитва»/«Бегство» (бегство скрыто при `noFlee`/боссе), выбор цели/союзника/предмета, лог, плашка статусов и пассивная подсветка уязвимостей `thermal_lamp` в панели цели/списке предметов (#78); карточки героев с портретом 56×56, у павшего — серый портрет с трещиной и 6-кадровая анимация 90 мс/кадр (#32); `Esc/X` в бою — назад по фазе или пауза боя; `E/Enter/Z` — подтверждение.
- `QTEScene`: оверлей ×4 с таймером по `performance.now()`, окно из `qteSpec` (`qte_plaster` 1500 мс, `qte_chandelier` 1200 мс), клавиши `Space`/`Enter`: любая другая клавиша (включая `E`) — провал; на тач — кнопка «Нажать!»; баннер успеха/провала 250 мс; результат возвращается в `EventRunner`, урон наносится `onFail`-действиями события.
- `DocumentScene`: записка/фреска ×4 (#50) — показ записки 640×800, фрески 1280×720 (`src/documentConfig.ts`); для `fresco_02` используется `fresco_02_revealed` после раскрытия; повторное чтение из журнала без бейджа «Правда +1».
- `MapScene`: план усадьбы (`content.plan`, загружается `ContentLoader` из `content/plan.json` по `PlanSchema`; сетка-заглушка из `ui/views.ts` остаётся только для синтетического контента без плана, #35), посещённые комнаты, текущая комната, маркеры связок, зона тумана «Восточное крыло»; закрытие `Esc/X`/`M`.
- `JournalScene`: вкладки «Записки», «Фрески», «Кассеты» (заглушка полной версии), «Правда: X / 3», открытие документа в режиме повторного чтения.
- `GroupScene`: карточки связок, потери, операции «Сделать активной», «Передать героя», «Разделить», «Слить группы» (через `Session`/`PartySystem`).
- `InventoryScene`: вкладки «Герои» (уникальный предмет и 2 слота, применение `medkit`) и «Сюжетный мешок».
- `SaveScene`: три ручных слота, подтверждение перезаписи, `Esc/X` — закрыть; ошибки `localStorage` показываются тостом, игра продолжается. Автосейв пишется `Session` после босса, гибели/`GroupWipe` и перед экраном конца прототипа; загрузка — с титула, `EndingScene` и `PrototypeEndScene`.
- `PauseScene`: «Продолжить», «Инвентарь», «Журнал», «Карта» (если открыта), «Настройки», «Управление», «Выйти в меню» с подтверждением; в бою — сокращённое меню; прямой записи сохранения нет.
- `SettingsScene`: полный экран настроек из `ui/settings.ts` — громкости (общая/музыка/SFX/эмбиент), скорость текста, подсказки и их сброс, окно QTE +50% (2250/1800 мс), «Уменьшить вспышки/анимации», тряска, контрастный фокус, предупреждение при запуске, язык-заглушка «русский», сброс настроек (не трогает сейвы и `ui_tut_*`). Доступен с титула, из предупреждения 18+ и паузы; в бою — только настройки/управление.
- `WarningScene`: заголовок `18+`, текст о хорроре/вспышках, «Продолжить» и «Настройки доступности»; `Esc/X` не закрывает.
- `UIScene` HUD: активная связка, `Tab · A/B` только при двух живых связках и `intro_vestibule_seen`, HP; при HP < 30% полоса цветом 13, число HP цветом текста и мигающая иконка `!` (не чаще раза в 1.2 с; при «Уменьшить анимации» — статично), тосты, диалог, полоса `longAction`.
- `PrototypeEndScene`: «Конец прототипа», статистика (`prototypeEndModel`), «В меню», «Загрузить сохранение».
- `EndingScene`: `ending_0` со статистикой, «В меню», «Загрузить сохранение».
- `flow.ts`: `SCENE_KEYS`, `SCREEN_SCENES` (соответствие `ScreenMode` → ключ сцены), `showTitle`/`showEnding`/`showPrototypeEnd`.

### Повторный вход в сцену

Phaser не создаёт объект сцены заново: `scene.start` / `scene.restart` вызывают `shutdown`, затем тот же экземпляр снова входит в `create()`. Конструктор и инициализаторы полей выполняются один раз. Поэтому всё изменяемое состояние сцены — флаги, курсоры и страницы меню, выбранные цели, таймеры и токены отложенных колбэков, подписки на ввод и на шину — сбрасывается в `create()`, а не в конструкторе и не в объявлении полей. Подписка, повешенная в `create()`, снимается в `shutdown`. Исключение — `BootScene`: флаг ошибки загрузки и слушатель `loaderror` живут в фазе `preload`, которая тоже выполняется при каждом входе и идёт раньше `create()`, поэтому они сбрасываются в начале `preload`. В `ExploreScene` так же устроены зум камеры (`zoom`/`targetZoom` сбрасываются в `create()` в `CAMERA_ZOOM_BASE`, поэтому новая игра/загрузка с титула начинают с базового вида, а модальные экраны и пауза боя не пересоздают сцену и сохраняют выбранный зум) и подписка `wheel` на `this.input` (#79): она ставится в `create()` только при `session.mode === 'explore'` и снимается в `shutdown` (в тестовом стенде без `input` обрабатывается безопасно).

Необработанное исключение (в том числе `battle.unfinished`) не должно оставлять кадр «зависшим»: `installErrorReporting` в `src/main.ts` слушает `window` `error` и `unhandledrejection`, пишет исключение в консоль и показывает текст в `#error-overlay`. Ошибки загрузки ресурсов (картинка/скрипт) этот перехват не дублирует — их показывает `BootScene`.

### Ввод

`InputAdapter` (`src/ui/InputAdapter.ts`) хранит очередь нажатий и удерживаемые клавиши; раскладка движения — стрелки и WASD. Подтверждение в общем случае — `isConfirm` (`widgets.ts`): `Enter`, `Space`, `NumpadEnter`, `KeyZ`; `E` дополнительно принимается как алиас подтверждения/осмотра через `isConfirmOrInteract` (меню, диалог, бой, экраны, исследование); `isConfirm` по-прежнему исключает `E`, поэтому QTE его не засчитывает. Отмена — `isCancel`: `Escape`, `KeyX`. В QTE засчитываются только клавиши из `spec.keys` (`Space`/`Enter`), остальные дают провал. В исследовании `Session.handleKey`: `I` — инвентарь, `G` — группы (гейт `intro_vestibule_seen`), `J` — журнал, `M` — карта (гейт `map_opened`), `Tab` — переключение связки (гейт `intro_vestibule_seen` + две живые связки), `Esc/X` — пауза, `Enter/Z` (и `E`) — взаимодействие; колесо мыши в `ExploreScene` (только `mode === 'explore'`) меняет зум камеры `0.6..2.0` шагом `0.1` и не скроллит страницу (`preventDefault`). В `longAction` `Esc/X` отменяет, а `G/I/J/M/Tab` показывают тост «занято»; движение и прочий ввод заблокированы. `touchControls.ts` строит экранный d-pad и кнопки с подписями из `ru.json` (`touch.*`/`ui.*`), QTE-кнопка видна только в режиме `qte`.

## Контент и карты

> *Планируемое по ADR ([`ADR-full-mode.md`](ADR-full-mode.md)):* в F1 (`#89`) текущий набор Z1–Z3 переносится без изменений в снимок `content-src/prototype/` (`manifest.schemaVersion: 2`, `mode: "prototype"`; регрессия — `validate-content --mode prototype --root content-src/prototype`), а `public/content/` становится набором полной версии (`manifest.mode = "full"`, `manifest.schemaVersion = 2`). Описание ниже — фактическое состояние прототипа на `main` @ `3a069aa`.

`public/content/*` (Zod-схемы из `src/core/schemas.ts`, загрузка — `src/core/ContentLoader.ts`):

- `manifest.json` — `schemaVersion: 2`, `mode: "prototype"`, `titleKey`, `startRoom: "z1_porch"`, `groups` (`group_a`/`group_b`), `plan: "content/plan.json"`, `files`.
- `heroes.json` — 5 героев с `uniqueItem`, `startSlots`, `spriteRow`.
- `items.json` — 12 предметов с `category` (`unique|spare|story|normal`), `battleEffect`/`passive`, `consume`/`consumeOnUse`.
- `monsters.json` — 4 монстра (`pattern`, `boss`, `ghost`, `kitWeak`, `prayImmune`, `noFlee`).
- `encounters.json` — плоский список `EncounterDef` (`kind: scripted|boss|random`, `rooms`, `noFlee`, `tutorial?`, `weight?`, `enemies`): `enc_tutorial_shadow`, `enc_butler` и 5 случайных.
- `rooms.json` — 10 комнат (`zone`, `map`, `onEnter`, `encounter`, `savePoint`, `exits` с `requires.flag`, `interactables`).
- `events.json` — события Z1–Z3 (41 обязательное событие из `PrototypeSpec.REQUIRED_EVENTS` + служебные).
- `notes.json` — `note_01..03`, `fresco_01..02`; `truth: 1` у `fresco_01`, `note_02`, `fresco_02`.
- `endings.json` — только `ending_0`; `test-saves.json` — тест-сейв `ending_0` (alive: []).
- `plan.json` — раскладка плана усадьбы для `MapScene` (`PlanSchema` в `schemas.ts`, загрузка в `ContentDB.plan` по `manifest.plan`/`manifest.files.plan`; валидатор проверяет границы, подписи, симметричные связи, 9 комнат Z1–Z3 и туман `east_wing`, #35).
- `public/i18n/ru.json` — все читаемые строки (UI, события, записки, бой, подсказки).
- `public/maps/*.tmj` — 10 карт 30×14, генерируются из `content-src/maps/*.json` (ASCII-сетка 14 строк по 30 символов + объекты; легенда — `content-src/map-legend.md`).

Карты: слои `ground`/`walls`/`objects`, тайлсет `mansion` (`firstgid: 1`), логические тайлы 16×16 в `.tmj`; в мире карта рисуется тайлами `WORLD_TILE = 256` (30×14 = 7680×3584) через `loadWorldTilemap` (`src/scenes/worldTilemap.ts`, `src/core/tilemapConfig.ts`) без `setScale`, а `public/tilesets/mansion.webp` — лист 2066×1034 (8×4 тайлов по 256 с запасом `margin: 2`/`spacing: 2`: края тайлов продублированы, чтобы при линейной фильтрации не было швов; #57), собранный из исходника `content-src/tilesets/mansion-16.png` (128×64) инструментом `build:tileset`; те же `margin`/`spacing`/`imagewidth`/`imageheight` записаны в каждый `.tmj` (`tools/lib/maps.mjs`). Символы `#` (стена), `D`/`?` (дверь/скрытый проход, коллизия + объект), `=` (завал), `T` (мебель), `C` (шкаф, тайл 11), `o` (декор), `S/N/F/I/K/R/B/W/P/M/E` — объекты; `floor` задаёт базовый тайл пола (`wood`/`plaster`/`tile`). Двухклеточная дверь превращается в два объекта с одним именем, ведущих к одному выходу/событию; `allowDisconnectedSpawns` используется в `z2_corridor`, где завал разделяет комнату на две компоненты.

### Генераторы (`tools`)

- `npm.cmd run build:maps` → `tools/build-maps.mjs`: читает `content-src/maps/*.json`, пишет `public/maps/<roomId>.tmj` и `src/core/mapIds.ts` (`MAP_IDS`). Общие таблицы тайлов/объектов и запись `.tmj` — `tools/lib/maps.mjs`.
- `npm.cmd run build:tileset` → `tools/build-tileset.mjs` (флаги `--src`, `--out`): детерминированно собирает `public/tilesets/mansion.webp` 2066×1034 из исходника 128×64 `content-src/tilesets/mansion-16.png`: бикубический ×16 ресайз (Catmull-Rom), живописная текстурная прокраска (периодический шум кисти/зерна, 5-битные каналы), запас `margin: 2`/`spacing: 2` с дублированием краёв тайлов; lossless WebP через `sharp`. Декодер PNG — `tools/lib/image.mjs` (`readPng`, `Img`). В Pages-workflow не входит; ручная живопись художника должна сохранить ту же раскладку. Метрика «ноль швов» — `tests/tools/tilesetSeams.test.ts`.
- `npm.cmd run art:compress` → `tools/compress-art.mjs` (флаги `--src`, `--out`, `--quality 1..100`, `--delete-source`): конвертирует PNG-исходники в `public/**` в WebP (по умолчанию lossless, `--quality` — lossy для живописи). С #63 весь арт прототипа — WebP: 24 файла в `public/art/**` (герои, портреты, иконки, враги, записки, фрески, маркеры/трупы/декали) + `public/tilesets/mansion.webp` (живописный, 1 557 866 Б); `tools/validate-content.ts` читает размеры WebP (VP8X/VP8L/VP8) и PNG-исходников.
- `npm.cmd run art:ui-sprites` → `tools/upscale-ui-sprites.mjs` (#70): читает общий конфиг `src/uiSpritesheets.json` (#73) и временно увеличивает листы `heroes.webp` (64×120 → 1024×1920, 4×5 кадров 256×384), `portraits.webp` (5×32×40 → 960×576, 5×3 кадров 192×192: `scared`/`hurt` в fallback-апскейле повторяют `normal`) и `icons.webp` (13×16×16 → 1024×1024, сетка 4×4 кадров 256×256) nearest-neighbour и перепаковывает сетку; работает через `sharp`, lossless WebP, идемпотентно (лист целевого размера пропускается), тесты — `tests/tools/uiSprites.test.ts`.
- `npm.cmd run art:battle-sprites` → `tools/upscale-battle-sprites.mjs` (#49, флаги `--src`, `--out`): временно увеличивает врагов `wet_shadow`/`mold_rat`/`rag_doll` с 64×64 до 256×256 и босса `boss_butler` с 80×80 до 320×320 (nearest ×4, WebP lossless через `sharp`), идемпотентно (уже целевые спрайты #60 пропускаются); тесты — `tests/tools/battleSprites.test.ts` (на временном каталоге).
- `npm.cmd run gen:audio` → `tools/gen-assets.mjs` (флаги `--audio`, `--out <dir>`): генерирует только звук прототипа в `public/audio/` — `amb_z*`/`sfx_*`/`ui`/`battle`/`explore` (14 файлов); вспомогательный модуль — `tools/lib/audio.mjs`. Арт (`public/tilesets/mansion.webp`, `public/art/**`) хранится в репозитории и скриптом не генерируется и не перезаписывается.
- `BootScene` загружает карты по списку `MAP_IDS`, а не по жёсткому перечню; во время `preload` показывает прогресс-бар в стиле ×4 (константы `BOOT_PROGRESS_*` в `src/bootConfig.ts`, подпись «Загрузка N%») и снимает слушатель `progress` при повторном входе (#63). Целевые браузеры WebP: Chrome/Edge 32+, Firefox 65+, Safari 14+/iOS 14+, Android Chrome/WebView; анимации WebP не используются.

## Валидатор и `PrototypeSpec`

`src/systems/PrototypeSpec.ts` — единый канонический список прототипа: `HERO_IDS`, `HERO_UNIQUE_ITEMS`, `START_GROUPS`, `START_ROOM`, `START_SLOTS`, `PROTOTYPE_ROOMS` (9), `STUB_ROOM_ID` (`z4_corridor`), `ALL_ROOMS`, `PLAN_FILE`/`PLAN_ROOM_IDS`/`PLAN_FOG_IDS` (контракт `plan.json`), `UNIQUE_ITEMS`/`SPARE_ITEMS`/`STORY_ITEMS`/`NORMAL_ITEMS`/`PROTOTYPE_ITEMS`, `RESERVED_ITEMS`, `ITEM_CATEGORIES`, `PROTOTYPE_MONSTERS`, `PROTOTYPE_ENCOUNTERS`, `RANDOM_ENCOUNTER_ROOMS`, `ROOM_ENCOUNTER_CHANCES`, `REQUIRED_EVENTS`, `GOAL_FLAGS`, `TRUTH_NOTES`/`NON_TRUTH_NOTES`, `ENDING_IDS`, `SAVE_ROOMS`/`SAVE_EVENTS`, `QTE_EXPECTED`, параметры `longAction` окна обслуживания, `ASSETS`, `HINT_IDS`, `LEGACY_IDS`.

`src/systems/ContentValidate.ts`:

- `validateGeneric` — общие проверки: уникальность id и ссылки, Zod-схемы, карты (30×14, слои `MAP_LAYER_*`, спавны/подходы, сетка тайлсета и `margin`/`spacing` относительно реальных размеров WebP-файла и `tilesetTileWidth * WORLD_SCALE`), тексты в `ru.json` и запрещённые слова, ассеты (WebP), встречи, инварианты героев/групп, события/действия, план усадьбы (границы, подписи, уникальность id, ссылки/симметрия связей, коллизии комнат и тумана). До `validateGeneric` в `validateContentDetailed` при переданных `spritesheetSizes` запускается `validateSpritesheets`: каждый лист из `BOOT_SPRITESHEETS` (`src/uiSpritesheets.json`, #73) должен присутствовать, делиться на целые кадры (≥1 столбец и строка) и совпадать с целевой сеткой `targetColumns × targetRows` (например, `portraits` — 5×3, 960×576; #61).
- Режим `prototype` (`validatePrototype`) дополнительно требует точный канонический набор героев/предметов/монстров/встреч/комнат/записок, отсутствие legacy-id старого среза, наличие `content.plan` и `manifest.plan === PLAN_FILE`, ровно 9 комнат Z1–Z3 и туман `east_wing` в плане (связность графа связей от `START_ROOM`), выдачу `truth_count` только для truth-документов, параметры QTE/босса/окна обслуживания/люстры, тексты подсказок `HINT_IDS`, наличие `ASSETS`, и запускает BFS-валидатор `PrototypeValidator.ts` для всех 31 непустого подмножества живых героев (компоненты проходимости комнат + фиксированные правила достижимости фактов; цель — все `GOAL_FLAGS`, все 9 комнат и `z4_corridor`).
- Режим `full` сейчас выполняет только `validateGeneric`; специфичные проверки полной версии не реализованы.
- CLI `tools/validate-content.ts`: `--root <dir>` (по умолчанию `public`), `--mode prototype|full` (по умолчанию `manifest.mode`), `--prototype`; `formatSummary` печатает `content ok: ... (mode ...)`; ненулевой exit при ошибках. Скрипты: `validate-content` (`--mode prototype`), `validate-content:full` (`--mode full`).
- В браузере `BootScene` вызывает `validateContent(content, { fileExists: () => true, imageSize, spritesheetSizes, mode: content.manifest.mode })`: `imageSize` возвращает реальный размер загруженной текстуры тайлсета для `TILESET_ASSET` (или `undefined`, если текстура недоступна), `spritesheetSizes` собирает `textureSize(key)` для всех ключей `BOOT_SPRITESHEETS`; при переданном `spritesheetSizes` `validateContent` запускает `validateSpritesheets` — каждый лист должен присутствовать, делиться на целые кадры `frameWidth × frameHeight` (≥1 столбец и строка) и совпадать с целевой сеткой из `src/uiSpritesheets.json`. `fileExists: () => true`, потому что ассеты уже загружены в Phaser; CLI передаёт `fileExists` (`existsSync`) и `imageSize` (чтение размеров PNG/WebP с диска), а `spritesheetSizes` не передаёт — вместо этого вызывает `validateSpritesheets(root)` отдельно и добавляет его ошибки к результату.

## Тесты и окружение

- `tests/core` — константы и масштабы (1920×1080, тайл 256, `WORLD_SCALE`/`SCREEN_SCALE`), `tilemapConfig`, `Rng`, `EventBus`, `i18n`, `roomRuntime`, `state`, `Session` (без Phaser), изоляция `src/core` от Phaser.
- `tests/systems` — схемы, `GameFactory`, `SaveSystem`, `PartySystem`, `InventorySystem`, `EventRunner`, `EncounterSystem`, `MovementSystem`, `EndingSystem`.
- `tests/battle` — движок, формулы, масштабирование, предметы.
- `tests/content` — валидатор (включая 31 подмножество), генераторы/карты, i18n, контент прототипа, `playthrough.test.ts` (smoke-проверка дерева и старта игры + сценарный проход критического пути Z1–Z3, воспроизводимость по seed и альтернативные ветки).
- `tests/scenes`, `tests/ui` — контракты сцен под 1920×1080/тайл 256/`pixelArt: false` (`renderConfig`, `exploreCamera`, `exploreLayout`, `bootConfig`, `bootProgress`, `bootScene`, `exploreScene`, `documentConfig`, `documentScene`, `worldTilemap`, `screenScenesLayout`, `uiSceneLayout`, `modalLayout`, `battleLayout`), ввод, тема, тач, представления (`ui/views.ts`), аудио, debug-панель, настройки/подсказки, потоки титула (`titleController`/`titleLayout`), экспорт/импорт/удаление слотов, портретная заглушка (`orientation`), HUD-хелперы низкого HP. `tests/scenes/sceneReuse.test.ts` дважды запускает каждую сцену в одном процессе (второй бой `BattleScene` снова двигает курсор по `ArrowDown`). `tests/ui/reportError.test.ts` проверяет, что необработанное исключение попадает в оверлей и в консоль. Отдельного браузерного раннера (Playwright) в репозитории нет: проход «первый бой → второй бой без перезагрузки страницы» записан в ручном чек-листе `docs/CHECKLIST.md` §4; правила боя в одном процессе без Phaser покрывает `tests/content/playthrough.test.ts`.
- `tests/tools` — CLI валидатора (`validate-content`), генераторы (`generators`), `uiSprites` (#70/#73, общий `src/uiSpritesheets.json`), `battleSprites` (#49) и `paintedArt` (размеры живописных WebP #56–#62); портретные выражения — `tests/ui/portraits.test.ts` (#61).
- Всего на `main` @ `bc4b2f8` (после #71–#73): 76 тестовых файлов, 533 теста.

Команды (Windows PowerShell — `npm.cmd`): `npm.cmd run dev`, `npm.cmd run build` (`tsc --noEmit && vite build`), `npm.cmd test` (`vitest run`), `npm.cmd run lint` (`eslint .`), `npm.cmd run validate-content`, `npm.cmd run validate-content:full`, `npm.cmd run build:maps`, `npm.cmd run build:tileset`, `npm.cmd run gen:audio`, `npm.cmd run art:compress`, `npm.cmd run art:ui-sprites`, `npm.cmd run art:battle-sprites`, `npm.cmd run preview`. `.github/workflows/pages.yml` — только определение публикации (вручную, `workflow_dispatch`), из репозитория ничего не публикуется; генераторы ассетов в workflow не запускаются, чтобы публикация не перезаписывала арт.

## Известные остатки (открытые Issues)

- W5 закрыт: `PlanSchema`, загрузка `content/plan.json` в `ContentLoader`/`ContentDB.plan` и проверка валидатором — #35 (сделано); `MapScene` использует загруженный план, заглушка `ui/views.ts` — только для синтетического контента без `plan`.
- W6/W7 закрыты и влиты: #18, #36 (`WarningScene`, `tutorial.ts`, `settings.ts`), #37 (`playthrough.test.ts`), #38 (документация), #39 (тесты адаптивных веток), #40 (финальный прогон и `docs/CHECKLIST.md`).
- Пилот ×16 закрыт и влит: #42–#54 (константы и холст 1920×1080, тайл 256, камера 412/476/832, сцены ×4, линейная фильтрация, BootScene, контрактные тесты), #63 (WebP и прогресс загрузки), #65 (`E` — взаимодействие/подтверждение), #66 (подсказка вестибюля и чипы `I`/`J`), #67 (диалог «Далее» не открывает журнал), #70 (листы heroes/portraits/icons под кадры BootScene), #71 (документация пилота ×16), #72 (контрактные тесты и покрытие), #73 (общий конфиг листов `src/uiSpritesheets.json` и строгая проверка нарезки `validateSpritesheets`). #55 (временные увеличенные ассеты) закрыта поставкой #43/#49/#70.
- Следующий этап (закрытие прототипа и полная версия F0–F10) — [`PLAN-NEXT.md`](PLAN-NEXT.md) (редакция 3 от 20.12.2026, решения пользователя зафиксированы в §9): **P1** — `thermal_lamp.revealsWeakness` реализуется как пассивная подсветка уязвимостей в боевом UI (02 §1.3, без изменения урона); **P1b** — камера `ExploreScene`: `CAMERA_ZOOM_BASE = 0.6` и зум колесом мыши `[0.6, CAMERA_ZOOM_MAX = 2]` (§3.5); **F1** — `GameState` `schemaVersion: 3` (`SCHEMA_VERSION = 3`, `MIGRATIONS[2→3]` в `SaveSystem`), `ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2`; контент-пак `public/content/` = полная версия (`mode: "full"`), снимок прототипа — `content-src/prototype/` (`validate-content --mode prototype --root content-src/prototype`); контракты расширения схем (`NoteSchema`-кассеты, `EndingSchema.when`, `Condition`/`Action`, `finalChoice`/`repaint`/`timers`), боевые паттерны `boss_damp`/`boss_keeper`/`boss_seversky`, валидатор `full`. P0 (#64), анимация шага, арт F7 и E6 — отложены/не блокируют старт.
- Арт/контент: шкаф гардеробной #34 (`C`, тайл 11) реализован. #31 (палитра темы и ассетов) и #41 (шрифты Pixelify Sans/Press Start 2P/PT Serif, 9-slice панелей, целочисленный масштаб ×2/×3/×4 и зоны чипов ≥44 CSS px) закрыты как **not planned** и не внедрены: загружается только `@fontsource/pt-sans`, `widgets.ts` всегда рисует `FONT` (PT Sans), `DISPLAY_FONT`/`MONO_FONT`/`SERIF_FONT` из `src/ui/theme.ts` нигде не используются, панель рисуется обычным fill + stroke без 9-slice, масштаб — `Phaser.Scale.FIT`. #33 (портреты 48×48) закрыт как not planned, но три выражения реализованы живописным листом `portraits.webp` 960×576 (5×3 кадров 192×192, #61): `hurt` при HP < 30%, `scared` в `dialog`/`qte`/`battle`. Живописный тайлсет #57 (2066×1034, запас 2 px) уже влит. Живописный арт #56–#62 поставлен: герои #56 (влито #75), мир/маркеры/иконки/враги/портреты/записки/фрески #58–#62 — в PR #77; `public/art/world/*` (маркеры 128×128, трупы 384×256, декали 256×256) подключены в #32: загружаются в `BootScene` (`BOOT_IMAGES`, `ASSETS`), рисуются в `ExploreScene` с анимацией гибели 6×90 мс, `state.deaths` сохраняется. #32 закрыт; #35 (`PlanSchema`) закрыт. Открыт только QA-прогон #64. Временные апскейлеры (`art:ui-sprites`, `art:battle-sprites`) остаются fallback и пропускают уже целевые файлы; ручная живопись тайлсета должна сохранять раскладку 2066×1034 / margin=2 / spacing=2.

Двери, предметы и головоломки — это флаги и события в контенте. Исходные игровые файлы не содержат названий, персонажей или мест из сторонних игр; валидатор отклоняет запрещённые слова.
