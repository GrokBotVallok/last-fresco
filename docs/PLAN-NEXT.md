# PLAN-NEXT.md — следующий этап «Последней фрески»: закрытие прототипа и переход к полной версии

**Статус:** план следующего этапа после завершения волн W1–W7 и пилота ×16. Готов к декомпозиции `@planner` в атомарные GitHub Issues.
**База аудита:** `main` @ `8de71af` (20.12.2026), рабочее дерево чистое.
**UI Required: yes** — полная версия расширяет UI-слой (вкладка «Кассеты», финальный выбор, экраны концовок `ending_1..5`, фазы/туман/призыв в бою, перекраска, ритм-загадка и проектор).
**Связанные документы:** [`PLAN.md`](../PLAN.md) (исторический план W1–W7 и журнал редакций; §0.2, §8.1, §8.2), [`план-х16.md`](../план-х16.md) (пилот ×16 и живописный стиль), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`PROTOTYPE.md`](PROTOTYPE.md), [`CHECKLIST.md`](CHECKLIST.md), [`DESIGN.md`](../DESIGN.md), [`README.md`](../README.md).

**Источники канона (вне репозитория, папка уровнем выше):**
- `01 — Прототип Z1–Z3 (комнаты, события, тексты).md` — канон прототипа; §0 перечисляет, что относится к полной версии (Z4–Z8, `boss_damp`, `boss_keeper`, `boss_seversky`, финальные концовки, кассеты, ритм-загадка, «перекраска» башни, проектор).
- `02 — Группы, управление и боевые паттерны.md` — §7.4 (QTE полной версии), §8 (рабочие враги и боссы полной версии), §10.2 (открытые вопросы к F3–F5).
- `03 — Обучение и UI-экраны прототипа.md` — §4.4 (вкладка «Кассеты»), §4.12, §8, §10.2.
- `Последняя фреска — сюжет и прохождение.docx` (`doc3`) — сюжет, реестр 22 комнат (§5.0), 11 записей правды (§3), концовки, ADR проходимости (§8, F5).
- `Последняя фреска — архитектура прототипа.docx` (`doc2`) — режимы валидатора `prototype`/`full`.
- `Последняя фреска — арт-библия (18+).docx` (`doc1`) — стиль, палитра 16 + 3 цвета крови, «перекраска» (Z6, `RepaintSystem`), чек-лист ассетов, звук.

> **Ограничение аудита:** файлы `.docx` — бинарные и в этом проходе не распакованы; детали канона полной версии взяты из того, что уже зафиксировано в `PLAN.md` (§3.2, §3.4, §4.1, §8.2), `01`–`03` и `docs/*`. Реестр 22 комнат, список 17 документов (11 записей правды), концовки и механики полной версии должны быть извлечены из `doc3`/`doc1`/`doc2` в волне **F0** до написания контента; id и тексты до F0 не выдумывать.

---

## 1. Анализ текущего состояния (факты на 20.12.2026)

### 1.1. Что реализовано и проверено

| Блок | Факт | Где подтверждено |
|---|---|---|
| Прототип Z1–Z3 | 9 комнат + stub `z4_corridor`, 10 карт 30×14, 43 события, 5 героев, 12 предметов, 4 монстра, 7 таблиц встреч, 5 документов (`note_01..03`, `fresco_01..02`, 3 с `truth: 1`), `ending_0`, 1 тест-сейв | `public/content/*.json`; `docs/ARCHITECTURE.md` §Контент; `validate-content` |
| Пилот ×16 | Холст 1920×1080 (`SCREEN_SCALE = 4`), `WORLD_SCALE = 16`, мировой тайл 256, камера с запасом 412/476/832, `pixelArt: false`, `LINEAR`, 17 сцен ×4, прогресс загрузки, WebP (#63) | `план-х16.md`; `docs/ARCHITECTURE.md` §Экран и мир; `src/core/constants.ts` |
| Живописный арт | 24 WebP в `public/art/**` + `public/tilesets/mansion.webp` (2066×1034, margin/spacing 2): герои #56, тайлсет #57, мир/маркеры/трупы/декали #58, иконки #59, враги/босс #60, портреты #61, записки/фрески #62 | `план-х16.md`; `docs/CHECKLIST.md` §0 |
| Гибель/трупы/декали | #32 закрыт: 6 кадров по 90 мс, `hero_<id>_corpse` 384×256, декали 256×256, `state.deaths` | `docs/ARCHITECTURE.md` §`DeathSystem` |
| Сохранения v2 | `game.save.v2.slot1..3`, `game.save.v2.auto`, миграция v1→v2, `SaveStore.errors`, экспорт/импорт | `docs/ARCHITECTURE.md` §`SaveSystem` |
| Валидатор `prototype` | Zod + статика + BFS 31 подмножества живых героев (`PrototypeSpec.ts`, `PrototypeValidator.ts`) | `docs/ARCHITECTURE.md` §Валидатор |
| Проверки 20.12.2026 | `npm.cmd test` — 81 файл / 575 тестов, все прошли; `npm.cmd run lint` — чисто; `npm.cmd run validate-content` — `content ok: 10 rooms, 43 events, 1 endings, 5 heroes, 12 items, 4 monsters, 7 encounter tables, 5 notes, 1 test saves, (mode prototype)` | `docs/CHECKLIST.md` §1 |
| Issues | Открыта одна задача #64 «qa: проверка на телефоне и финальный прогон по метрикам плана ×16» (enhancement, qa, scale-x16; без `opencode`/`ready`); issues `opencode` нет | постановка оркестратора; `docs/CHECKLIST.md` §6 |

### 1.2. Что из прототипа/пилота не закрыто или расходится с 01–03

| # | Пункт | Факт | Источник / ссылка | Класс |
|---|---|---|---|---|
| 1 | QA на телефоне и финальный прогон ×16 (#64) | Не выполнен: проверка памяти, ориентации, читаемости, времени старта < 5 с на мобильной сети, ручной чек-лист браузера/устройства не пройден | `план-х16.md` §Порядок работ п. 9, §Риски; `docs/CHECKLIST.md` §4, §6 | **Обязательное** (P0) |
| 2 | `thermal_lamp.passive.revealsWeakness` | Поле объявлено в `src/core/schemas.ts:376` и `src/battle/types.ts:9`, но в бою/UI не читается; 02 §1.3 говорит «подсвечивает уязвимости в UI» | `docs/ARCHITECTURE.md:153`; `README.md:132`; 02 §1.3 | **Обязательное к решению** (P1) |
| 3 | Анимация шага героя | Один кадр на направление при крупном герое (256×384): шаг плохо читается | `план-х16.md` §Риски | Хорошо бы (P2) |
| 4 | Открытые вопросы E6 | Не зафиксированы: локализация; звуковые подписи QTE (сейчас есть только `sfx_ui_confirm`/`sfx_ui_deny` на результате — `src/scenes/QTEScene.ts:141`); потеря фокуса вкладки в QTE (таймер по `performance.now()`, обработчика `visibilitychange`/`blur` нет); визуальные пороги; строка автосохранения на экране конца прототипа. Пункт о дробном масштабе фактически снят `Phaser.Scale.FIT` ×16 | `PLAN.md` §8.1; `src/scenes/QTEScene.ts` | Хорошо бы / решение (P2) |
| 5 | Hover-состояние UI | В `DESIGN.md` §2.2 отмечено «❌ нет»: курсор мыши не подсвечивает строки | `DESIGN.md:122` | Хорошо бы (P2) |
| 6 | Легаси-хвост `EndingSystem.testSaveSpawn` | Запасная комната `'atelier'` от старого среза в списке предпочтений (не влияет на прототип, т.к. не найдена) | `src/systems/EndingSystem.ts:56-74` | Хорошо бы / чистка (P3) |
| 7 | #31, #33, #41 | Закрыты как **not planned** и не внедрены: палитра арт-библии, портреты 48×48, шрифты/9-slice/целочисленный масштаб. Это зафиксированные решения, а не дефекты; три выражения портретов реализованы (#61) | `PLAN.md` §0.2; `DESIGN.md` §4 | Решение зафиксировано |

### 1.3. Что из полной версии не реализовано (и где стоят заглушки)

| Аспект | Текущее состояние | Где в коде/контенте |
|---|---|---|
| Комнаты | 9 комнат Z1–Z3 + stub `z4_corridor` (`ev_proto_end`); канон — 22 комнаты (9 прототип + 13 полная версия) | `public/content/rooms.json`; `PLAN.md` §3.2; `docs/PROTOTYPE.md:34` |
| План усадьбы | 9 комнат + одна зона тумана `east_wing` | `public/content/plan.json`; `PLAN.md` §3.1 |
| Документы и правда | 5 документов, 3 truth; канон — 17 документов, 11 записей правды, порог `truth_count >= 5` | `public/content/notes.json`; `PLAN.md` §3.4 |
| Кассеты | `NoteSchema.kind` только `note \| fresco`; вкладка «Кассеты» в журнале — неактивная заглушка | `src/core/schemas.ts:467`; `docs/ARCHITECTURE.md:170`; 03 §4.4 |
| Концовки | Только `ending_0`; `EndingSchema.when` умеет только `survivors`/`min`/`max`; в полной версии — `ending_0..ending_5`, вариант `ending_3` | `src/core/schemas.ts:478-492`; `src/systems/EndingSystem.ts:37-54`; 02 §9.1; `PLAN.md` §4.1 |
| Финальный выбор | `GameState.finalChoice` жёстко `z.null()` | `src/core/schemas.ts:97` |
| Перекраска | `GameState.repaint` — `Record<string, unknown>`, в прототипе всегда `{}`; механики нет | `src/core/schemas.ts:96`; `PLAN.md` §8.2; 01 §0; арт-библия §3 |
| `timers`, ритм-загадка, проектор | `timers` — `unknown[]`, механик нет | `src/core/schemas.ts:95`; 01 §0; 02 §0 |
| Предметы полной версии | Зарезервированы `flash_camera_spare`, `crowbar`, `dictaphone_spare`; ветка `crowbar` в `ev_chandelier_rope` и тексты в `ru.json` уже есть, в контенте предметов нет. Сюжетные id: `key_tower`, `cassette_01`, `cassette_02`, `lens_tower`, `key_hall_1`, `key_hall_2` | `src/systems/PrototypeSpec.ts:101`; `public/content/events.json:1612`; `public/i18n/ru.json:251,275,295`; 02 §1.3 |
| Враги и боссы | 4 монстра прототипа; рабочие заметки полной версии: `wall_crawler`, `garden_scarecrow`, `knight_mannequin`; боссы `boss_damp` (Z5, туман), `boss_keeper` (Z7), `boss_seversky` (Z8, 3 фазы, уязвимость после `fresco_07` или `cassette_01_heard`) | 02 §8.1–8.3 |
| QTE полной версии | `qte_glass` (Z5, 1500 мс, 12 HP), `qte_beam` (Z6, 1200 мс, 14 HP) — только в документе | 02 §7.4 |
| Валидатор `full` | Скрипт `validate-content:full` есть, но режим `full` выполняет только `validateGeneric`; проверок полной версии нет | `src/systems/ContentValidate.ts:1137-1144`; `docs/ARCHITECTURE.md:229`; `docs/PROTOTYPE.md:34` |

---

## 2. Архитектурное решение следующего этапа

### 2.1. Принципы (сохраняются)

1. Правила — в `src/core`, `src/systems`, `src/battle` без Phaser (`tests/core/noEngine.test.ts`); сцены только рисуют и пробрасывают ввод.
2. `Session` — единственный владелец `GameState` и переходов режимов.
3. Контент data-driven и валидируемый (Zod + статика + BFS); все читаемые строки — в `public/i18n/ru.json`.
4. Детерминизм: только `Rng`; порядок вызовов RNG фиксирован и покрыт тестами; `Math.random()` в правилах запрещён.
5. Никаких магических литералов: размеры, координаты, тайминги, шансы, цвета, id, ключи и строковые метки — в именованных константах/конфигах (`PLAN.md` §1.1 п. 8, §1.3; `docs/ARCHITECTURE.md` §Константы и конфигурация).
6. Целевой стиль — живописный (`план-х16.md`): мир ×16, экран ×4, WebP, линейная фильтрация.

### 2.2. Режим контента полной версии (предлагаемое решение, фиксируется в F0 ADR)

- **Один репозиторий, один активный контент-пак.** Полная версия — надмножество прототипа: id комнат, событий, флагов, предметов и героев Z1–Z3 сохраняются (01 §0), `public/content/` становится набором полной версии с `manifest.mode = "full"` (схема уже допускает `'full'` — `src/core/schemas.ts:547`).
- **Снимок прототипа для регрессии.** Текущий набор Z1–Z3 + stub `z4_corridor` переносится без изменений в отдельный каталог-снимок (предлагается `content-src/prototype/` с копией `content/*.json`, `maps/*.tmj`, `i18n/ru.json` либо `tests/fixtures/prototype-content/` — выбрать в F0). `validate-content --mode prototype --root <снимок>` и `PrototypeSpec`/`PrototypeValidator` продолжают охранять прототип; `public/` для снимка не нужен, если CLI умеет читать каталог целиком (`--root`, `tools/validate-content.ts`).
- **Конец прототипа решает контент, а не код.** В снимке прототипа `z4_corridor` остаётся stub с `ev_proto_end`; в полном контенте `z4_corridor` — реальная комната Z4 (реестр F0), а `ev_proto_end` заменяется первым событием Z4. Никаких проверок `manifest.mode` в `EventRunner`/`Session` для ветвления контента.
- **Совместимость сохранений v2.** Поля полной версии (`timers`, `repaint`, `finalChoice`) уже есть в `GameState` v2 как пустые заглушки, поэтому схема **расширяется обратно совместимо** без бампа `SCHEMA_VERSION`: `finalChoice: string | null`, типизированные `timers`/`repaint` с дефолтами `[]`/`{}`. Сохранение прототипа загружается в сборке полной версии (тест F10). Если в F0 выяснится несовместимое изменение формы — только тогда `SCHEMA_VERSION = 3` и миграция `MIGRATIONS[2→3]` в `SaveSystem`.
- **Карты и ассеты — общие.** `content-src/maps/*.json` (30×14) → `public/maps/*.tmj`; тайлсет(ы) зон расширяются с сохранением контракта `margin`/`spacing` 2 px и `WORLD_TILE = 256`; живописные WebP поставляются по зонам.
- **Ленивая загрузка по зонам (mitigation риска памяти).** С ростом с 10 до 22 карт и ростом арта видеопамять и время старта растут; в F1/F7 предусмотреть загрузку ассетов зоны по требованию (конфиг `*Assets`/`zoneAssets`, тот же подход, что `BOOT_SPRITESHEETS`/`BOOT_IMAGES`), с сохранением прогресс-бара и метрики старта < 5 с. Если замеры #64 покажут запас — можно оставить полную предзагрузку.

### 2.3. Структура модулей (добавления полной версии)

```
src/
  core/
    schemas.ts             # расширение: Note cassette, Ending conditions, Condition/Action, GameState typed, Monster phases
    repaintConfig.ts       # NEW: слои/состояния перекраски, цвета (арт-библия §3), тайминги
    cassetteConfig.ts      # NEW: параметры прослушивания/плеера (F0/F2)
    finalConfig.ts         # NEW: порог truth_count >= 5, варианты финального выбора (F0/F2)
  systems/
    FullSpec.ts            # NEW: канонические списки полной версии (комнаты 22, 11 truth, кассеты, концовки, враги, QTE, предметы, цели)
    FullValidator.ts       # NEW: BFS/фикспойнт 31 подмножества по 22 комнатам
    RepaintSystem.ts       # NEW: правила перекраски (без Phaser)
    CassetteSystem.ts      # NEW: кассеты, cassette_<id>_heard, notesFound
    FinalChoiceSystem.ts   # NEW: финальный выбор и порог truth
    EndingSystem.ts        # расширение матрицы ending_0..ending_5, вариант ending_3
    ContentValidate.ts     # validateFull
    EventRunner.ts         # новые действия (setFinalChoice/repaint/playCassette — по F0)
    Conditions.ts          # новые условия (truthAtLeast/finalChoice/cassetteHeard — по F0)
  battle/
    types.ts               # fog, phase, summon, vulnerableRule
    monsterAi.ts           # паттерны damp/keeper/seversky
    BattleEngine.ts        # фазы, призыв, туман, уязвимость
    EnemyScaling.ts        # без изменений (боссовое масштабирование переиспользуется)
    setup.ts, formulas.ts, applyBattle.ts  # новые эффекты предметов (flash_camera_spare, dictaphone_spare)
  scenes/
    JournalScene.ts        # вкладка «Кассеты» + плеер/расшифровка
    EndingScene.ts         # ending_0..ending_5, вариант ending_3
    FinalChoiceScene.ts    # NEW (или секция EndingScene) — финальный выбор
    BattleScene.ts         # туман/фазы/призыв/новые статусы
    ExploreScene.ts        # визуал перекраски, ритм-загадка/проектор (по F0)
    MapScene.ts            # план 22 комнат без тумана
    flow.ts, main.ts       # новые сцены/режимы (если FinalChoice — отдельная сцена)
  ui/
    *Layout.ts             # раскладки новых экранов ×4
content-src/
  maps/*.json              # +13 карт Z4–Z8
  prototype/               # NEW: снимок прототипа (F0)
public/
  content/                 # полная версия (22 комнаты, 17 документов, ending_0..5)
  content/plan.json        # 22 комнаты, туман снят
  i18n/ru.json             # тексты полной версии
  art/**, tilesets/**      # живописные ассеты зон Z4–Z8
  audio/**                 # amb_z4..z8, новые sfx
tools/
  validate-content.ts      # --mode full становится полноценным; снимок прототипа через --root
tests/
  systems/full/*.test.ts, battle/full/*.test.ts, content/full/*.test.ts, fixtures/prototype-content/ (если выбран этот путь)
```

---

## 3. Контракты взаимодействия

### 3.1. Схемы данных (F1; имена полей — проект, финализируется в F0/F1)

| Контракт | Было | Становится (предложение) |
|---|---|---|
| `GameState.finalChoice` | `z.null()` | `z.union([z.string().min(1), z.null()])`, default `null`; допустимые значения — из `FinalConfig`/`FullSpec` |
| `GameState.repaint` | `z.record(z.string(), z.unknown())` | `z.record(z.string(), RepaintStateSchema)`; `RepaintStateSchema` — по `repaintConfig.ts` (слой → состояние/шаг), default `{}` |
| `GameState.timers` | `z.array(z.unknown())` | `z.array(TimerStateSchema)` — только если `doc3` требует таймеров; иначе оставить `unknown[]` и не расширять |
| `NoteSchema.kind` | `'note' \| 'fresco'` | `'note' \| 'fresco' \| 'cassette'`; для кассеты — `audioKey?`, `transcriptKey?`/`bodyKey`, `flagOnHeard?` (напр. `cassette_01_heard`) |
| `EndingSchema.when` | `{ survivors?, min?, max? }` | `{ survivors?, min?, max?, truthMin?, truthMax?, finalChoice?, variantOf?, cassetteHeard?, flags? }` — точный набор в F0; порядок разрешения: `ending_0` при `alive = 0` → условия финала (`truth`/`finalChoice`) → матрица выживших → fallback |
| Вариант `ending_3` | — | Отдельный id (`ending_3_variant`) или поле `variantOf`; условие — флаг/выбор из F0 (02 §9.1 упоминает «вариант `ending_3`») |
| `Condition` | `flag`, `flagNot`, `hasItem`, `groupHasItem`, `heroAlive`, `heroDead`, `groupHasFreeSlot`, `anyOf/allOf/not` | `+ { truthAtLeast: number }`, `+ { finalChoice: string }`, `+ { cassetteHeard: string }` (если не покрывается флагом `cassette_<id>_heard`); рекурсия в `validateGeneric` и `Conditions.ts` |
| `Action` | см. `PLAN.md` §2.6 | `+ { setFinalChoice: { choice: string } }`; `+ { playCassette: string }` (или `openNote` с `kind: 'cassette'`); `+ { repaint: { layer: string; state: string } }` либо через `setFlag`/`incCounter` — решить в F0; ритм-загадка/проектор — действия `{ rhythm: {...} }`/`{ projector: {...} }` по F0 |
| `ItemDef.battleEffect` | `heal`, `flash`, `lockDown`, `dictaphone`, `none` | `flash` + `chancePercent?` (`flash_camera_spare` — 50); `dictaphone` + `studioOnly?: string` (комната `z4_studio`, для `dictaphone_spare` `prayerBonus: 1`) |
| `ItemDef.category` | `unique`, `spare`, `story`, `normal` | без изменений; `crowbar` — `story` (ветка `ev_chandelier_rope` уже есть) |
| `MonsterDef.pattern` | `'basic' \| 'butler'` | `+ 'damp' \| 'keeper' \| 'seversky'`; поля `fog?`, `summon? { monsterId, count: 'aliveMinusOne' }`, `vulnerableAfter?: Condition[]` (`fresco_07` read / `cassette_01_heard`) |
| `Manifest.mode` | `'prototype' \| 'full'` | без изменений; полный контент — `mode: 'full'`, `plan: 'content/plan.json'` |
| `PlanSchema` | 9 комнат + `fog[]` | 22 комнаты, `fog` пуст (или отсутствует); прямоугольники/связи Z4–Z8 из F0 |
| `EncounterDef.kind` | `'scripted' \| 'boss' \| 'random'` | без изменений (боссы Z5/Z7/Z8 — `kind: 'boss'`, `noFlee: true`) |

### 3.2. Боевые контракты (F3)

- **`boss_damp` (Z5):** `boss: true`, `boss`-масштабирование, `noFlee: true`; состояние `fog = true` на старте боя: обычные атаки, `lockpicks`, `restorer_kit` и урон молитвы не проходят; `flash_camera` снимает туман гарантированно, `flash_camera_spare` — с шансом 50% (один вызов RNG), молитва в ход рассеивания не наносит урона; туман не возвращается. Цикл 3 действия: «Сырой ветер» → «Хватка тины» → «Вдох» (телеграф). Награда — `key_tower`.
- **`boss_keeper` (Z7):** `boss`, `kitWeak`, `noFlee`; `restorer_kit` +4 / spare +2; молитва наносит урон и оглушает; `lockpicks` не действует; швы не вводятся (только бонус к урону). Цикл 4 действия: «Глыба штукатурки» → «Сдавить» → «Слои» (телеграф) → «Осесть». Награда — `key_hall_1`.
- **`boss_seversky` (Z8):** `boss`, `noFlee`; 3 фазы: (1) туман (снимается вспышкой/молитвой без урона) → (2) призыв `k = max(0, aliveCount − 1)` `wet_shadow` (масштабируются по `n`, ходят по своим правилам) → (3) открытая фаза (цикл «Взмах кисти» → «Слой краски» → «Пустой холст»). Уязвимость: обычные атаки/молитва наносят урон только при `fresco_07` прочитана ИЛИ `cassette_01_heard`; проверка при инициативе боя и переходе фаз; без условия — «Слои не поддаются». Призыв и фазы — расширение `BattleState` (новые поля в `battle/types.ts`), детерминированный порядок RNG дополняется таблицей в `docs/ARCHITECTURE.md` и тестами побитовой воспроизводимости.
- **Обычные враги:** `wall_crawler` 24/8/3/3 (`kitWeak`, `prayImmune`, «Стелющийся удар»), `garden_scarecrow` 20/8/2/4 (`noFlee`, `prayImmune`, «Мешковина», 1–3 шт. по размеру группы), `knight_mannequin` 36/11/8/2 (броня: `lockpicks` −4, spare −2; `prayImmune`; «Железный заслон»). id и паттерны — рабочие (02 §8.1, §10.2), утверждаются на F3.
- **QTE:** `qte_glass` (Z5, 1500 мс, провал `damage leader 12`, шум вызывает обязательный бой с пугалами), `qte_beam` (Z6, 1200 мс, провал `damage leader 14`). Реализуются данными (`qteSpec`, `ru.json`, `QTE_EXPECTED` в `FullSpec`), `QTEScene` уже data-driven (`windowMs`, `+50%` из настроек).

### 3.3. Контракт валидатора `full` (F8)

- `ValidateOptions.mode: 'prototype' | 'full'`; `tools/validate-content.ts --mode full` (скрипт `validate-content:full`) запускает `validateGeneric` + `validateFull`.
- `FullSpec.ts`: `FULL_ROOMS` (22), `TRUTH_DOCS` (11 из 17), `CASSETTE_IDS`, `FULL_ITEMS` (12 + 9 известных + утверждённые F0), `FULL_MONSTERS` (4 + 3), `FULL_BOSSES` (`boss_butler`, `boss_damp`, `boss_keeper`, `boss_seversky`), `FULL_ENCOUNTERS`, `FULL_QTE` (`qte_glass` 1500/12, `qte_beam` 1200/14), `ENDING_IDS` (`ending_0`..`ending_5` + вариант `ending_3`), `GOAL_FLAGS`, `FULL_PLAN_ROOM_IDS` (22), `ASSETS`.
- `validateFull` (правила, сюжет §8 F5): точные наборы; `truth_count` максимум 11 и порог ≥ 5 достижим; выдача `truth_count` только truth-документам (11 шт.); все `ending_0..ending_5` имеют тест-сейвы и достижимы; двери Z5 и Z7 открываются без отмычек; обвалы Z8 и `coal_chute` (по F0); уязвимость `boss_seversky` достижима двумя путями (`fresco_07` и `cassette_01_heard`); `dictaphone_spare` действует только в `z4_studio`; `qte_glass`/`qte_beam` параметры и обязательный бой после `qte_glass`; `repaint`/ритм-загадка/проектор — по F0.
- `FullValidator.ts`: BFS компонент + фикспойнт по 31 непустому подмножеству живых героев на 22 комнатах; цели — финал достижим, `truth_count >= 5` достижим, обе ветки уязвимости Северского достижимы, все комнаты/документы по реестру; понятные ошибки вида `full BFS: subset [gleb,mark] cannot reach ...`; лимит итераций и `< ~3 с`.
- `validate-content --mode prototype --root <снимок прототипа>` остаётся зелёным (регрессия прототипа).

### 3.4. Контракт UI-слоя (F9)

- `JournalScene`: вкладка «Кассеты (n)» активна в полном контенте (в снимке прототипа — заглушка), список, «Прослушать» → плеер/расшифровка, флаг `cassette_<id>_heard`, `notesFound`.
- `EndingScene`: рендер любой концовки из `endings.json` (заголовок, абзацы, статистика, «В меню»/«Загрузить»); вариант `ending_3` — по контракту F0.
- Финальный выбор: экран/секция с вариантами, доступность выбора по условиям (`truth_count >= 5`, флаги), запись `finalChoice`; `Esc/X` не обходит обязательный выбор.
- `BattleScene`: индикация тумана (`fog`), фаз (`phase`), призванных теней, статуса «Слои не поддаются», реплик боссов; `flash_camera_spare` — шанс 50% в логе.
- `ExploreScene`: визуал перекраски (слои `repaint`), ритм-загадка/проектор — по F0; туман на карте снят.
- `MapScene`: 22 комнаты, все связи, без зоны `east_wing` (если F0 не решит иначе).
- `tutorial.ts`/`ru.json`/`settings.ts`: подсказки новых механик, тексты, доступность — по 03 §5/§8 с расширением на полную версию.
- Все раскладки — ×4 (1920×1080), константы в `*Layout.ts`/`*Config.ts`, без магических литералов.

---

## 4. Объём контента и ассетов полной версии

| Категория | Прототип | Полная версия (цель) | Примечание |
|---|---:|---:|---|
| Комнаты / карты 30×14 | 9 + stub `z4_corridor` | 22 (9 + 13) | реестр Z4–Z8 — `doc3` §5.0, извлечь в F0; известны `z4_corridor`, `z4_studio`, зоны Z5 (сад/оранжерея/беседка), Z6 (башня, подвал/`coal_chute`), Z7 (хранилище), Z8 (парадный зал) |
| Документы | 5 | 17 | 11 записей правды (`truth: 1`), 6 без; кассеты — `cassette_01`, `cassette_02` и др. по F0 |
| Концовки | `ending_0` | `ending_0..ending_5` + вариант `ending_3` | условия — `EndingSchema.when`; тест-сейв на каждую |
| Враги | 4 | 7 | + `wall_crawler`, `garden_scarecrow`, `knight_mannequin` |
| Боссы | `boss_butler` | 4 | + `boss_damp`, `boss_keeper`, `boss_seversky` |
| QTE | 2 | 4 | + `qte_glass` (1500/12), `qte_beam` (1200/14) |
| Предметы | 12 | 12 + 9 = 21 (минимум) | + `flash_camera_spare`, `crowbar`, `dictaphone_spare`, `key_tower`, `cassette_01`, `cassette_02`, `lens_tower`, `key_hall_1`, `key_hall_2`; прочие — F0 |
| События | 43 | оценивается в F0 | ориентир по плотности прототипа — десятки новых событий; фиксируется реестром F0 |
| Механики | — | перекраска (Z6), кассеты/диктофон, финальный выбор, ритм-загадка, проектор, `timers` (если F0 подтвердит) | 01 §0, 02 §0 |
| План усадьбы | 9 комнат + туман | 22 комнаты, туман снят | `plan.json` |

**Ассеты полной версии (живописные, WebP; контракты размеров — как в `план-х16.md`):**
- карты/тайлсеты зон Z4–Z8: расширение `public/tilesets/mansion.webp` или отдельные тайлсеты зон с тем же контрактом `256×256`, `margin`/`spacing` 2 px, той же сеткой; ноль швов (`tests/tools/tilesetSeams.test.ts`);
- 3 новых врага 256×256 и 3 босса 320×320 (`public/art/sprites/*.webp`), с учётом арт-библии 18+;
- документы: 17 записей/фресок (записки 640×800, фрески 1280×720; живописные), кассеты (обложка/плеер — по F0); перекраска — варианты тайлов/фонов Z6; эффекты тумана/призыва;
- звук: эмбиент зон `amb_z4..z8`, SFX новых механик (`sfx_glass`, `sfx_beam`, `sfx_fog`, `sfx_summon`, звук плеера кассет и т. п. — имена в `FullSpec.ASSETS`), `gen:audio` расширяется или новые звуки кладутся вручную;
- память/старт: при росте арта — ленивая загрузка по зонам (см. §2.2), метрика старта < 5 с сохраняется.

---

## 5. Команды сборки, линтинга и тестов (стек без изменений)

Windows PowerShell 5.1: использовать `npm.cmd` (не `npm`), `npx.cmd`.

```powershell
npm.cmd install
npm.cmd run dev                 # Vite, 0.0.0.0:5173
npm.cmd run build               # tsc --noEmit && vite build
npm.cmd run lint                # eslint .
npm.cmd test                    # vitest run (81 файл / 575 тестов на 20.12.2026)
npm.cmd run validate-content    # tsx tools/validate-content.ts --mode prototype
npm.cmd run validate-content:full  # tsx tools/validate-content.ts --mode full (после F8 — полноценный)
npm.cmd run build:maps          # content-src/maps/*.json -> public/maps/*.tmj + src/core/mapIds.ts
npm.cmd run build:tileset       # тайлсет ×16 (margin/spacing 2, lossless WebP)
npm.cmd run gen:audio           # только public/audio/*.wav (14 файлов)
npm.cmd run art:compress        # PNG -> WebP (lossless / --quality для живописи)
npm.cmd run art:ui-sprites      # fallback-апскейлер листов (идемпотентно)
npm.cmd run art:battle-sprites  # fallback-апскейлер врагов/босса (идемпотентно)
npm.cmd run preview             # http://localhost:4173
```

Для снимка прототипа (после F0): `npm.cmd exec -- tsx tools/validate-content.ts --mode prototype --root <путь-к-снимку>`.
Точечные тесты: `npm.cmd exec -- vitest run tests/content/playthrough.test.ts`.

---

## 6. Поэтапный план внедрения

Обозначения: **P** — закрытие прототипа; **F** — полная версия. Приоритет: P0/P1 и F-волны — обязательны; P2/P3 — «хорошо бы». Зависимости указаны по волнам; внутри волны задачи можно вести параллельно, если не пересекаются файлы.

### Этап P — закрытие прототипа (до/параллельно F0)

| Волна | Содержание | Зависимости | Критерии приёмки |
|---|---|---|---|
| **P0** | #64: QA на телефоне и финальный прогон по метрикам `план-х16.md` (память, ориентация, читаемость, время старта < 5 с, ручной чек-лист `docs/CHECKLIST.md` §4), фиксация результата в `docs/CHECKLIST.md` §0, закрытие #64 | нет | Чек-лист §4 пройден на устройстве/браузере; метрики зафиксированы; `build`/`lint`/`test`/`validate-content` зелёные; #64 закрыт |
| **P1** | `thermal_lamp.revealsWeakness`: решение — (а) реализовать подсветку уязвимостей в боевом UI по 02 §1.3 (пассивная подсказка, без изменения урона) или (б) зафиксировать отклонение в `docs/ARCHITECTURE.md`/`README.md` и убрать неиспользуемое поле из схемы/типов; тест на выбранное поведение | нет | Код, типы, контент, документация и тесты согласованы; `test`/`lint`/`validate-content` зелёные |
| **P2** | Хорошо бы: анимация шага героя; hover-состояние строк UI; решения E6 (QTE `blur`/`visibilitychange`, звуковые подписи QTE, строка автосохранения на `PrototypeEndScene`, визуальные пороги); чистка легаси `'atelier'` в `EndingSystem.testSaveSpawn` | нет | Каждый пункт — отдельная небольшая issue; не блокирует F-волны |

### Этап F — полная версия

| Волна | Содержание | Зависимости | Критерии приёмки |
|---|---|---|---|
| **F0. Канон-инвентаризация и ADR** | Извлечь из `doc3`, `doc1`, `doc2` и 01–03 исчерпывающий канон полной версии в `docs/FULL-DESIGN.md`: реестр 22 комнат (id, зоны, связи, события, предметы), 17 документов и 11 записей правды, кассеты, концовки `ending_0..5` и вариант `ending_3`, условия финала и порог `truth_count >= 5`, финальный выбор, перекраска (слои, Z6), ритм-загадка, проектор, `timers`, новые враги/боссы/QTE/предметы, требования F5 (обвалы Z8 и `coal_chute`, двери Z5/Z7 без отмычек). ADR: режим `full` как надмножество, снимок прототипа, совместимость сохранений v2 (или v3), ленивая загрузка ассетов зон. | нет | `docs/FULL-DESIGN.md` содержит таблицы всех сущностей и ссылки на разделы источников; ADR зафиксирован в `PLAN.md`/`docs/ARCHITECTURE.md`; нет неразрешённых id-вопросов, блокирующих F1 |
| **F1. Контракты и схема** | Расширение `src/core/schemas.ts` (§3.1): `NoteSchema` (кассеты), `EndingSchema.when`, `Condition`/`Action`, типизированные `repaint`/`timers`/`finalChoice`, `MonsterDef` (паттерны/туман/призыв/уязвимость), `ItemDef.battleEffect` (`chancePercent`, `studioOnly`). `SaveSystem`: дефолты/миграция для новых полей (без бампа или v3 по F0), тесты загрузки сохранения прототипа. `ContentLoader`/`Manifest`: полный контент-пак и план 22 комнат; снимок прототипа в `content-src/prototype/` (или fixtures) и CLI `--root`. `PrototypeSpec` остаётся для снимка. | F0 | `npm.cmd test` зелёный (новые тесты схем/миграции); `validate-content --mode prototype --root <снимок>` зелёный; типы/константы без магических литералов; ADR реализован |
| **F2. Системы полной версии (правила без Phaser)** | `EndingSystem` — матрица `ending_0..5` и вариант `ending_3`; `FinalChoiceSystem` — выбор и порог `truth_count >= 5`; `CassetteSystem` — кассеты, `cassette_<id>_heard`, `notesFound`, стационарный `dictaphone_spare` (+1 к молитве только в `z4_studio`); `RepaintSystem` — слои/состояния перекраски, детерминизм; `Conditions`/`EventRunner` — новые условия/действия из F1; механики ритм-загадки, проектора и `timers` — если подтверждены F0 (`*Config.ts` + системы + тесты). | F1 | Unit-тесты всех систем; `EndingSystem` покрывает все концовки и приоритет `ending_0`; детерминизм `RepaintSystem`/кассет; `npm.cmd test` зелёный |
| **F3. Боевые расширения** | `battle/types.ts`: `fog`, `phase`, `summon`, `vulnerableRule`; `monsterAi.ts`/`BattleEngine.ts`: паттерны `damp`, `keeper`, `seversky` (3 фазы, призыв `max(0, aliveCount−1)` теней), туман и снятие вспышкой/молитвой; `flash_camera_spare` (50%), `dictaphone_spare` (студия), `knight_mannequin` (броня/отмычки); `qte_glass` и `qte_beam` (данные `qteSpec`, `ru.json`, `FullSpec`); расширенная таблица порядка RNG + тесты детерминизма и симуляции баланса. | F1 (схемы), F2 (`CassetteSystem` для уязвимости) | `tests/battle/full/*` покрывают все паттерны/фазы/туман/призыв/уязвимость/шансы; побитовая воспроизводимость по seed; `npm.cmd test` зелёный |
| **F4. Контент Z4–Z5** | Комнаты Z4 и Z5 по реестру F0 (включая реальный `z4_corridor`, `z4_studio`): `content-src/maps/*.json` + `public/maps/*.tmj`, `rooms.json`, `events.json`, `encounters.json`, `notes.json`, `items.json` (`flash_camera_spare` после `hero_lera_dead`, `crowbar`, `dictaphone_spare`, `key_tower`), тексты `ru.json`; `ev_proto_end` в `z4_corridor` заменён продолжением; Z5: `qte_glass` + обязательный бой с `garden_scarecrow`, `boss_damp`, `key_tower`. | F1–F3, F0 | `build:maps` детерминирован; контент проходит `validateGeneric`; тесты событий/прохождения зон; i18n-ключи на месте |
| **F5. Контент Z6–Z7** | Z6 (башня): `qte_beam`, перекраска, ритм-загадка, код подвала (`lock_cellar`), `coal_chute` — по F0; Z7 (хранилище): `knight_mannequin`, `boss_keeper`, `key_hall_1`, потайная лестница в Z8; документы/кассеты Z6–Z7; тексты. | F4 | Аналогично F4; механики Z6 покрыты тестами систем/событий |
| **F6. Контент Z8 и финал** | Z8 (парадный зал): `fresco_07`, `cassette_01`, `lens_tower`/`key_hall_2` — по F0; `boss_seversky`; финальный выбор; `endings.json` `ending_0..ending_5` + вариант `ending_3`; `test-saves.json` на каждую концовку; `plan.json` 22 комнаты без тумана; все 17 документов и 11 truth. | F5, F2 | Все 22 комнаты и 17 документов в контенте; `truth_count` максимум 11; концовки и тест-сейвы на месте |
| **F7. Ассеты полной версии** | Живописные: тайлсеты/карты зон Z4–Z8 (ноль швов, margin/spacing 2), 3 врага 256×256, 3 босса 320×320, документы/кассеты (17 шт. + обложки), варианты перекраски Z6, эффекты тумана/призыва; звук `amb_z4..z8`, новые SFX; при необходимости — ленивая загрузка по зонам (F1-контракт). | F0 (реестр), F4–F6 — по мере готовности зон | `paintedArt`-тесты размеров и WebP; `validateSpritesheets` зелёный; метрика старта < 5 с; визуальная проверка в браузере/на телефоне |
| **F8. Валидатор `full`** | `FullSpec.ts` и `FullValidator.ts`; `validateFull` в `ContentValidate.ts` (§3.3); CLI `--mode full` по умолчанию для полного контента; негативные тесты мутаций (убрать `flash_camera_spare`/`key_tower`, дверь Z5 с отмычками, уязвимость Северского одним путём, truth-документ без `truth`, неверные окна QTE, отсутствие концовки). | F3–F6 (контент/системы), F1 | `npm.cmd run validate-content:full` — `content ok: 22 rooms, …, 17 notes, …, (mode full)`; все 31 подмножество проходят; негативные мутации ловятся; время < ~3 с |
| **F9. UI полной версии** | `JournalScene` — вкладка «Кассеты» и плеер; `EndingScene` для `ending_0..5` и варианта `ending_3`; экран финального выбора; `BattleScene` — туман/фазы/призыв/«Слои не поддаются»/реплики; `ExploreScene` — перекраска, ритм-загадка/проектор; `MapScene` — 22 комнаты; `tutorial.ts`/`ru.json`/`settings.ts` — подсказки и доступность новых механик; раскладки ×4 и тесты layout. | F2, F3 (правила), контент F4–F6 — по мере готовности | Все новые экраны/состояния в 1920×1080 без обрезки; логика вынесена в чистые функции/контроллеры и покрыта тестами; сцены не меняют `GameState` в обход `Session`; `sceneReuse.test.ts` зелёный |
| **F10. Интеграция, тесты полной версии, документация, QA** | `tests/content/full/playthrough.test.ts` (критический путь 22 комнат, 11 truth, боссы, финал, все концовки); адаптивные ветки (гибель владельцев, замена `flash_camera_spare`, отсутствие отмычек в Z5/Z7, обвалы Z8/`coal_chute`); тест загрузки сохранения прототипа в полной версии; обновление `docs/ARCHITECTURE.md`, `docs/PROTOTYPE.md`, `README.md`, `DESIGN.md`, `docs/CHECKLIST.md`; ручной QA (браузер + телефон) и чек-лист полной версии. | F1–F9 | `build`, `lint`, `test`, `validate-content` (снимок) и `validate-content:full` зелёные; playthrough и адаптивные ветки зелёные; ручной чек-лист пройден; документация актуальна |

### Обязательное vs «хорошо бы»

- **Обязательно:** P0 (#64), P1 (решение по `thermal_lamp.revealsWeakness`), все волны F0–F10 в объёме, достаточном для прохождения полной версии с 22 комнатами, 11 записями правды, концовками `ending_0..5`, перекраской и финальным выбором, и зелёного `validate-content:full`.
- **Хорошо бы (не блокирует):** P2 — анимация шага, hover-состояние UI, решения E6 (звук/`blur` QTE, строка автосейва, визуальные пороги), чистка `'atelier'`; в полной версии — дополнительные полировочные ассеты, звуковые подсказки, расширенная локализация.

---

## 7. Кандидаты в атомарные задачи (для `@planner`)

Формат: `Заголовок` — зависимости.

### Этап P
1. `qa: проверка на телефоне и финальный прогон по метрикам ×16 (#64)` — нет.
2. `fix: синхронизировать thermal_lamp.revealsWeakness с 02 §1.3 (подсветка уязвимостей в бою или фиксация отклонения)` — нет.
3. `polish: анимация шага героя при крупном спрайте` — нет (P2).
4. `polish: hover-состояние строк UI` — нет (P2).
5. `polish: E6 — обработка blur/visibilitychange в QTE, звуковые подписи QTE, строка автосохранения на конце прототипа, визуальные пороги` — нет (P2).
6. `chore: убрать легаси-комнату 'atelier' из EndingSystem.testSaveSpawn` — нет (P3).

### Этап F
7. `docs: канон полной версии — реестр 22 комнат, 17 документов (11 truth), кассеты, концовки, перекраска, ритм-загадка, проектор, timers (docs/FULL-DESIGN.md)` — нет (F0).
8. `docs: ADR режима full — надмножество контента, снимок прототипа, совместимость сохранений v2, ленивая загрузка зон` — нет (F0).
9. `feat(schema): расширить NoteSchema (cassette), EndingSchema.when, Condition/Action, GameState (repaint/timers/finalChoice)` — 7, 8 (F1).
10. `feat(schema): расширить MonsterDef (damp/keeper/seversky, fog, summon, vulnerableAfter) и ItemDef.battleEffect (chancePercent, studioOnly)` — 7, 8 (F1).
11. `feat(save): дефолты и миграция новых полей GameState, тест загрузки сохранения прототипа` — 9 (F1).
12. `feat(content): снимок прототипа Z1–Z3 и CLI validate-content --root для регрессии prototype` — 8 (F1).
13. `feat(systems): EndingSystem — матрица ending_0..ending_5 и вариант ending_3` — 9, 11 (F2).
14. `feat(systems): FinalChoiceSystem — финальный выбор и порог truth_count >= 5` — 9, 11 (F2).
15. `feat(systems): CassetteSystem — прослушивание кассет, cassette_<id>_heard, dictaphone_spare в z4_studio` — 9, 11 (F2).
16. `feat(systems): RepaintSystem — перекраска Z6, детерминизм, конфиг слоёв` — 9, 11 (F2).
17. `feat(systems): ритм-загадка — контракт, конфиг и правила` — 7, 9 (F2, если F0 подтвердит).
18. `feat(systems): проектор — контракт, конфиг и правила` — 7, 9 (F2, если F0 подтвердит).
19. `feat(systems): таймеры timers — контракт и правила` — 7, 9 (F2, если F0 подтвердит).
20. `feat(battle): паттерн boss_damp — туман, снятие вспышкой/молитвой, цикл 3 действий` — 10, 11 (F3).
21. `feat(battle): паттерн boss_keeper и враг knight_mannequin (броня/отмычки)` — 10, 11 (F3).
22. `feat(battle): паттерн boss_seversky — 3 фазы, призыв теней, уязвимость fresco_07/cassette_01_heard` — 10, 11, 15 (F3).
23. `feat(battle): враги wall_crawler, garden_scarecrow; предметы flash_camera_spare (50%), dictaphone_spare (студия)` — 10, 11 (F3).
24. `feat(qte): qte_glass (1500 мс/12 HP) и qte_beam (1200 мс/14 HP) — данные, тексты, FullSpec` — 9 (F3).
25. `test(battle): порядок RNG новых паттернов, детерминизм по seed, симуляции баланса боссов Z5/Z7/Z8` — 20–23 (F3).
26. `content(z4): реальные комнаты Z4 (включая z4_corridor, z4_studio), карты, события, встречи, тексты; снятие ev_proto_end` — 11, 12, 13–15 (F4).
27. `content(z5): комнаты Z5, qte_glass + бой с пугалами, boss_damp, key_tower, документы Z5` — 20, 24, 26 (F4).
28. `content(z6): комнаты Z6 (башня), qte_beam, перекраска, ритм-загадка, код подвала/coal_chute, документы Z6` — 16, 17, 19, 24, 27 (F5).
29. `content(z7): комнаты Z7 (хранилище), boss_keeper, knight_mannequin, key_hall_1, документы/кассеты Z7` — 21, 28 (F5).
30. `content(z8): парадный зал Z8, fresco_07, cassette_01, lens_tower/key_hall_2, boss_seversky, финальный выбор, ending_0..5 + тест-сейвы, plan 22 комнаты` — 13, 14, 22, 29 (F6).
31. `art(z4–z5): живописные тайлсеты/карты Z4–Z5, новые враги, фон/эффекты, документы Z4–Z5, звук amb_z4/z5` — 7, 26, 27 (F7).
32. `art(z6–z8): живописные тайлсеты/карты Z6–Z8, boss_keeper/boss_seversky/damp, перекраска-варианты, документы/кассеты, звук amb_z6..z8 и SFX` — 7, 28–30 (F7).
33. `feat(validate): FullSpec.ts и validateFull (правила полной версии по §3.3)` — 12, 26–30 (F8).
34. `feat(validate): FullValidator — BFS/фикспойнт 31 подмножества на 22 комнатах (финал, truth >= 5, обе ветки уязвимости)` — 33 (F8).
35. `test(validate): негативные мутации full-валидатора` — 33, 34 (F8).
36. `feat(ui): JournalScene — вкладка «Кассеты» и плеер/расшифровка` — 9, 15, 30 (F9).
37. `feat(ui): EndingScene — ending_0..5 и вариант ending_3; экран финального выбора` — 13, 14, 30 (F9).
38. `feat(ui): BattleScene — туман, фазы, призыв, «Слои не поддаются», flash_camera_spare 50%` — 20–23 (F9).
39. `feat(ui): ExploreScene/MapScene — визуал перекраски, ритм-загадка/проектор, план 22 комнат без тумана` — 16–18, 30 (F9).
40. `feat(ui): подсказки, tutorial.ts, settings и доступность новых механик полной версии` — 30, 36–39 (F9).
41. `test(content): playthrough полной версии (22 комнаты, 11 truth, боссы, финал) и адаптивные ветки` — 30, 33, 36–40 (F10).
42. `test(save): совместимость сохранения прототипа в полной сборке` — 11, 30 (F10).
43. `docs: обновить ARCHITECTURE, PROTOTYPE, README, DESIGN, CHECKLIST под полную версию` — 41 (F10).
44. `qa: ручной прогон полной версии в браузере и на телефоне, чек-лист` — 31, 32, 41, 43 (F10).

---

## 8. Риски и меры

| Риск | Влияние | Мера |
|---|---|---|
| Канон `doc3`/`doc1` не извлечён (файлы `.docx` бинарные, в этом аудите не распакованы) | Контент может разойтись с сюжетом; id нельзя придумывать | F0 до F1: полный реестр в `docs/FULL-DESIGN.md` со ссылками на разделы; задачи F4–F6 не стартуют без F0 |
| Объём полной версии: 22 комнаты (×2,4 к прототипу) + 13 карт + новые боссы/ассеты | Сроки и стоимость; арт — самый дорогой блок | Волны по зонам Z4→Z5→Z6→Z7→Z8; код F1–F3 параллельно; арт F7 инкрементально по зонам; приоритет обязательного минимума (все 22 комнаты, 11 truth, концовки, перекраска, финал) |
| Совместимость сохранений v2 | Потеря прогресса игроков прототипа; поломка strict-схем | Обратимо совместимое расширение с дефолтами; тест загрузки сейва прототипа; бамп до v3 и миграция — только при несовместимости |
| Снимок прототипа расходится с активным контентом | Регрессии прототипа незаметны | `validate-content --mode prototype --root <снимок>` + `PrototypeSpec`/`PrototypeValidator` в прогонах; снимок не редактируется под полную версию |
| `validate-content:full` и BFS 31 подмножества × 22 комнаты | Долгий прогон, ложные тупики из-за новых условий | Фикспойнт с лимитом итераций; обе ветки уязвимости Северского и двери Z5/Z7 без отмычек — явные правила `FullValidator`; негативные тесты; бюджет < ~3 с |
| `BattleEngine`: фазы, призыв, туман, условная уязвимость | Сложнейшее изменение; риск сломать детерминизм и существующие бои | Новые поля `BattleState` без изменения старых паттернов; расширенная таблица RNG 02 §5.10 + тесты воспроизводимости; симуляции баланса как для `boss_butler` |
| Рост видеопамяти и времени старта (WebP ×2+ ассетов) | Метрика старта < 5 с и мобильная память | Ленивая загрузка по зонам (F1/F7), прогресс-бар `BootScene`, замеры на #64 и в F10 |
| Стиль и рейтинг 18+ новых ассетов/текстов | Расхождение с арт-библией; правовые риски | Живописный стиль и палитра 16 + 3 цвета крови; `validateGeneric` (запрещённые слова, i18n); ручная визуальная проверка |
| Магические литералы в новых сценах/системах | Нарушение `PLAN.md` §1.1 п. 8 | Все новые значения — в `*Config.ts`/`*Layout.ts`/`constants.ts`/JSON с комментарием о происхождении; ревью каждой задачи |
| Открытые вопросы 02 §10.2 (F3–F5) и E6 | Неопределённость контрактов | Зафиксировать решения в F0/F3/F4 отдельными пунктами `docs/FULL-DESIGN.md`; до фиксации — рабочие варианты 02 §8 с пометкой «рабочее» |

---

## 9. Открытые вопросы к пользователю

1. **Извлечение канона полной версии.** Подтвердить, что `doc3`/`doc1`/`doc2` — источники, из которых F0 должен собрать `docs/FULL-DESIGN.md` (22 комнаты, 17 документов/11 truth, концовки, механики). Нужно ли приложить уже извлечённый текст `.docx` (например, в Markdown рядом с 01–03) для ускорения F0?
2. **Контент-пак полной версии.** Устраивает ли схема «`public/content/` = полная версия (надмножество), снимок прототипа — в `content-src/prototype/`/fixtures»? Или предпочтительно держать прототип в `public/` до готовности полной версии и вести полную версию отдельным каталогом?
3. **Приоритет старта.** Сначала закрыть P0 (#64) и P1, затем F0 — или запускать F0 параллельно с QA прототипа?
4. **`thermal_lamp.revealsWeakness`.** Реализовать подсветку уязвимостей в бою (02 §1.3) или зафиксировать отклонение и убрать поле?
5. **Анимация шага (P2).** Делать ли отдельные кадры шага (5 героев × 4 направления × 2–4 кадра, живописный арт) или оставить один кадр на направление?
6. **Арт полной версии (F7).** Кто/как производит живописные ассеты новых зон (ручная живопись, генерация с ретушью, апскейл-пайплайн)? От этого зависит оценка сроков F4–F7 и объёма поставок по зонам.
7. **Совместимость сохранений.** Достаточно ли обратно совместимого расширения `schemaVersion: 2` (сохранения прототипа читаются в полной версии), или нужен явный `schemaVersion: 3` с миграцией?
8. **E6 (P2).** Нужны ли решения по звуковым подписям QTE, поведению при `blur`/`visibilitychange` в QTE, строке автосохранения на `PrototypeEndScene` и визуальным порогам до старта полной версии — или отложить до F9/F10?

---

## 10. Критерии готовности полной версии (Definition of Done)

- 22 комнаты (9 Z1–Z3 без изменений поведения + 13 Z4–Z8), 10 существующих карт и 13 новых 30×14, `plan.json` на 22 комнаты без тумана.
- 17 документов, из них 11 записей правды; `truth_count` 0..11, порог ≥ 5 достижим; кассеты и `cassette_01_heard`; `notesFound` включает все типы.
- Концовки `ending_0..ending_5` + вариант `ending_3`, финальный выбор, тест-сейвы на каждую концовку; `ending_0` по-прежнему при `alive = 0` до матрицы.
- `boss_butler`, `boss_damp`, `boss_keeper`, `boss_seversky` (3 фазы, обе ветки уязвимости), враги `wall_crawler`, `garden_scarecrow`, `knight_mannequin`; QTE `qte_glass`/`qte_beam`; предметы полной версии (`flash_camera_spare`, `crowbar`, `dictaphone_spare`, сюжетные ключи/кассеты/линза).
- Перекраска (Z6), ритм-загадка, проектор, `timers` — в объёме, подтверждённом F0.
- `validate-content --mode prototype --root <снимок>` и `validate-content:full` зелёные; BFS 31 подмножества на 22 комнатах проходит; негативные мутации ловятся.
- Сохранение прототипа загружается в полной версии; новые сейвы проходят миграцию/нормализацию.
- Живописный арт всех зон и звук; метрика старта < 5 с; ручной QA (браузер + телефон) пройден.
- `npm.cmd run build`, `lint`, `test` зелёные; `docs/ARCHITECTURE.md`, `docs/PROTOTYPE.md`, `README.md`, `DESIGN.md`, `docs/CHECKLIST.md`, `PLAN.md`/`docs/PLAN-NEXT.md` актуальны.
