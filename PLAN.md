# PLAN.md — архитектурный план прототипа Z1–Z3 «Последняя фреска»

**Статус:** завершённый исторический план волн W1–W7 прототипа Z1–Z3. Волны влиты и закрыты. Актуальные источники правды по текущей реализации: [`план-х16.md`](план-х16.md) (ход выполнения ×16 на `main` @ `bc4b2f8`) и [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). **Следующий этап (редакция 5 от 30.12.2026, `main` @ `290fca5`):** закрытие прототипа (P0–P2) и переход к полной версии (F0–F10) — [`docs/PLAN-NEXT.md`](docs/PLAN-NEXT.md) и §10 ниже; P1, P1b, P2 и F0–F10 выполнены; остаток — T1–T7 (#127–#133, ожидают декомпозиции и разметки `ready`) и ручные #64/#121. Геометрия 480×270, `pixelArt: true` и скрипт `gen:assets` в этом файле относятся к волнам W1–W7; текущие холст 1920×1080, `pixelArt: false` и `gen:audio` описаны в указанных источниках.
**Редакция плана:** правка от 16.12.2026 (UTC+5) к `main` @ `a5ee46d` (`a5ee46dfda56…`, fast-forward после влития #27). Как отмечены правки: старая формулировка ~~зачёркнута~~ → рядом новая (источник). Сводка — в «Журнале редакций» ниже, решения по расхождениям — в §8.2. 19.12.2026: добавлено требование об именованных константах и конфигах (§1.1 п. 8, §1.3), обязательное также для плана ×16 и задач #42–#54. 20.12.2026: документ зафиксирован как исторический план W1–W7; статусы закрытых issues (#18, #28, #31, #33, #34, #41, #55) и снятых вопросов В.1/В.2 обновлены по аудиту Архитектора на `main` @ `bc4b2f8`. 27.12.2026: сверка на `main` @ `339a288` — P1, P1b и F0–F5 выполнены (F5 — PR #126, `4ef52d0`), следующая волна F6 (#107); решения 26.12.2026 (T1–T7 (#127–#133) отдельными тикетами, F11 после релиза, P2 остаётся в P2) — §10 и `docs/PLAN-NEXT.md`. 30.12.2026: сверка на `main` @ `290fca5` — P2 и F6–F10 выполнены, остаток T1–T7 (#127–#133) и ручные #64/#121.
**UI Required: yes** — богатый UI-слой прототипа (17 сцен, HUD, модальные экраны, QTE) и дизайн-канон [`DESIGN.md`](DESIGN.md).
**Источники истины:**
- `01 — Прототип Z1–Z3 (комнаты, события, тексты).md` — контент, комнаты, события, флаги, тексты. **Редакция:** 1.0 от 15.12.2026 (Drive `Grok/game`, файл изменён 15.12.2026 15:03 UTC+5; ~~номер редакции присвоен в плане, в самом файле его нет~~ → версия указана в самом файле: «Версия: 1.0 от 15.12.2026»).
- `02 — Группы, управление и боевые паттерны.md` — правила состояния, групп, встреч, боя, QTE (канон механик). **Редакция:** 1.0 от 15.12.2026 (изменён 15.12.2026 15:10 UTC+5).
- `03 — Обучение и UI-экраны прототипа.md` — экраны, HUD, микрокопия, обучение, доступность. **Редакция:** 1.0 от 15.12.2026 (изменён 15.12.2026 15:56 UTC+5).
- `Последняя фреска — арт-библия (18+).docx` (в 02/03 — `doc1`) — стиль, палитра 16 + 3 цвета крови, смерть и кровь 18+, чек-лист ассетов прототипа, звук. **Редакция:** новая .docx от 15.12.2026 (на Drive загружена 16.12.2026 16:23 UTC+5).
- `Последняя фреска — архитектура прототипа.docx` (`doc2`) — сцены, модули, боевой баланс, экраны боя/QTE/сохранения/концовки, ограничения GitHub Pages, валидатор `prototype`/`full`. **Редакция:** новая .docx от 15.12.2026.
- `Последняя фреска — сюжет и прохождение.docx` (`doc3`) — сюжет (2005 год), реестр 22 комнат (§5.0), записи правды (`truth_count`, 11 записей), концовки, ADR проходимости, меры против правовых рисков. **Редакция:** новая .docx от 15.12.2026.
- **Устаревшие, не ссылаться:** прежние Google Docs арт-библии, архитектуры и сюжета в `Grok/game/archive`. `Sweet Home (1989) — сюжет оригинала и заметки для сценария` — справочный материал, не канон.
- **Расшифровка ссылок `doc1`/`doc2`/`doc3` в 02 и 03 (сверено по тексту):** `doc1` = арт-библия (03 §2: «холст 480×270 и нижние ~3 тайла под HUD/диалог из `doc1`», порог низкого HP 30%, целочисленный масштаб); `doc2` = архитектура (02 §0: «в `doc2` пример события `ev_chandelier` содержит `windowMs: 800`»); `doc3` = сюжет (03, таблица источников: конец прототипа/`ending_0`, границы 18+).
- Текущий репозиторий: Phaser 3.87 + TypeScript 5.7 + Vite 6 + Zod 3.24 + Vitest 3 + ESLint 9 (Node >= 22).
- [`DESIGN.md`](DESIGN.md) — базовый дизайн-канон прототипа (фактическое состояние `main` @ `bc4b2f8`: токены, 17 сцен/состояния, a11y/настройки, раздел not planned #31/#33/#41; #32 реализован отдельно). Ниже по приоритету, чем документы 01–03 и арт-библия; значения не дублируются — берутся из `src/ui/theme.ts`, `src/core/constants.ts`, `src/ui/*Layout.ts`. В редакции #74 не учитывался.

При расхождении документов действует приоритет: `01` (сюжет/тексты) → `02` (механики) → `03` (UI), как зафиксировано в самих документах. Новые .docx (`doc1`–`doc3`) — исходные документы, из которых выведены 01–03; где 01–03 явно уточняют иллюстративный пример `doc2`, действуют 01–03 (02 §0).

## Журнал редакций

| Дата | Что изменилось | Источник | Раздел плана |
|---|---|---|---|
| 16.12.2026 | Указаны редакции 01–03 и новых .docx, архив помечен устаревшим, расшифрованы `doc1`/`doc2`/`doc3`; база правки — `main` @ `3d677c8` | Drive `Grok/game`; 02 §0; 03 §2 | Шапка |
| 16.12.2026 | Статус (шапка, §0.2) сверён с кодом и Issues (на момент правки): влиты #4, #10–#17, #19–#24, #30; открыты #18, #27, #28 | `git log origin/main`, `gh issue list` | §0.2 |
| 16.12.2026 | Перекраска (`repaint`) явно отнесена к полной версии | 01 §0; арт-библия §3 | §2.2 |
| 16.12.2026 | `lockDown`: «на 2 раунда» → «до конца следующего раунда» | 02 §1.3 | §2.4 |
| 16.12.2026 | Условие `ev_galoshes_pickup` без двойного отрицания | 01 §7.1; `events.json` | §2.6 |
| 16.12.2026 | `items.json`: 13 → 12 позиций | 01 §7.2, 02 §1.3; `items.json` | §3.1 |
| 16.12.2026 | Канон полной игры — 22 комнаты; прототип по-прежнему 9 + stub | сюжет §5.0; архитектура (вводная) | §3.2 |
| 16.12.2026 | 2005 год, 11 записей правды, двери Z5/Z7 без отмычек | сюжет §1, §2, §3, §8 | §3.4 |
| 16.12.2026 | Палитра 16 + 3, кровь и гибель 18+, утверждённый концепт героев, звук | арт-библия §1.1, §3, §5, §8, §9 | §3.5 |
| 16.12.2026 | Режим `full` валидатора — полная версия | архитектура «Валидатор контента»; сюжет §8 (F5) | §4.1 |
| 16.12.2026 | BFS: уточнена роль `untilFlag` (было: «компоненты статичны относительно флагов» при блокировке по флагу) | `src/systems/PrototypeValidator.ts` | §4.3 |
| 16.12.2026 | Портрет 48×48 в диалоге — открытый вопрос | 03 §4.2, §2.4 | §5.2, §8.2 |
| 16.12.2026 | Таблицы расхождений: план ↔ документы, внутри документов, открытые вопросы | 01, 02, 03, новые .docx | §8.2 |
| 16.12.2026 | Правки по ревью Архитектора: устаревший статус в §1.2, §2.1, §3.5, §4.1, §7 (W1, W2, W4, W5); портреты — 15 штук (5 × 3 выражения); версия 1.0 указана в самих 01–03; уточнён режим `full`; ссылки на открытые issues #31–#35 | Ревью Архитектора; `main` @ `3d677c8`; арт-библия §8; 03 §2.4; `ContentValidate.ts` | Шапка, §0.2, §1.2, §2.1, §3.5, §4.1, §7, §8.2 |
| 16.12.2026 | Правки по ревью правок: #27 влит и закрыт (`a5ee46d`), заведены #36–#40 (W6/W7); в §1.2 `items.json` — 12 позиций; актуализированы скрипты `validate-content`/`validate-content:full`, остаток `PlanSchema` (#35), статусы W1/W5–W7, `HINT_IDS` | Ревью правок; `main` @ `a5ee46d`; Issues #27, #28, #31–#40; `package.json`; `PrototypeSpec.ts` | Шапка, §0.2, §1.2, §3.1, §3.5, §4.1, §4.2, §6, §7, §8.2 |
| 19.12.2026 | Зафиксировано архитектурное требование: все размеры, координаты, отступы, тайминги, цвета, идентификаторы, ключи и строковые литералы-метки хранить в именованных константах/конфигах с комментарием о происхождении; запрет магических литералов в сценах/системах; масштабирование ×16 и вынос координат (#42–#54) — только через константы/конфиги | Требование пользователя; `план-х16.md`; задачи #42–#54 | §1.1 (п. 8), §1.3 |
| 20.12.2026 | Документ зафиксирован как завершённый исторический план W1–W7; актуальные источники — `план-х16.md` и `docs/ARCHITECTURE.md`. Закрыты статусы #18, #28, #31, #33, #34, #41, #55; В.1 и В.2 сняты из‑за перехода на ×16 и живописный стиль; в блоках статуса помечены устаревшими `gen:assets`, `pixelArt: true` и 480×270 | Аудит Архитектора; `main` @ `bc4b2f8` | Шапка, §0.2, §8.2 |
| 20.12.2026 | Учтён `DESIGN.md` — базовый дизайн-канон прототипа по факту `main` @ `bc4b2f8` (токены, 17 сцен/состояния, a11y/настройки, раздел not planned #31/#32/#33/#41): в шапке добавлены `UI Required: yes` и строка в источниках истины (ниже 01–03 и арт-библии), ссылка в §1.3 | `DESIGN.md`; `src/ui/theme.ts`; `src/core/constants.ts`; `src/ui/settings.ts` | Шапка, Журнал редакций, §1.3 |
| 20.12.2026 | Закрыт #35 (остаток W5): `PlanSchema`, загрузка `content/plan.json` в `ContentLoader` (`ContentDB.plan`) и проверки плана в валидаторе (`ContentValidate` + `PrototypeSpec`) | #35; `src/core/schemas.ts`; `src/core/ContentLoader.ts`; `src/systems/PrototypeSpec.ts`; `src/systems/ContentValidate.ts` | §0.2, §1.2, §3.1, §4.1, §7, §8.2 |
| 20.12.2026 | Закрыт #32: гибель героя 5–6 кадров (6×90 мс), трупы `hero_<id>_corpse` 384×256, декали крови 256×256, `state.deaths`, загрузка в `BootScene`, отрисовка в `ExploreScene`, серый портрет с трещиной в `BattleScene` | #32; `src/core/deathConfig.ts`; `src/systems/DeathSystem.ts`; `src/core/schemas.ts`; `src/systems/PartySystem.ts`; `src/scenes/ExploreScene.ts`; `src/scenes/BattleScene.ts` | §0.2, §2.2, §2.3, §3.5, §7, §8.2 |
| 20.12.2026 | Добавлен раздел «Следующий этап» (§10): аудит `main` @ `8de71af`, закрытие прототипа (P0–P2: #64, `thermal_lamp.revealsWeakness`, P2-полировка) и план полной версии (F0–F10: канон-инвентаризация, контракты, системы, бой, контент Z4–Z8, ассеты, валидатор `full`, UI, интеграция) — вынесен в [`docs/PLAN-NEXT.md`](docs/PLAN-NEXT.md) | Аудит Архитектора 20.12.2026; `main` @ `8de71af`; `docs/CHECKLIST.md` §1; `docs/ARCHITECTURE.md`; `план-х16.md`; 01–03 | §10, шапка, Журнал редакций |
| 20.12.2026 | Зафиксированы решения пользователя по вопросам `docs/PLAN-NEXT.md` §9 (редакция 3): старт P1 ∥ P1b ∥ F0, #64 — ручная задача; `revealsWeakness` реализуем (пассивная подсветка уязвимостей в боевом UI, без изменения урона); `public/content/` = полная версия (`mode: "full"`), снимок прототипа — `content-src/prototype/`, `validate-content --mode prototype --root content-src/prototype`; сохранения `schemaVersion: 3` + `MIGRATIONS[2→3]`, `ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2`; новая задача P1b — камера `ExploreScene`: `CAMERA_ZOOM_BASE = 0.6`, зум колесом мыши `[0.6, CAMERA_ZOOM_MAX = 2]`, шаг/сглаживание/clamp, вертикальное смещение фокуса, только режим `explore`; анимация шага, арт F7, E6 отложены (не блокируют старт) | Ответы и требования пользователя 20.12.2026 | §10, Журнал редакций; `docs/PLAN-NEXT.md` §1.2, §2.2, §3.1, §3.5, §6–§10 |
| 24.12.2026 | ADR режима `full` вынесен в [`docs/ADR-full-mode.md`](docs/ADR-full-mode.md) и зафиксирован в §10 (подраздел «ADR режима `full` (F0, #81)») и `docs/ARCHITECTURE.md` (раздел «ADR: режим `full` и контент-пак»): `public/content/` = полная версия (надмножество, `mode: "full"`, id Z1–Z3 сохраняются, конец прототипа решает контент); снимок прототипа `content-src/prototype/` + регрессия `validate-content --mode prototype --root content-src/prototype`; сохранения `schemaVersion: 3` + `MIGRATIONS[2→3]` (цепочка v0/v1→v2→v3, ключи `game.save.v2.*` сохраняются, даунгрейд не поддерживается), `CONTENT_SCHEMA_VERSION = 2` для манифеста, тест сейва прототипа v2→v3; ленивая загрузка ассетов по зонам (по замерам). Код/контент не менялись | #81; `docs/PLAN-NEXT.md` §2.2, §3.1, §9.1 п. 3–4; `docs/ADR-full-mode.md` | §10, Журнал редакций; `docs/ARCHITECTURE.md` |
| 26–27.12.2026 | Редакция 4: сверка на `main` @ `339a288` — **P1 (#78, `7ff6c0a`), P1b (#79, `b29b42d`) и F0–F5 выполнены**; F5 (#105, #106) — целиком по прежнему плану (PR #126, `4ef52d0`), без обновлений 26.12.2026. Следующая волна — **F6 (#107)**; **#108** (арт Z4–Z5) разблокирована. Зафиксированы решения 26.12.2026 (`docs/PLAN-NEXT.md` §9.3): голоса ролей (T1–T3), эпилоги пятерых (T4), «карта врёт» (T5), субтитры звука (T6), визуальная дорожка ритм-загадки (T7) — отдельными тикетами **T1–T7** (#127–#133) вне объёма #105–#121; recap «Ранее…», «ошибки учат», «один на один», эхо 2004-й — после релиза (F11.1–F11.4); QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2; канон в F5–F10 не расширяется. Обновлены шапка, журнал, §10 | Вчерашний план 26.12.2026; решения пользователя; `git log`; прогоны 27.12.2026 (`test` 101/690, `lint`, `build`, `validate-content`, `validate-content:full`) | Шапка, Журнал редакций, §10 |
| 30.12.2026 | Редакция 5: сверка на `main` @ `290fca5` — **F6 (#107, PR #134, `9308342`), F7 (#108–#109, PR #135, `0be6bb4`), F8 (#110–#112, `ac3589a`), F9 (#113–#117, PR #136, `c235767`), F10 (#118–#120, PR #137, `6e8b63a`) и P2 (#82–#85, PR #138, `ac1ec45`) выполнены**. Остаток: T1–T7 (#127–#133) — отдельные тикеты по решению 26.12.2026, ни один не размечен `ready` (декомпозиция под волну не выполнялась); ручные задачи #64 (финальный прогон ×16) и #121 (ручной прогон браузер/телефон) — за пользователем. Источник истины по ходу выполнения — `docs/PLAN-NEXT.md` | `git log`; `gh issue list`/`gh issue view`; `docs/PLAN-NEXT.md` | Шапка, Журнал редакций, §10 |

---

## 0. Исходное состояние репозитория и суть изменения (историческое состояние на старте работ)

> Раздел фиксирует состояние репозитория **до начала работ** (исходный вертикальный срез другой игры-заготовки). Итог волн W1–W7 — в §0.2. Текущая реализация ×16 — в [`план-х16.md`](план-х16.md) и [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

На старте работ в репозитории — рабочий вертикальный срез **другой** игры-заготовки: герои `lev/asya/nina/gleb/mira`, предметы `lighter/camera/lockpick/vacuum/bandage`, монстры `soot/shard/draft/walled`, 5 карт 24×16 (`hall/corridor/gallery/study/atelier`), экран 480×320, бой с `fresco_truth_seen`, концовки `ending_five/some/one/none`.

Задача Z1–Z3 — **новый прототип первого акта** в том же стеке и по той же архитектурной идее (правила в TypeScript без Phaser, сцены рисуют и пробрасывают ввод, `Session` — единственная точка встречи правил и сцен). Содержимое вертикального среза заменяется целиком; переиспользуется каркас движка и часть систем.

### 0.1. Что переиспользуется, расширяется, заменяется и удаляется

| Категория | Компоненты |
|---|---|
| **Переиспользуется как есть (с адаптацией имён/констант)** | Стек сборки и проверок (`package.json`, Vite, ESLint, Vitest, tsx, `tools/validate-content.ts` как CLI-каркас); `src/core/Rng.ts` (mulberry32, `rngState` в сохранении); `src/core/EventBus.ts`; `src/core/i18n.ts`; `src/core/dir.ts`; `src/core/state.ts` (хелперы состояния); `src/core/roomRuntime.ts` (слои `walls`/`objects`, `untilFlag`, спавны); `src/ui/widgets.ts` (`DrawList`, `panel`, `bar`, `menuDir`), `src/ui/InputAdapter.ts` (расширяется раскладкой), `src/ui/registry.ts`; базовые сцены `BootScene → TitleScene → ExploreScene → …` и их разделение; `Session` как владелец `GameState`; `DrawList`-подход к перерисовке UI. |
| **Переиспользуется с переработкой** | `src/core/schemas.ts` (GameState v2, новые Action/Condition, Item/Monster/Encounter/Room/Note/Manifest); `src/systems/GameFactory.ts` (новые группы `group_a/group_b`, стартовые слоты, `storyBag`, `counters`); `src/systems/SaveSystem.ts` (схема v2, ключи `game.save.v2.*`, миграция v1→v2); `src/systems/PartySystem.ts` (фиксированные id групп, `transferHero`, правила split/merge, `killHero` с `hero_<id>_dead`, `GroupWipe`/`onBecomeActive`); `src/systems/InventorySystem.ts` (`storyBag`, `hasItem` scope, подбор с пола, категории предметов, выпадение при гибели); `src/systems/EventRunner.ts` (новые действия/условия, `longAction`, `if`, `runEvent`, прерывание события при `GroupWipe`); `src/systems/EncounterSystem.ts` (`counters.encounter_cooldown`, условия комнаты, виртуальные шаги, выбор случайной встречи из `encounters.json`); `src/systems/MovementSystem.ts` (переходы по взаимодействию с дверью, приоритет пола/объекта, без авто-подбора на шаге); `src/systems/EndingSystem.ts` (`ending_0` при `alive = 0` + fallback); `src/systems/ContentValidate.ts` (полная переработка проверок + `prototype`-режим и BFS-валидатор 31 подмножества); `src/battle/*` (формулы, масштабирование, статусы, паттерн `boss_butler`, `noFlee`, `encounterId`); `src/scenes/*` (разрешение 480×270, новые экраны/режимы); `src/ui/theme.ts`, `src/ui/touchControls.ts`, `src/ui/audio.ts`, `src/ui/debugPanel.ts`; `tools/gen-assets.mjs` (разделяется на генератор карт и генератор арта/звука). |
| **Заменяется целиком (контент/ассеты)** | `public/content/{manifest,heroes,items,rooms,events,monsters,encounters,notes,endings,test-saves}.json`; `public/i18n/ru.json`; все карты `public/maps/*.tmj`; спрайты героев/портреты/иконки/монстры/фрески/записки; аудио-набор (расширяется под `amb_z1..z3`, `sfx_camera` и т. п.). |
| **Удаляется / заменяется механика** | Герои и предметы старого среза (`lev/asya/nina/mira`, `lighter/camera/lockpick/vacuum/bandage`, `medkit` с зарядами); монстры `soot/shard/draft/walled`; флаги `intro_seen`, `hall_door_open`, `study_door_open`, `hall_glass_cleared`, `fresco_truth_seen`, `boss_defeated`; старые концовки `ending_five/some/one/none`; старый «отход» босса без фрески; старые формулы урона/побега/молитвы; старый `ItemBattle` как единственный способ описать предмет; старый `floorItems` как плоский массив; автоматический подбор предмета шагом; переход по `exit` шагом на клетку; проверка «выход не в стене» (двери теперь в стенах); `markIntroSeen()`/`intro_seen`; старые карты 24×16 и смещение `MAP_OX=48`; старые `ending_*`-тесты. |

> Всё, что не перечислено как заменяемое, считается переиспользуемым каркасом; при конфликте имён приоритет у документов `01`/`02`/`03`.

### 0.2. Статус реализации (исторический итог волн W1–W7; сверка 20.12.2026, `main` @ `bc4b2f8`)

Этот раздел фиксирует завершение исторического плана W1–W7. Текущие холст 1920×1080, мир ×16, WebP-ассеты и оставшиеся арт/QA-задачи описаны в [`план-х16.md`](план-х16.md) и [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Упоминания 480×270, `pixelArt: true` и `gen:assets` ниже по файлу относятся к контракту волн W1–W7.

**Влито и закрыто (W1–W7):**
- **W1:** #1 (стек/CLI), #2 (core-каркас), #5 (константы карт 30×14, `MAP_OX=0`, реэкспорт геометрии в `ui/theme.ts`, удаление старых карт 24×16), #6 (`schemas.ts`: `GameState` v2 и контракты, `systems/Conditions.ts`), #8 (`SaveSystem` v2), #9 (`GameFactory`).
- **Смежные/подготовительные:** #7 (разделение генераторов: `tools/build-maps.mjs` + `tools/gen-assets.mjs` + `tools/lib/{maps,image,hash,audio}.mjs`; позднее звук отделён в `gen:audio`, #47), #13 (`EncounterSystem` v2, часть W2), #3 (UI-каркас и `Session`, каркас W6), баг-фиксы #25, #26.
- **W2–W5:** #10 (`PartySystem`), #11 (`InventorySystem`), #12 (`EventRunner`), #14 (`MovementSystem`), #15 (`EndingSystem`); W3 — #16 (бой v2); W4 — #20 (контент, включая `plan.json`), #21 (`ru.json`), #22 (карты 30×14 и `mapIds`), #23 (спрайты, портреты, иконки, монстры, записки, фрески), #24 (аудио); W5 — #17 (`ContentValidate` v2, `PrototypeSpec.ts`, `PrototypeValidator.ts`, BFS 31 подмножества); удаление старого среза — #4; баг-фиксы #30, #27 (второй бой за одну загрузку), #28 (тест повторного входа в сцену), #29.
- **W6–W7:** #18 (сцены/UI и новые экраны на базе 480×270), #19 (`theme`/`touchControls`/`audio`/`debugPanel`), #36 (`WarningScene`, `tutorial.ts`, `settings.ts`), #37 (`playthrough.test.ts`), #38 (документация), #39 (адаптивные ветки), #40 (финальный прогон и `docs/CHECKLIST.md`). #34 (шкаф гардеробной, символ `C`, тайл 11) закрыт.

**Закрыты как not planned (не внедрены):** #31 (палитра арт-библии), #33 (портреты 48×48), #41 (шрифты Pixelify Sans/Press Start 2P/PT Serif, 9-slice, целочисленный масштаб). После перехода на ×16 и живописный стиль эти пункты не являются текущими целями; три выражения портретов при этом реализованы в `portraits.webp` 960×576 (5×3 кадров 192×192, #61), актуальные портреты и стиль — в `план-х16.md`.

**Остатки после W1–W7 (не переписывают этот план под ×16):**
- ~~открытый остаток W5 — **#35** (`PlanSchema` и загрузка `plan.json`)~~ → закрыт: `PlanSchema`, загрузка `ContentDB.plan` и проверки `plan.json` в валидаторе;
- ~~открытый **#32** (анимация гибели, трупы, декали крови)~~ → закрыт: `DeathSystem`/`deathConfig` (6 кадров по 90 мс, `hero_<id>_corpse` 384×256, декали 256×256 0..2 детерминированно через `Rng` без изменения `rngState`), `state.deaths`, загрузка в `BootScene`, отрисовка в `ExploreScene` в масштабе ×16 и серый портрет с трещиной в `BattleScene`;
- **#55** относилась к временным увеличенным ассетам и закрыта поставкой #43/#49/#70; живописный арт #56–#62 поставлен: герои #56 (влито #75), тайлсет #57 (влит), мир/иконки/враги/портреты/записки и фрески #58–#62 (PR #77); трупы и декали подключены в #32.

**Итог по коду волн W1–W7 (исторический):**
- `src/core/constants.ts`: карты 30×14, `MAP_OX/MAP_OY=0` (#5); `src/ui/theme.ts` реэкспортирует геометрию из `core/constants.ts`. #18 и #19 закрыты: на момент W6 экран был 480×270, поле 30×14, `HUD_Y=224`, HUD 46 px. Текущий холст — 1920×1080 (`план-х16.md`, `docs/ARCHITECTURE.md`).
- `src/systems/PrototypeSpec.ts` создан в #17 вместе с `src/systems/PrototypeValidator.ts`.
- `public/content/plan.json` есть (#20); `PlanSchema` в `schemas.ts`, загрузка `ContentDB.plan` в `ContentLoader` и проверки плана в валидаторе сделаны в #35.
- `public/maps/*` — 10 карт прототипа 30×14 (#22); контент #20, тексты #21, спрайты #23, аудио #24 влиты.

---

## 1. Архитектурное решение

### 1.1. Принципы

1. **Правила — в TypeScript без Phaser.** `core`, `systems`, `battle` не импортируют Phaser и не знают о сценах. Сцены только рисуют `GameState`/`Session` и пробрасывают ввод.
2. **`Session` — единственный владелец состояния и переходов режимов.** Все модальные экраны, `longAction`, `qte`, `doc`, `battle`, `save`, `map`, `prototypeEnd` открываются/закрываются через `Session`; сцены не меняют `GameState` напрямую.
3. **Контент data-driven и валидируемый.** Все id, флаги, тексты, карты и ассеты проходят `ContentValidate` (Zod + статические проверки + BFS-проходимость). Никаких сюжетных текстов в коде сцен.
4. **Детерминизм.** Вся случайность — через `Rng` (`rngState` в сохранении); порядок вызовов RNG в бою и встречах фиксирован (02 §5.10). `Math.random()` в `core/systems/battle` запрещён.
5. **Прототип — отдельный режим контента.** `manifest.mode = "prototype"`. Валидатор и загрузчик проверяют канонический набор Z1–Z3 (9 комнат + stub `z4_corridor`), не требуя Z4–Z8, но сохраняя совместимые id для полной версии.
6. **Локализация.** Все читаемые строки — в `public/i18n/ru.json`; id/флаги — `snake_case` латиницей; UI-тексты — русские.
7. **Сохранение — версия 2.** `schemaVersion: 2`. Слоты: `game.save.v2.slot1..3`, `game.save.v2.auto` (02 §3.10, 03 §4.1/4.8); старое хранилище `poslednyaya-freska:v1` читается один раз для миграции формы, но старые срезы несовместимы по составу героев и отклоняются с понятным сообщением. Несовместимый legacy не блокирует чтение/запись v2-ключей: ошибки собираются в `SaveStore.errors`, а legacy-ключ остаётся резервом (см. §2.9).
8. **Никаких магических литералов (обязательно).** Все размеры, координаты, отступы, тайминги, цвета, шансы, идентификаторы, ключи и строковые литералы-метки храните только в именованных константах или конфигурационных модулях/файлах (например, `core/constants`, `ui/theme`, `content/*`, профильные `*Config`/`layout`-модули); каждой константе — осмысленное имя и комментарий о происхождении значения. В сценах, системах, бою, UI и утилитах не допускайте россыпей магических чисел и строк. План ×16 и задачи #42–#54 (масштабирование сцены, `WORLD_SCALE`/`SCREEN_SCALE`, вынос координат и раскладок) реализуйте через константы/конфиги, а не через новые литералы (см. §1.3).

### 1.2. Целевая структура модулей и директорий

```
public/
  content/
    manifest.json          # mode:"prototype", startRoom:"z1_porch", groups group_a/group_b, files (+plan)
    heroes.json            # gleb, lera, timur, sonya, mark (+ startSlots)
    items.json             # 12 предметов прототипа (+ категории и эффекты)
    monsters.json          # wet_shadow, mold_rat, rag_doll, boss_butler
    encounters.json        # плоский список EncounterDef (scripted/boss/random)
    rooms.json             # 10 комнат (9 + z4_corridor stub): map, zone, onEnter, exits, interactables, encounter
    events.json            # события Z1–Z3 (см. §2.6, §3.2)
    notes.json             # note_01..03, fresco_01..02 (+ truth)
    endings.json           # ending_0 (Game Over)
    plan.json              # NEW (W4): раскладка плана усадьбы для MapScene (Z1–Z3 + туман Z4+); схема — PlanSchema (#35, W5, сделано)
    test-saves.json        # тест-сейв(ы) для ending_0
  maps/
    z1_porch.tmj, z1_vestibule.tmj, z1_cloakroom.tmj,
    z2_corridor.tmj, z2_kitchen.tmj, z2_pantry.tmj,
    z3_parlor.tmj, z3_dining.tmj, z3_east_hall.tmj,
    z4_corridor.tmj      # endpoint stub, 30×14
  i18n/ru.json             # все тексты: UI, события, записки, бой, подсказки
  tilesets/mansion.png     # обновлённый тайлсет (усадьба, не бирюзовые полы)
  art/…                    # heroes.png, portraits.png, icons.png, sprites/*.png, notes/*.png, frescoes/*.png
  audio/…                  # amb_z1..z3, sfx_*, ui_*, hit/heal/battle/explore
content-src/               # NEW: исходники для генерации (ASCII-карты + метаданные), не в public
  maps/<roomId>.json       # { id, width:30, height:14, rows:[14 строк], objects:[…] }
  map-legend.md
src/
  core/
    constants.ts           # СДЕЛАНО (#5): TILE=16, MAP_W=30, MAP_H=14, MAP_OX=0, MAP_OY=0; переход W6 на 480×270/HUD_Y=224 закрыт в #18/#19. Текущий холст 1920×1080 — план-х16.md и docs/ARCHITECTURE.md
    schemas.ts             # GameState v2, Action, Condition, Item/Monster/Encounter/Room/Note/Manifest/Plan; PlanSchema сделана в #35 (W5)
    ContentLoader.ts       # новые поля; загрузка plan.json / ContentDB.plan сделана в #35 (W5)
    state.ts               # хелперы состояния (storyBag/floorItems/counters)
    Session.ts             # режимы: explore|dialog|doc|qte|longAction|battle|menu|inventory|groups|journal|map|save|pause|settings|prototypeEnd|ending; groupLabel()
    roomRuntime.ts         # коллизии/объекты/untilFlag/спавны
    Rng.ts, EventBus.ts, i18n.ts, dir.ts (канон: DIRS/DIR_VEC/DIR_FRAME/opposite), dirs.ts (re-export для совместимости)
  systems/
    GameFactory.ts, FlagSystem.ts, PartySystem.ts, InventorySystem.ts, EventRunner.ts,
    EncounterSystem.ts, MovementSystem.ts, SaveSystem.ts, EndingSystem.ts,
    Conditions.ts          # общий вычислитель условий conditionOk/conditionsOk для EventRunner и EncounterSystem.when (#6)
    ContentValidate.ts     # статические проверки + prototype-режим + BFS 31 подмножеств
    PrototypeSpec.ts       # NEW (W5): канонические списки id/флагов/документов/ассетов/подсказок прототипа; [было: файла пока нет] → создан в #17 (§0.2, `main` @ `a5ee46d`)
  battle/
    types.ts               # новые статусы, encounterId, noFlee, source предметов
    BattleEngine.ts        # новый цикл раундов, статусы, паттерн butler
    setup.ts, applyBattle.ts
    EnemyScaling.ts        # NEW: scaleByGroupSize
    formulas.ts            # новые формулы атаки/крита/молитвы/побега
    monsterAi.ts           # базовая атака и цикл boss_butler (без «побега врагов»)
  scenes/
    BootScene.ts, TitleScene.ts, WarningScene.ts (NEW, W6), ExploreScene.ts, UIScene.ts,
    BattleScene.ts, QTEScene.ts, DocumentScene.ts, EndingScene.ts,
    MapScene.ts (NEW), JournalScene.ts (NEW), GroupScene.ts (NEW), InventoryScene.ts (NEW),
    SaveScene.ts (NEW), PauseScene.ts (NEW), SettingsScene.ts (NEW), PrototypeEndScene.ts (NEW),
    flow.ts, shot.ts
  ui/
    theme.ts, widgets.ts, InputAdapter.ts, touchControls.ts, audio.ts, debugPanel.ts, registry.ts,
    tutorial.ts (NEW, W6: UI-флаги ui_tut_* вне GameState, каталог подсказок),
    settings.ts (NEW, W6: настройки доступности/звука/текста вне GameState)
  main.ts                  # 480×270, roundPixels, список сцен
tools/
  build-maps.mjs           # NEW (#7): content-src/maps/*.json → public/maps/*.tmj + проверки BFS/коллизий
  gen-assets.mjs           # обновлён (#7): арт/аудио/тайлсет нового прототипа
  lib/maps.mjs             # NEW (#7): общие таблицы тайлов/объектов, buildMapObject, writeMapTmj
  lib/image.mjs            # NEW (#7): Img, pngBuffer, rgba — процедурный PNG-арт
  lib/hash.mjs             # NEW (#7): hash(x,y,s) — детерминированный шум
  lib/audio.mjs            # NEW (#7): wav, tone, burst — процедурное аудио
  validate-content.ts      # читает --mode prototype|full (по умолчанию manifest.mode), --prototype, --root, fileExists
tests/
  …                        # обновлённые + новые (см. §4.5, §7)
docs/
  ARCHITECTURE.md
PLAN.md (корень репозитория)
```

**Ключевые структурные решения:**
- Крупные модальные экраны (`Map`, `Journal`, `Group`, `Inventory`, `Save`, `Pause/Settings`, `PrototypeEnd`, `Warning`) выносятся в отдельные Phaser-сцены; `UIScene` остаётся HUD/диалог/тосты/`longAction`-полоса. Это уменьшает `UIScene` и даёт единый ввод через `Session.mode`.
- Карты не правятся вручную в Tiled JSON: исходник — `content-src/maps/<roomId>.json` (ASCII-сетка 30×14 + объекты), `tools/build-maps.mjs` генерирует `.tmj` и проверяет размеры/спавны/достижимость. Это устраняет рассинхрон между схемой из `01` и коллизиями.
- Генератор ассетов `gen-assets.mjs` остаётся процедурным fallback-артом для прототипа (новые палитры/спрайты/записки/фрески); при появлении финального арта файлы просто заменяются без изменения контрактов.

### 1.3. Константы и конфигурация вместо магических литералов

- **Обязательно:** размеры, координаты, отступы, тайминги, скорости, шансы, цвета, идентификаторы, ключи, строковые литералы-метки и прочие значения храните в именованных константах или конфигурационных модулях/файлах: `src/core/constants.ts`, `src/ui/theme.ts`, профильные `*Config`/`*Layout`-модули, `public/content/*.json`, `public/i18n/ru.json`. Единственное допустимое место для литерала — объявление именованной константы/конфига или контентный JSON/i18n. Действующий набор дизайн-токенов прототипа — [`DESIGN.md`](DESIGN.md) (значения — в `theme.ts`/`constants.ts`/`*Layout.ts`).
- **Имена и происхождение:** имя константы должно быть осмысленным (`HUD_Y`, `MAP_W`, `SCREEN_W`), рядом — краткий комментарий, откуда взято значение (документ/раздел, задача, дизайн-решение). Не дублируйте значения — импортируйте существующую константу.
- **Запрет:** в сценах, системах, бою, UI и утилитах не допускаются россыпи магических чисел и строк; не вводите локальные «понятные» литералы вместо константы/конфига.
- **План ×16 и задачи #42–#54:** `WORLD_SCALE = 16` и `SCREEN_SCALE = 4`, масштабирование сцены, перенос координат, размеров, отступов, шрифтов и таймингов выполняйте через константы/конфиги и производные (`base × scale`), а не через новые литералы; вынесенные значения сопровождайте комментарием о происхождении. См. `план-х16.md`.

---

## 2. Контракты и схемы данных

### 2.1. Экран и мир

| Константа | Было | Стало |
|---|---:|---:|
| `SCREEN_W × SCREEN_H` | 480×320 | **480×270** |
| `MAP_W × MAP_H` | 24×16 | **30×14** |
| `TILE` | 16 | 16 |
| `MAP_OX/MAP_OY` | 48 / 0 | **0 / 0** |
| `HUD_Y` / высота HUD | 256 / 64 | **224 / 46** (верхняя кромка рамки 2 px заходит на нижний ряд поля) |
| Масштаб | Phaser FIT | исторический контракт W1–W7: `pixelArt: true`, `roundPixels: true`; целочисленный масштаб ×2/×3/×4 там, где помещается (03 §2.1; дробный масштаб на узких телефонах — открытый вопрос E6, см. §8.1 п. 1). На `main` @ `bc4b2f8` действует `pixelArt: false` (`план-х16.md`, `docs/ARCHITECTURE.md`) |

`src/ui/theme.ts` перестаёт дублировать `SCREEN_W/H/HUD_Y` — импортирует из `core/constants.ts`.

> **Статус констант (исторический контракт W1–W7):** `TILE=16`, `MAP_W/MAP_H=30×14`, `MAP_OX/MAP_OY=0` и реэкспорт геометрии в `ui/theme.ts` из `core/constants.ts` сделаны (**#5 закрыт**). Перевод W6 на 480×270 / `HUD_Y=224` / HUD 46 px закрыт в **#18** и **#19**. Таблица выше и `pixelArt: true` — целевой контракт волн W1–W7. На `main` @ `bc4b2f8` холст 1920×1080, `pixelArt: false`; актуальные значения — в `план-х16.md` и `docs/ARCHITECTURE.md`.

### 2.2. `GameState` v2

```ts
// Контракт (иллюстративно; точные zod-схемы — в src/core/schemas.ts)
interface GameState {
  schemaVersion: 2;
  seed: number;
  rngState: number;
  playTimeSec: number;
  activeGroupId: 'group_a' | 'group_b'; // фактически в схеме string: канон задаёт GameFactory.GROUP_IDS, legacy g1/g2 нормализует SaveSystem
  heroes: HeroState[];                 // {id,hp,maxHp,prayer,atk,def,spd,alive,groupId,uniqueItem,slots[2]}
  groups: GroupState[];                // 1–2 записи: group_a/group_b; {id,members[1..3],roomId,x,y,dir}
  storyBag: string[];                  // общий мешок, без лимита, не теряется при гибели
  floorItems: Record<string, FloorItem[]>; // {itemId,x,y} по roomId
  deaths: DeathRecord[];               // #32: {heroId,roomId,x,y,dir,decal 0..2}; по умолчанию []
  flags: Record<string, boolean>;
  counters: Record<string, number>;    // truth_count, encounter_cooldown; старт {truth_count:0, encounter_cooldown:0}
  notesFound: string[];
  roomsVisited: string[];
  // заглушки полной версии (в прототипе пустые, но сериализуются):
  timers: unknown[];                   // []
  repaint: Record<string, unknown>;    // {} — в прототипе всегда пусто: «перекраска» — полная версия (01 §0; арт-библия §3: Z6, RepaintSystem)
  finalChoice: null;                   // null
}
```

- `HeroState` не содержит `charges` (зарядов нет: `medkit` расходник, остальные предметы не расходуют заряды). Старое поле `charges` из v1 отбрасывается миграцией.
- `stepsSinceEncounter` заменяется на `counters.encounter_cooldown` (02 §4.1). `truth_count` — канонический ключ счётчика (`counters.truth_count`), в контенте — `incCounter { name: "truth_count", by: 1 }`. Хелперы `truthCount(state)`/`encounterCooldown(state)` (в `EncounterSystem` уже есть `encounterCooldown`) и `floorItemsByRoom` досоздаются вместе с системами W2 — в `state.ts` на 16.12.2026 их ещё нет.
- `floorItems` — `Record<roomId, Array<{itemId,x,y}>>` (02 §1.1, §3.8); миграция v1: плоский массив `{itemId,roomId,x,y}` → запись по комнатам; строковые элементы старых сейвов трактуются как предмет на тайле входа комнаты.
- Инварианты (проверяются в `PartySystem`/при загрузке, 02 §3.1): 1–2 группы, 1–3 живых в группе, каждый живой герой ровно в одной группе, `hero.groupId` совпадает, мёртвые не в `members`, `activeGroupId` валиден, пустые группы удаляются, `storyBag` независим от слотов.

**Стартовое состояние (02 §1.2, 01 §2.3):**
- `group_a = [gleb, lera, sonya]` (активна), `group_b = [timur, mark]`; обе в `z1_porch` (спавны `party_a`, `party_b`).
- Герои: `gleb` 44/8/6/4/3 (уник `thermal_lamp`, стартовый слот `medkit`), `lera` 32/6/9/5/4 (`flash_camera`), `timur` 36/11/5/5/4 (`restorer_kit`), `sonya` 26/8/3/9/5 (`lockpicks`), `mark` 28/4/4/3/10 (`dictaphone`). Поля `atk/def/spd/prayer/maxHp` — в `heroes.json`; `startSlots` — новое поле `HeroDef`.
- `storyBag: []`, `counters: {truth_count:0, encounter_cooldown:0}`, `flags: {}`, `notesFound: []`, `finalChoice: null`.

### 2.3. `PartySystem` и группы

Расширения/изменения относительно текущего кода:
- **Фиксированные id:** `group_a`, `group_b` (вместо `g1/g2/g3`). `GameFactory.createNewGame` (`GROUP_IDS`, `START_COUNTERS`) назначает `group_a`/`group_b` по порядку `manifest.groups` (1–2 группы; >2 — ошибка). `Session.groupLabel(id)` для отображения переводит `group_*` → `A`/`B` (верхний регистр), legacy `g<N>` → `N`, прочее — как есть (реализовано в #9/#3).
- **Переключение:** `switchGroup` только при `flags.intro_vestibule_seen === true` и наличии двух живых групп; иначе отказ (`party.no_second`, текст UI). `Tab`/кнопка HUD вызывают `Session.switchTo`; после переключения — `onBecomeActive(roomId)` (§2.6): перепроверка триггеров текущей комнаты (например, `ev_boss_butler_intro` в `z3_dining` при `z3_chandelier_down && !boss_butler_dead`).
- **`transferHero(heroId, fromGroupId, toGroupId)`:** обе группы живы и в одной комнате; в источнике >1 живого; в цели <3; герой в конец `to.members`, `hero.groupId` обновлён, позиции групп не меняются; `activeGroupId` не меняется. Добавить в `PartySystem` и использовать в `GroupScene`.
- **`splitGroup`:** только если в `state.groups` одна живая группа и в ней ≥2 живых; новая группа получает свободный id из `{group_a, group_b}`, становится неактивной, стоит на том же тайле/направлении; `activeGroupId` не меняется.
- **`mergeGroups`:** обе группы в одной комнате, суммарно ≤3; результат всегда в активной группе (её id, позиция, порядок), герои второй добавляются в конец, вторая группа удаляется. Запрет до `intro_vestibule_seen`, в бою/QTE/диалоге/документе/`longAction`.
- **`killHero(state, heroId)`:** выставляет `flags.hero_<id>_dead = true`; `alive=false`, `hp=0`; удаляет из `group.members`; предметы (`uniqueItem` + непустые `slots`) падают в `floorItems[roomId]` в точку группы на момент смерти (`roomId` — комната боя/QTE/события); записывает труп и декаль в `state.deaths` (одна запись на героя, #32); `storyBag` не меняется; `*_spare` не выпадают; опустевшая группа удаляется; если активная группа опустела и есть другая живая — она становится активной (`activeGroupId = other.id`), вызывается `onBecomeActive`, показывается сообщение «Связка A/B погибла…»; если живых групп нет — `ending_0`.
- **`GroupWipe`:** выполняется в `applyBattleResult`/`EventRunner`/`Session` по правилам 02 §3.8; после любого боя/`GroupWipe` — `counters.encounter_cooldown = 20`; после разрешения гибели (если партия жива) — автосохранение. Для боя с `boss_butler` состояние боя не сохраняется между попытками (новый `BattleEngine` с полным HP/состоянием); полная сцена `ev_boss_butler_intro` не дублируется (флаг `boss_butler_intro_seen`).
- **`regroupAt`** (служебный для тест-сейвов) адаптируется под фиксированные id и спавн `z3_east_hall`/`ending_0`; в `EndingSystem.materializeTestSave` — без привязки к старой карте `atelier`.
- **Автосохранение:** после победы над `boss_butler`, после разрешения гибели героя/`GroupWipe`, перед экраном конца прототипа (`ev_proto_end`), если партия жива. Ручное — только в комнатах с точкой сохранения (`ev_save_z1`, `ev_save_z3`).

### 2.4. `InventorySystem`, предметы, `storyBag`, `floorItems`

**Формат `storyBag`:** `string[]` (упорядоченный список id предметов; повторов нет, лимита нет). Хелперы:
- `bagHasItem(state, itemId)`, `bagAdd(state, itemId)` (идемпотентно), `bagRemove(state, itemId)`;
- `hasItem(state, itemId, scope: 'bag' | 'group' | 'any')`:
  - `bag` — только `storyBag`;
  - `group` — `uniqueItem`/`slots` живых героев активной группы **или** `storyBag` (без `floorItems` и без героев неактивной группы);
  - `any` — `uniqueItem`/`slots` любого живого героя партии **или** `storyBag`.
  Это канон 02 §1.3; **убрать** старое поведение `groupHasItem`, считавшее предметы на полу комнаты автоматически доступными.
- В бою действующему герою доступны только его `uniqueItem`, его `slots` и `storyBag` (предметы других героев не показываются и не применяются). Пассивные бонусы (`restorer_kit`/`restorer_kit_spare`) действуют для атакующего, если предмет в его `uniqueItem`/`slots` или в `storyBag`.

**Категории предметов (`ItemDef.category`):** `unique` (уникальный), `spare` (запасной уникальный), `story` (сюжетный, в мешок, не расходуется кроме `consumeOnUse`), `normal` (обычный, occupies `slots[2]`, расходник/галоши).

**Правила подбора (02 §2.4, §3.8):**
- Подбор — **взаимодействием** (`E/Enter/Z`) с текущим тайлом (приоритет: предметы на текущем тайле → объект/дверь/предмет на тайле перед героем). Автоматического подбора при шаге нет.
- `unique`/`spare`/`story` при подборе с пола → `storyBag` (запись удаляется из `floorItems`).
- `normal` (`medkit`, `galoshes`) → первый живой герой активной группы (в порядке `members`) со свободным слотом; при отсутствии слота предмет остаётся на полу, показывается «Нет свободного слота…».
- Аптечка вне боя: лечит 15 HP любому живому герою активной группы (не выше `maxHp`), расходуется; при полном HP — «Здоровье уже полное».

**Новые предметы/поля в `items.json`:**

| id | category | Вне боя | В бою / пассивно |
|---|---|---|---|
| `thermal_lamp` | unique | видит пустоты (`thermal_lamp` в `hasItem any`) | пассивно, без бонуса урона |
| `thermal_lamp_spare` | spare | как замена тепловизора (в мешке) | не помогает |
| `flash_camera` | unique | проявляет `fresco_02` | оглушает `wet_shadow` на 1 ход; урона нет |
| `restorer_kit` | unique | режет верёвку (600 мс) | +4 к урону по `kitWeak`, открывает/продлевает швы `boss_butler` |
| `restorer_kit_spare` | spare | режет верёвку (900 мс) | +2 по `kitWeak`, тоже открывает/продлевает швы |
| `lockpicks` | unique | взлом `lock_parlor` (1200 мс) | `lockDown` −4 DEF ~~на 2 раунда~~ → до конца следующего раунда (текущий + следующий; 02 §1.3) (не на боссах) |
| `lockpicks_spare` | spare | взлом (1200 мс) | `lockDown` −2 DEF (не на боссах) |
| `dictaphone` | unique | — | +2 к молитве группы до конца боя (без стака) |
| `medkit` | normal | +15 HP, расходуется | +15 HP, расходуется; цель только hp < maxHp |
| `key_parlor` | story | расходуется при открытии `lock_parlor` | — |
| `kitchen_knife` | story | режет верёвку (4000 мс, прерывается встречей) | — |
| `galoshes` | normal | — | боевого эффекта нет |
| `flash_camera_spare`, `crowbar`, `dictaphone_spare` | (полная версия) | не входят в прототип; id зарезервированы в `PrototypeSpec` (W5) как допустимые, в контенте прототипа отсутствуют | — |

**`ItemDef` (расширение):**
```ts
interface ItemDef {
  id: string; nameKey: string; descKey: string; icon: number;
  category: 'unique' | 'spare' | 'story' | 'normal';
  consume?: boolean;                 // medkit — true; story-ключ — consumeOnUse
  consumeOnUse?: boolean;
  battleEffect?: {                    // активное применение в бою
    type: 'heal' | 'flash' | 'lockDown' | 'dictaphone' | 'none';
    power?: number;                   // heal: 15
    lockAmount?: number;              // lockpicks 4 / spare 2
    prayerBonus?: number;             // dictaphone 2
    targets?: 'ally' | 'enemy' | 'self' | 'none';
  };
  passive?: {
    kitWeakBonus?: number;            // restorer_kit 4 / spare 2
    revealsWeakness?: boolean;        // thermal_lamp
    opensSeams?: boolean;             // restorer_kit / spare
  };
}
```
**Фактическое решение (синхронизировано с `schemas.ts`, #6):** `ItemDef.battleEffect` (`type: 'heal' | 'flash' | 'lockDown' | 'dictaphone' | 'none'` + `power`/`lockAmount`/`prayerBonus`/`targets`) и `ItemDef.passive` (`kitWeakBonus`/`revealsWeakness`/`opensSeams`) — основной способ описать бой; старый `ItemBattle` enum (`none/heal/burn/flash/jab/suck`) и поля `battle`/`power` оставлены в схеме как `@deprecated` только для миграции старого контента. `setup.battleItems` формирует `BattleItem` с `source: 'unique' | 'slot' | 'bag'` и полем `passive`.

### 2.5. `HeroDef`, `MonsterDef` и бой

**`HeroDef`:** текущие поля + `startSlots?: string[]` (у `gleb` — `["medkit"]`), `spriteRow`. Значения из 02 §1.2.

**`MonsterDef`:**
```ts
interface MonsterDef {
  id: string; nameKey: string;
  hp: number; atk: number; def: number; spd: number;
  boss?: boolean;            // включает боссовое масштабирование и иммунитет к lockpicks
  pattern: 'basic' | 'butler'; // было ai: 'basic'|'boss'
  ghost?: boolean;           // wet_shadow: уязвим к prayer и flash_camera
  kitWeak?: boolean;         // rag_doll, boss_butler
  prayImmune?: boolean;      // mold_rat, rag_doll, boss_butler
  noFlee?: boolean;          // boss_butler (дублируется в encounter.noFlee)
}
```
Данные: `wet_shadow` 12/5/1/4 (ghost), `mold_rat` 8/3/0/7 (prayImmune), `rag_doll` 18/7/2/4 (kitWeak, prayImmune), `boss_butler` 100/9/4/4 (boss, kitWeak, prayImmune, noFlee, pattern `butler`).

**Масштабирование (`battle/EnemyScaling.ts`, 02 §5.1):** `n` = число живых героев активной группы; `ceil`; DEF/SPD не масштабируются.
- обычный враг: HP `ceil(0.60/0.85/1.00 × HP)` и ATK `ceil(0.75/0.90/1.00 × ATK)` для n=1/2/3;
- босс: HP `ceil(0.35/0.70/1.00 × HP)` и ATK `ceil(0.75/0.90/1.00 × ATK)`.

**Инициатива и раунды:** порядок по убыванию SPD; при равенстве герои раньше врагов; внутри героев — порядок `group.members`; внутри врагов — порядок массива. Порядок пересчитывается каждый раунд; погибшие/оглушённые пропускаются по правилам 02 §5.1/5.6.

**Формулы (`battle/formulas.ts`):**
- Атака героя: `max(2, ATK + kitBonus + rnd(-2..2) − defEff − (dazed ? 2 : 0))`; крит `rng() < 0.10` → `floor(base × 1.5)`; `dazed` снимается после атаки. `kitBonus`: 4 при доступном `restorer_kit` и `target.kitWeak`, иначе 2 при `restorer_kit_spare` и `kitWeak`, иначе 0 (не складываются).
- Атака врага: `max(2, ATK + rnd(-2..2) − DEF_hero)`; критов нет; выбор цели по паттерну (один вызов RNG при >1 равноправной цели).
- Молитва: цель выбирается; если `prayImmune` — 0 RNG, «Молитва не действует»; иначе `rnd(0..2)` и `dmg = 6 + prayer + floor(truth_count/2) + dictaphoneBonus + rnd`; если цель жива — шанс оглушения `min(95, 40 + 5 × truth_count)%` (один вызов RNG).
- Побег: `p = clamp(0.5 + 0.05 × (avgSpdHeroes − avgSpdEnemies), 0.2, 0.9)`; при `encounter.noFlee` команда скрыта, при принудительном вызове — `battle.noflee`.
- RNG-порядок строго по 02 §5.10 (таблица вызовов) — закрепить тестами.

**Статусы (в `BattleState`/`Combatant`):**
- `stunned` (враг): пропуск следующего хода, не суммируется; снимается в начале хода врага.
- `lockDown: { amount, untilRound }` (враг, не босс): `DEF = max(0, baseDef − amount)`, `untilRound = round + 1`; повтор — `max`.
- `seams_open` (`boss_butler`): `seamsUntilRound`; эффективная DEF = 1 при `round ≤ seamsUntilRound && seamsUntilRound > 0`, иначе `def`; новый удар с `kitBonus > 0` по живому боссу — `seamsUntilRound = max(seamsUntilRound, round + 1)`. Удар наносит урон по **текущей** DEF, затем (если босс жив) открывает/продлевает швы.
- `dazed` (герой): следующая «Атака» −2 (мин. 2), затем сбрасывается; на молитву/предметы не влияет.
- `dictaphoneBonus` (группа): 0/1/2, берётся максимум, сбрасывается после боя.
- `lockpicks`/`flash_camera` на босса (`boss: true`) не действуют: «Толстая шкура… от отмычек не берут» / без эффекта.

**Паттерн `boss_butler` (02 §6.2):** детерминированный цикл 4 шагов, счётчик `bossActIndex` (оглушение не сдвигает цикл):
0. «Серебряный поднос» — обычная атака; случайный живой герой, по возможности не тот же, что в прошлый раз (`lastTrayTargetId`); при >1 допустимой цели — 1 вызов RNG.
1. «Пыль в глаза» — 0 урона; живой герой с наибольшим ATK (при равенстве — первый в `members`); `dazed = true`.
2. «Замах подносом» — телеграф, 0 урона/эффектов.
3. «Скрип швов» — 0 урона/эффектов, босс замирает.
Боевые реплики босса — из `01` §6.8, только в лог/сцену; механики не меняют.

**Исходы и `applyBattleResult`:** `BattleOutcome = 'victory' | 'fled' | 'groupWipe'` (убрать `retreat` и всю логику `fresco_truth_seen`). `EngineConfig`/`BattleResult` получают `encounterId`, `noFlee`, `tutorial?`. `BattleItem` получает `source`; результат возвращает изменения hp/prayer/items/alive, `consumedFromBag`, `rngState`. `applyBattleResult`:
- обновляет героев; расход `medkit` удаляет предмет из слота или `storyBag`;
- погибшие → `killHero` (предметы падают в комнате боя, `hero_<id>_dead`, автосейв после разрешения);
- при `groupWipe` — удаление группы/переключение на другую живую группу/`ending_0`; `encounter_cooldown = 20`; флаги победы не выдаются;
- после любого боя (`victory`/`fled`/`groupWipe`) — `counters.encounter_cooldown = 20`.

`buildBattle(state, content, encounterId)` вместо старого `monsters/boss`: берёт `EncounterDef`, масштабирует врагов по `n`, формирует предметы каждого героя (`uniqueItem` + `slots` + `storyBag`, с `source`), передаёт `noFlee`/`tutorial`/`rngState`/`flags`.

### 2.6. События: условия, действия, `longAction`

**`Condition` (расширение `ConditionSchema`):**
```ts
type Condition =
  | { flag: string }
  | { flagNot: string }
  | { hasItem: { item: string; scope: 'bag' | 'group' | 'any' } }
  | { groupHasItem: string }                 // алиас hasItem scope:"group" (совместимость)
  | { heroAlive: string }
  | { heroDead: string }                     // эквивалент flag hero_<id>_dead, читает state.heroes
  | { groupHasFreeSlot: true }               // есть живой герой активной группы со свободным слотом
  | { anyOf: Condition[] }
  | { allOf: Condition[] }
  | { not: Condition };
```
Условия массива `if` — неявное `allOf`. Валидатор обходит условия рекурсивно. **Не вводим** `aliveCount >= N`/`groupSize >= N` как типы условий — на критическом пути они запрещены (01 §8).

**Общий вычислитель условий (реализовано, #6):** `src/systems/Conditions.ts` — `conditionOk(state, condition, ctx)` и `conditionsOk(state, conditions, ctx)` с контекстом `{ groupId }` (по умолчанию `state.activeGroupId`). Один и тот же вычислитель используют `EventRunner` и `EncounterSystem` (поле комнаты `when`); `groupHasItem` трактуется как алиас `hasItem` scope `group`.

**`Action` (расширение `ActionSchema`):**

| Действие | Контракт |
|---|---|
| `say` | `{ speaker, text }`; `speaker`: `narrator`, `$active` (лидер активной группы), id героя (если герой мёртв — действие пропускается), `npc:<key>`/`monster:<id>` (имя из i18n). Тексты — ключи i18n. |
| `qte` | `{ id, keys: string[], windowMs: number, onPass?: Action[], onFail?: Action[] }`; одна попытка; результат применяется в EventRunner; `onFail` — урон/реплика, `onPass` — реплика успеха. |
| `longAction` | `{ id, durationMs: number, fastDurationMs?: number, fastIfSecondGroupInRoom?: boolean, interruptOnEncounter?: boolean, labelKey?: string }`. Возвращает `done`/`interrupted`/`cancelled`; при неуспехе оставшиеся действия ветки **не выполняются**. При `fastIfSecondGroupInRoom` EventRunner выбирает `fastDurationMs`, если в комнате активной группы есть вторая живая группа (любая её клетка). |
| `if` | `{ if: Condition[], then: Action[], else?: Action[] }` — действие-ветвление внутри последовательности (позволяет за один интеракт выдать и аптечку, и запасной предмет). |
| `runEvent` | `{ event: string }` — выполнить другой event в текущем контексте (для `ev_chandelier_qte → ev_boss_butler_intro`, диспетчеров входа). |
| `setFlag` / `clearFlag` | как сейчас. |
| `incCounter` | `{ name: 'truth_count', by: 1, onceFlag?: string }`; при заданном `onceFlag` инкремент только если флаг ещё не установлен (и ставит его). Тост «Правда +1» — после закрытия документа. |
| `damage` | `{ target: 'leader' \| 'firstAlive' \| 'randomMember' \| '<heroId>', amount }`; урон напрямую HP без DEF; при HP ≤ 0 — `killHero`; при опустении активной группы — `GroupWipe` и **прерывание текущего события**. |
| `heal` | как сейчас (`leader`/`all`/id). |
| `giveItem` | `{ item, to: 'slot' \| 'bag' \| 'floor', x?, y?, room? }`; `slot` — первому живому герою активной группы со свободным слотом (иначе не выдаётся); `bag` — в `storyBag`; `floor` — в `floorItems` по координатам (по умолчанию точка группы). |
| `removeItem` | `{ item, from: 'bag' \| 'group' \| 'floor' }` — расход ключа и т. п. |
| `pickupFloor` | `{ x?, y?, item? }` — подбор с пола по общим правилам; если ничего не подобрано — остановить оставшиеся действия ветки (для `ev_galoshes_pickup`). |
| `addNote` / `openNote` / `openFresco` | как сейчас; `openFresco` принимает `revealed`; флаги `read_*`/`record_*` и `notesFound` ставятся явными действиями события. |
| `teleport` | `{ room, spawn, groups?: 'active' \| 'all', otherSpawn?: string }`; `all` переносит активную группу в `spawn`, остальные — в `otherSpawn` (или ближайшие свободные клетки); запускает `onEnter` целевой комнаты после завершения события. |
| `startBattle` | `{ encounter: string }` (id из `encounters.json`); при `victory` — продолжение действий ветки; при `fled`/`groupWipe` — остановка события. `noFlee`/`tutorial`/`boss` берутся из `EncounterDef`. |
| `autosave` | как сейчас. |
| `ending` | `ending_0` (Game Over). |
| `prototypeEnd` | показать `PrototypeEndScene` (без изменения `ending_*`); перед показом — автосохранение, если партия жива. |
| `openMap` | открыть `MapScene` (действие `ev_plan_wall`; `map_opened` ставится событием). |
| `openSave` | открыть `SaveScene` (точки сохранения `z1_vestibule`/`z3_parlor`). |
| `fx` | `{ kind: 'flash' \| 'fade', durationMs?: number }` — необязательная презентационная подсказка сцене (вспышка фотоаппарата, затемнение); не влияет на правила. |

**`EventDef` (расширение):** `trigger: 'interact' | 'step' | 'enter'`; `if/elseIf/else` как сейчас; новые необязательные поля `autoMs?: number` (автозакрытие необязательной сцены, например `ev_cloakroom_first`), `skippable?: boolean`; `room.onEnter` — один enter-event на комнату, который может вызывать `runEvent` для под-событий. `onBecomeActive` реализуется повторным вызовом `onEnter`-события текущей комнаты при переключении группы/после `GroupWipe` (события защищены флагами).

**Семантика прерывания события:** если `damage`/`qte.onFail`/`startBattle`/`longAction`/`pickupFloor` приводят к `GroupWipe` активной группы, `EventRunner` прекращает выполнение текущего события (не переключается молча на другую группу для продолжения реплик); `Session` выполняет `GroupWipe`-переход, `onBecomeActive` и автосохранение. Исключения — флаги, которые по канону ставятся до опасного действия (`z2_plaster_trap_done`, `z3_chandelier_down`, `z2_corridor_seen`): они выставляются в событии **до** QTE/урона.

**Ключевые события и их контракт (полный список id — `01` §7.1):**

| Событие | Комната | Контракт |
|---|---|---|
| `ev_intro_porch` | `z1_porch` onEnter | `if !intro_porch_seen`: сцена `01` §6.1, `setFlag intro_porch_seen` (вспомогательный флаг). |
| `ev_enter_house` | `z1_porch` дверь (interact) | `setFlag front_door_sealed`; `teleport {room:'z1_vestibule', spawn:'entry', groups:'all', otherSpawn:'entry_b'}`. Возврата на крыльцо нет. |
| `ev_intro_vestibule` | `z1_vestibule` onEnter | `if !intro_vestibule_seen`: `setFlag front_door_sealed`, сцена `01` §6.2, `setFlag intro_vestibule_seen`. |
| `ev_plan_wall` | `z1_vestibule` `plan_wall` | `setFlag map_opened`; `openMap`; повторно — просто `openMap`. |
| `ev_fresco_01` / `ev_note_01` | `z1_vestibule` | `if !read_*`: `addNote`, `openNote`/`openFresco`, `setFlag read_*`, `setFlag record_*` (только `fresco_01`) + `incCounter truth_count by 1`; после закрытия — реплики `01` §6.4/6.5; повторно — только `open*`. |
| `ev_box_equipment` | `z1_vestibule` `equipment_box` | `if !box_medkit_taken && groupHasFreeSlot`: `giveItem medkit to:'slot'`, `setFlag box_medkit_taken`, реплика; `if hero_gleb_dead && !box_spare_taken`: `giveItem thermal_lamp_spare to:'bag'`, `setFlag box_spare_taken`, реплика; `if`-ветки допускают выдачу обоих за один интеракт; фолбэк — «В ящике только пыль и старая ветошь». |
| `ev_save_z1` / `ev_save_z3` | `z1_vestibule` `save_z1`, `z3_parlor` `save_z3` | `openSave`; ручные слоты 1–3; отдых не лечит. |
| `ev_z1_corridor_door` | `z1_vestibule` `door_corridor` | `if read_note_01 && !tutorial_shadow_done`: сцена появления, `startBattle enc_tutorial_shadow`; после победы (продолжение ветки): `setFlag tutorial_shadow_done`, `setFlag z1_corridor_open`, реплики `01` §6.5. `elseIf !read_note_01`: реплика-подсказка; `else`: (если бой не начат) реплика. Переход — по `exit` с `requires.flag z1_corridor_open`. |
| `ev_cloakroom_first` / `ev_cloakroom_mirror` / `ev_cloakroom_wardrobe` | `z1_cloakroom` | Сцена §6.3 (`autoMs` 6000–8000); зеркало — `cloakroom_mirror_seen`, без `truth_count`; шкаф — описание. |
| `ev_z2_corridor_first` | `z2_corridor` onEnter | `if !z2_corridor_seen`: `setFlag z2_corridor_seen`; реплики; `if !z2_plaster_trap_done`: `setFlag z2_plaster_trap_done`, `qte {id:'qte_plaster', keys:['Space','Enter'], windowMs:1500, onFail:[damage leader 6, say fail], onPass:[say ok]}`; ремарка. |
| `ev_note_02`, `ev_z2_beam`, `ev_z2_hook_spare` | `z2_corridor` | `note_02` — как `note_01` + `record_note_02` + `truth_count +1`; балка — текст; крючок — `if hero_sonya_dead && !lockpicks_spare_taken`: `giveItem lockpicks_spare to:'bag'`, `setFlag lockpicks_spare_taken`; иначе «Ключи от кладовых. Не то». |
| `ev_z2_parlor_door` | `z2_corridor` `door_parlor` | `if hasItem key_parlor scope:'bag'`: `removeItem key_parlor from:'bag'`, `setFlag lock_parlor_open`, `teleport` в `z3_parlor`; `elseIf hasItem lockpicks scope:'group' || lockpicks_spare scope:'bag'`: `longAction 1200ms` (взлом), `setFlag lock_parlor_open`, `teleport`; `else` — реплика «Заперто на ключ…». После флага работает `exit`. |
| `ev_z2_pantry_service_door` | `z2_corridor`/`z2_pantry` `?` | До `z2_pantry_to_corridor_open` — «Стена как стена…»; `exit` требует флаг; открывается из кладовой (`ev_pantry_exit`). |
| `ev_z2_kitchen_first`, `ev_kitchen_hatch`, `ev_kitchen_wall` | `z2_kitchen` | `z2_kitchen_seen`; люк — тизер; стена: если `hasItem thermal_lamp scope:'any' || hasItem thermal_lamp_spare scope:'any'` → `setFlag z2_wall_found` + реплика; иначе `longAction 5000ms interruptOnEncounter:true` → при успехе `setFlag z2_wall_found` + реплика (при прерывании/отмене ветка останавливается, флаг не ставится). `exit wall_kitchen` требует `z2_wall_found`. |
| `ev_z2_pantry_first`, `ev_pantry_key`, `ev_pantry_exit` | `z2_pantry` | `z2_pantry_seen`; ключ: `if !key_parlor_taken`: `giveItem key_parlor to:'bag'`, `setFlag key_parlor_taken` + реплика про туфельку; верхняя дверь: `if !z2_pantry_to_corridor_open`: `setFlag z2_pantry_to_corridor_open`, `teleport z2_corridor (восточная часть, spawn from_pantry)`; далее `exit` работает. |
| `ev_z3_parlor_first`, `ev_note_03`, `ev_fresco_02`, `ev_box_restorer_spare` | `z3_parlor` | `z3_parlor_seen`; `note_03` — без `truth_count`; `fresco_02`: `if hasItem flash_camera scope:'group'`: `fx flash`, `openFresco {id:'fresco_02', revealed:true}`, `addNote`, `setFlag read_fresco_02`, `setFlag record_fresco_02`, `incCounter truth_count +1`, реплики §6.7; иначе — реплика про побелку (без записи); `ev_box_restorer_spare`: `if hero_timur_dead && !restorer_kit_spare_taken`: `giveItem restorer_kit_spare to:'bag'`, `setFlag restorer_kit_spare_taken`; иначе — старые кисти. |
| `ev_z3_dining_enter` | `z3_dining` onEnter | Диспетчер: `if !z3_dining_seen`: сцена §6.8, `setFlag z3_dining_seen`; `if z3_chandelier_down && !boss_butler_dead`: `runEvent ev_boss_butler_intro` (для второй группы после `GroupWipe`). |
| `ev_kitchen_knife` | `z3_dining` `buffet_knife` | `if !kitchen_knife_taken`: `giveItem kitchen_knife to:'bag'`, `setFlag kitchen_knife_taken`, реплика. |
| `ev_chandelier_rope` | `z3_dining` `chandelier_rope` | `if !z3_chandelier_down`: ветвление по приоритету: `restorer_kit any` → `longAction 600ms`, реплика, `runEvent ev_chandelier_qte`; `restorer_kit_spare bag` → `longAction 900ms` → qte; `crowbar any` (полная версия) → 900ms; `kitchen_knife any` → `longAction 4000ms interruptOnEncounter:true` → при успехе реплика → qte; иначе — «Нужно чем-то перерезать верёвку…». |
| `ev_chandelier_qte` | `z3_dining` (runEvent) | `setFlag z3_chandelier_cut`; `setFlag z3_chandelier_down` (до QTE — чтобы флаг стоял в обоих исходах и при `GroupWipe`); `qte {id:'qte_chandelier', keys:['Space','Enter'], windowMs:1200, onPass:[say ok], onFail:[damage leader 10, say fail]}`; `runEvent ev_boss_butler_intro` (не выполнится при `GroupWipe`). |
| `ev_boss_butler_intro` | `z3_dining` (runEvent/onEnter) | `if !boss_butler_dead`: `if !boss_butler_intro_seen`: сцена §6.8, `setFlag boss_butler_intro_seen`; `else`: короткая реплика «Господа… к столу…»; `startBattle enc_butler`; после победы — `runEvent ev_boss_butler_victory`. |
| `ev_boss_butler_victory` | `z3_dining` (runEvent) | Сцена §6.8; `setFlag boss_butler_dead`; `giveItem galoshes to:'floor', room:'z3_dining', x:19, y:10`; реплики; `autosave`. Восточная дверь открывается по `boss_butler_dead`. |
| `ev_galoshes_pickup` | `z3_dining` `boss_spawn` | `if` ~~`flag boss_butler_dead && !flagNot galoshes_taken`~~ → `flag boss_butler_dead` и `flagNot galoshes_taken` (галоши ещё не взяты; так в `events.json`): `pickupFloor {item:'galoshes', x:19, y:10}` (при отсутствии слота не продолжает), `setFlag galoshes_taken`, реплика. Дополнительно работает общий подбор с пола при взаимодействии с текущим тайлом. |
| `ev_z3_to_easthall` | `z3_dining` `door_east` | До `boss_butler_dead` — «Проход завален люстрой…»; после — `exit` с `requires.flag boss_butler_dead`. |
| `ev_z3_easthall_first`, `ev_lock_east`, `ev_service_window` | `z3_east_hall` | `z3_easthall_seen`; правая дверь — до `lock_east_open` «Засов изнутри…», после — `exit`; окно: `if lock_east_open` — ремарка; иначе `longAction {id:'climb_window', durationMs:4000, fastDurationMs:1200, fastIfSecondGroupInRoom:true, interruptOnEncounter:false}`; после успеха — `setFlag lock_east_open`, `setFlag z3_service_window_used`, `teleport {room:'z4_corridor', spawn:'from_window', groups:'active'}`. |
| `ev_proto_end` | `z4_corridor` onEnter | `if !proto_end_seen`: `setFlag proto_end_seen`; `autosave` (если партия жива); `prototypeEnd`. При всех погибших — `ending_0` (до `prototypeEnd`). |

> Если `note_02` не прочитана до `z3_parlor`, имя Анны впервые звучит в `note_03` — это допустимо (01 §6.7). Реплики мёртвых героев пропускаются; `$active` — лидер активной группы.

### 2.7. Встречи и `encounter_cooldown`

**`EncounterDef` (`encounters.json`) — плоский список (02 §9.2):**
```ts
interface EncounterDef {
  id: string;
  kind: 'scripted' | 'boss' | 'random';
  rooms: string[];
  noFlee: boolean;
  tutorial?: boolean;
  weight?: number;                 // для kind:'random'
  enemies: Array<{ monsterId: string; count: number }>;
}
```
Состав прототипа:
- `enc_tutorial_shadow` (scripted, `z1_vestibule`, `noFlee:false`, `tutorial:true`, `wet_shadow ×1`);
- `enc_butler` (boss, `z3_dining`, `noFlee:true`, `boss_butler ×1`);
- случайные: `enc_z1_cloakroom` (100%, `wet_shadow×1`), `enc_z2_shadow` (50%, `wet_shadow×1`), `enc_z2_rats` (50%, `mold_rat×2`), `enc_z3_doll` (50%, `rag_doll×1`), `enc_z3_pair` (50%, `wet_shadow×1 + rag_doll×1`). Веса — 50/50 (или weight=1/1).

**`RoomDef.encounter` (новое):**
```ts
encounter?: {
  chancePercent: number;       // 0 | 5 | 8 | 10
  minSteps?: number;           // legacy: принимается схемой, но не читается (счётчика шагов нет)
  when?: Condition[];          // условия допуска случайных встреч (через Conditions.ts)
};
```
- `z1_cloakroom`: `{ chancePercent: 5, when: [{ flag: 'tutorial_shadow_done' }] }`;
- `z2_kitchen`, `z2_pantry`: `{ chancePercent: 8 }`;
- `z3_dining`: `{ chancePercent: 10, when: [{ flagNot: 'z3_chandelier_down' }] }`;
- остальные — без `encounter` (0%).
Если `when` не выполняется — встреча не проверяется и RNG не тратится.

**`EncounterSystem` (02 §4.1):**
- `encounter_cooldown` (в `counters`): шаг 1: если `cooldown > 0` → `cooldown -= 1`, броска нет; шаг 2: иначе, если `chancePercent === 0` или `when` ложно → RNG не тратится; шаг 3: бросок шанса комнаты `rng() < chancePercent/100`, при успехе — выбор случайной встречи по весам из `encounters` с `kind:'random'` и `rooms.includes(roomId)`; после любого боя (`victory`/`fled`/`groupWipe`) — `cooldown = 20`.
- Переход комнаты (дверь/телепорт) и поворот на месте/диалог/меню шагом не считаются; `cooldown` не меняется.
- Виртуальный шаг `longAction` с `interruptOnEncounter`: каждые ~800 мс реального времени выполняется тот же алгоритм (с уменьшением `cooldown` и броском); при срабатывании — `longAction` отменяется, прогресс теряется, начинается бой; после боя `longAction` не возобновляется. Во время паузы/диалога/QTE виртуальные шаги не идут.
- Обязательные/сценарные бои идут независимо от `cooldown`/шанса; после них `cooldown = 20`.
- `longAction` возвращает `'interrupted'` при встрече и `'cancelled'` при `Esc/X`; оба останавливают ветку события.

**Фактическое решение (реализовано, #13; `src/systems/EncounterSystem.ts`):** константы `ENCOUNTER_COOLDOWN = 20`, `VIRTUAL_STEP_MS = 800`; `rollEncounter(state, encounter, encounters, rng, roomId)` возвращает `{ state, monsters }` (при срабатывании сразу ставит `counters.encounter_cooldown = 20`); `virtualSteps(..., elapsedMs, accumulatorMs)` копит реальное время и крутит `rollEncounter` каждые 800 мс (при срабатывании аккумулятор сбрасывается); `pickWeighted(pool, rng)` выбирает random-встречу взвешенно по `weight ?? 1` (порядок пула — порядок `encounters.json`); `randomEncounterPool`/`expandEncounter`/`resetEncounterCooldown`; `when` проверяется общим `conditionsOk` (`Conditions.ts`). `minSteps` — legacy: схема принимает, логика не читает.

### 2.8. `MovementSystem` и двери

- **Шаг** — только успешный вход на новый тайл; поворот — не шаг. Время шага: `moveStepMs = clamp(round(200 − 5 × avgSpd живых активной группы), 120, 185)` (02 §2.3), вычисляется в начале шага; блокировка ввода во время шага.
- **Двери и переходы** — только через взаимодействие (`E/Enter/Z`) с объектом двери/окна/лестницы на тайле перед героем (или текущем). Дверные клетки в карте непроходимы (объект `D`/дверь в стене); `planMove` больше не запускает `exit` при входе на клетку. `RoomDef.exits` остаются декларативным графом (для валидатора и `findInteract`): при взаимодействии с объектом-выходом, если `requires.flag` выполнено (или не задано) — выполняется переход; если не выполнено — ищется interactable-событие на том же объекте (сообщение/алгоритм), иначе «Заперто».
- **Приоритет взаимодействия (02 §2.4):** (1) лежащие предметы на **текущем** тайле; (2) объект/дверь/предмет/interactable на тайле перед героем (`dir`); если на тайле перед героем несколько объектов — первый по данным карты. `pickupFloor`/подбор — через взаимодействие, не шагом.
- **Спавн/переход:** `transitionTo` переносит активную группу в целевой `spawn`, добавляет комнату в `roomsVisited`, сбрасывает? — `encounter_cooldown` не меняется (переход не шаг); `steps` не считаются. При `teleport groups:'all'` — переносятся все живые группы (`spawn` / `otherSpawn`).
- **Скрытые проходы:** тайл/объект `?` блокирован/невидим до флага (`untilFlag` или `exit.requires.flag`); до открытия взаимодействие даёт реплику-заглушку (например, «Стена как стена…»), после — переход.
- **Завал `=`:** статичные непроходимые тайлы; объект `beam` на одном из них с interact-событием `ev_z2_beam` (досягаем из соседней клетки).
- **Автосохранение при гибели** и `GroupWipe` выполняет `Session` после разрешения состояния (см. §2.3).

### 2.9. Сохранение, загрузка, концовки

- `SCHEMA_VERSION = 2`; `SaveSystem`: ключи `game.save.v2.slot1`, `slot2`, `slot3`, `game.save.v2.auto` (отдельные JSON-блобы `{ savedAt, label, state }`), плюс чтение legacy-хранилища `poslednyaya-freska:v1` для одноразовой миграции в v2-ключи. Экспорт/импорт JSON — та же структура.
- **Фактическое решение (реализовано, #8; `src/systems/SaveSystem.ts`):** `SAVE_SLOT_KEYS`/`SAVE_AUTO_KEY`/`SAVE_KEYS`; `readStore` возвращает `SaveStore { slots, autosave, errors }` — ошибки чтения/миграции собираются **отдельно** в `errors`, валидные слоты при этом возвращаются. Legacy-контейнер `poslednyaya-freska:v1` переносится одноразово (`migrateLegacyIfNeeded`): существующие v2-ключи приоритетнее, несовместимый/повреждённый legacy **не блокирует** чтение/запись v2-ключей и остаётся в `localStorage` как резерв (удаляется только после успешной миграции всех записей); нечитаемый v2-ключ также сохраняет legacy-резерв. При ошибке записи (`QuotaExceededError`) частично записанные в этом проходе ключи откатываются. `saveContextFor(content)` строит `knownHeroIds`/`roomEntry`; `SAVE_REJECTED_MESSAGE = 'Сохранение повреждено или создано другой версией'`; `SAVE_KEY` в `core/constants.ts` — legacy-ключ v1 (реэкспортируется как `LEGACY_SAVE_KEY`). `saveToSlot`/`loadSlot`/`autosave`/`loadAutosave` перед операцией вызывают миграцию legacy.
- `MIGRATIONS`: v1→v2 добавляет `storyBag: []`, `counters: { truth_count: 0, encounter_cooldown: 0 }`, `timers: []`, `repaint: {}`, `finalChoice: null`, конвертирует `floorItems` в `Record`, удаляет `stepsSinceEncounter`/`charges`, приводит `groups` к допустимым id/инвариантам; если id героев не найдены в текущем `content.heroes` — сохранение отклоняется с сообщением «Сохранение повреждено или создано другой версией» (старый срез несовместим). Реализовано: миграция `schemaVersion` 0/1 → 2, нормализация групп в канонические `group_a`/`group_b` при миграции, проверка инвариантов 02 §3.1 в `normalizeState`.
- При загрузке проверяются инварианты 02 §3.1; при нарушении — исправление/отклонение с понятной ошибкой; `activeGroupId` не может ссылаться на несуществующую группу.
- Ручное сохранение — только через `SaveScene` из `ev_save_z1`/`ev_save_z3` (3 слота, подтверждение перезаписи, `QuotaExceededError` не ломает игру); из паузы прямой записи нет (пункт «Сохранить» отсутствует/недоступен с текстом 03 §3.3).
- Автосохранение: после победы над `boss_butler`, после разрешения гибели героя/`GroupWipe` (если партия жива), перед `PrototypeEndScene`; не перезаписывает ручные слоты.
- `EndingSystem`:
  - `ending_0` — при `aliveCount === 0` (раньше матрицы концовок; заголовок «Работа не закончена», «Все погибли», текст и статистика по 03 §4.12);
  - `ending_0` не выбирается по `truth_count`/`finalChoice`; в `endings.json` прототипа — `ending_0` (и только он; будущие `ending_*` — полная версия);
  - `PrototypeEndScene` — отдельный экран, не концовка; `EndingResolver` его не выбирает.

---

## 3. Контент и карты

### 3.1. Состав `public/content/*`

- **`manifest.json`**: `schemaVersion: 2` (или `SCHEMA_VERSION = 2`), `mode: "prototype"`, `titleKey`, `startRoom: "z1_porch"`, `groups: [{id:"group_a", members:["gleb","lera","sonya"], spawn:"party_a"}, {id:"group_b", members:["timur","mark"], spawn:"party_b"}]`, `files` + `plan: "content/plan.json"`. `startSlots` — в `heroes.json` (`gleb.startSlots: ["medkit"]`).
- **`heroes.json`**: 5 героев с параметрами 02 §1.2; `uniqueItem`, `startSlots`, `spriteRow` 0..4.
- **`items.json`**: ~~13 позиций~~ → 12 позиций (01 §7.2 и стартовые предметы 02 §1.3; в `items.json` 12 id; см. таблицу §2.4): 5 уникальных (`thermal_lamp`, `flash_camera`, `restorer_kit`, `lockpicks`, `dictaphone`), 3 запасных (`thermal_lamp_spare`, `lockpicks_spare`, `restorer_kit_spare`), 2 сюжетных (`key_parlor`, `kitchen_knife`), 2 обычных (`medkit`, `galoshes`); у каждого `category`, `icon`, `nameKey`, `descKey`, `battleEffect`/`passive`.
- **`monsters.json`**: 4 врага (§2.5) с `pattern`, `ghost`, `kitWeak`, `prayImmune`, `boss`, `noFlee`.
- **`encounters.json`**: 7 записей (§2.7), формат `EncounterDef` (плоский массив).
- **`rooms.json`**: 10 комнат (§3.2), поля: `id`, `nameKey`, `zone` (`"Z1"|"Z2"|"Z3"|"Z4"`/отсутствует для stub), `map`, `onEnter`, `encounter` (новый формат), `savePoint?: boolean`, `exits: [{object,to,spawn,requires?:{flag}}]`, `interactables: [{object,event}]`.
- **`events.json`**: события Z1–Z3 (см. §2.6 и `01` §7.1); все тексты — ключи `ru.json`.
- **`notes.json`**: `note_01`, `note_02`, `note_03`, `fresco_01`, `fresco_02`; поля `kind`, `titleKey`, `bodyKey`, `revealedKey?`, `image?`, `revealedImage?`, `truth?: 0|1`. `truth: 1` у `fresco_01`, `note_02`, `fresco_02`; у `note_01`, `note_03` — 0/отсутствует.
- **`endings.json`**: `ending_0` (`when: { survivors: 0 }`, `titleKey`, `bodyKeys`); `test-saves.json`: тест-сейв для `ending_0` (alive: []).
- **`plan.json`**: прямоугольники/подписи/линки 9 комнат для `MapScene` (`z1_porch`, `z1_vestibule`, `z1_cloakroom`, `z2_corridor`, `z2_kitchen`, `z2_pantry`, `z3_parlor`, `z3_dining`, `z3_east_hall`), зона тумана «Восточное крыло» для `z4_corridor+`; связи комнат; без спойлеров о содержимом.
- **`public/i18n/ru.json`**: пространства ключей — `game.*`, `menu.*`, `ui.*`, `touch.*`, `party.*`, `item.*`, `hero.*`, `monster.*`, `room.*`, `npc.*`, `note.<id>.*`/`fresco.<id>.*`, `ending.*`, `battle.*` (включая имена действий босса и реплики), `qte.*`, `key.*`, `save.*`, `hint.*` (`ui_tut_*`), `door.*`, `ev.<id>.*`/семантические ключи событий; все тексты из `01` §6 и микрокопия `03` §3–§5.

### 3.2. Комнаты Z1–Z3 (+ stub `z4_corridor`)

> **Новое (сюжет §5.0; архитектура, вводная):** канонический реестр полной игры — 22 комнаты: 9 комнат Z1–Z3 входят в прототип, 13 — полная версия (F2/F3). `z4_corridor` — первая комната Z4 из реестра, в прототипе — stub. Состав прототипа не меняется.

Карты — 30×14, координаты ниже соответствуют ASCII-схемам `01` §3–§5. `D`-клетки — двери (непроходимый объект в стене/проёме); `T` — мебель (коллизия); `#` — стена; `.` — пол; `o` — декор/необязательная точка осмотра; прочие символы — объекты.

| Комната | onEnter | Ключевые объекты (координаты из `01`) | Выходы (`exits`) / переходы | Встречи | Сохранение |
|---|---|---|---|---|---|
| `z1_porch` | `ev_intro_porch` | `party_a` (14,12), `party_b` (15,12), декор `o`; дверь `front_door` (13–14,0) → событие `ev_enter_house` (`teleport all`) | нет авто-`exit`; вход в дом — событием | — | — |
| `z1_vestibule` | `ev_intro_vestibule` | `plan_wall` (5,1) `P`; `fresco_01` (13,1) `F`; `save_z1` (24,2) `S`; `equipment_box` (6,8) `I`; `note_01` (21,8) `N`; `front_door` (4,13) — запечатана; спавны `entry` (4,12), `entry_b` (5,12), `from_cloakroom`, `from_corridor` | `door_cloak` (0,5–6) → `z1_cloakroom`; `door_corridor` (29,3–4) → `z2_corridor`, `requires.flag z1_corridor_open`, событие `ev_z1_corridor_door` | — | `save_z1` |
| `z1_cloakroom` | `ev_cloakroom_first` | `wardrobe` (4,1) `C`; `mirror` (12,1) `M`; скамья `o` (15,9) | `door_e` (29,5–6) → `z1_vestibule` | 5% при `tutorial_shadow_done`: `enc_z1_cloakroom` | — |
| `z2_corridor` | `ev_z2_corridor_first` | `beam` (`=` x18,y4–9, объект на непроходимой клетке); `note_02` (12,8); `hook_spare` (6,9) `I`; спавны `from_vestibule` (1,6), `from_kitchen` (7,9), `from_pantry` (23,4), `from_parlor` (28,6) | `door_w` (0,6) → `z1_vestibule`; `door_kitchen` (7–8,10) → `z2_kitchen`; `door_parlor` (29,6) → `z3_parlor`, `requires.flag lock_parlor_open` + `ev_z2_parlor_door`; `door_service` (23–24,3) → `z2_pantry`, `requires.flag z2_pantry_to_corridor_open` + `ev_z2_pantry_service_door` | — | — |
| `z2_kitchen` | `ev_z2_kitchen_first` | печь `T` (4–6,2–3); стол `o` (14,5); `hatch_cellar` (18,10) `K`; `wall_kitchen` (29,11) `?`; спавны `from_corridor` (7,1), `from_pantry` (28,11) | `door_corridor` (7–8,0) → `z2_corridor`; `wall_kitchen` (29,11) → `z2_pantry`, `requires.flag z2_wall_found` + `ev_kitchen_wall` | 8%: `enc_z2_shadow` 50 / `enc_z2_rats` 50 | — |
| `z2_pantry` | `ev_z2_pantry_first` | стеллажи `T` (3–6,2–3 и 17–20,2–3); `pantry_key` (12,5) `I`; спавны `from_kitchen` (7,12), `from_corridor` (23,1) | `door_corridor` (23–24,0) → `z2_corridor` (восток), `requires.flag z2_pantry_to_corridor_open` + `ev_pantry_exit`; `door_kitchen` (7–8,13) → `z2_kitchen`, `requires.flag z2_wall_found` | 8%: те же | — |
| `z3_parlor` | `ev_z3_parlor_first` | `fresco_02` (5,1) `F`; `box_restorer_spare` (23,2) `I`; `note_03` (10,4) `N`; `save_z3` (21,9) `S`; спавны `from_corridor` (1,6), `from_dining` (28,6) | `door_w` (0,6) → `z2_corridor`; `door_dining` (29,6) → `z3_dining` (открыто; событие `ev_z3_to_dining` — алиас/просто exit) | — | `save_z3` |
| `z3_dining` | `ev_z3_dining_enter` | стол `T` (5–20,2–5); `buffet_knife` (11,8) `I`; `chandelier_rope` (20,9) `R`; `boss_spawn` (19,10) `B` (точка выпадения `galoshes`, interactable `ev_galoshes_pickup`); спавны `from_parlor` (1,6), `from_easthall` (28,6) | `door_w` (0,6) → `z3_parlor`; `door_e` (29,6) → `z3_east_hall`, `requires.flag boss_butler_dead` + `ev_z3_to_easthall` | 10% пока `!z3_chandelier_down`: `enc_z3_doll` 50 / `enc_z3_pair` 50; после — 0% | нет (автосейв после босса) |
| `z3_east_hall` | `ev_z3_easthall_first` | `service_window` (14,0) `W`; спавны `from_dining` (1,6), `from_z4` (28,6) | `door_w` (0,6) → `z3_dining` (после `boss_butler_dead`); `door_e` (29,6) → `z4_corridor`, `requires.flag lock_east_open` + `ev_lock_east`; окно — `ev_service_window` (телепорт в `z4_corridor`, spawn `from_window`) | — | — |
| `z4_corridor` (stub) | `ev_proto_end` | только спавны `from_east_hall` (1,6), `from_window` (2,6); простая 30×14 комната-коридор | `door_w` (0,6) → `z3_east_hall`, `requires.flag lock_east_open` | — | — |

Примечания:
- Спавны задаются объектами `type:"spawn"` в карте; `rooms.json`/`events.json` ссылаются на их имена. Для `z1_vestibule` обязательны `entry`/`entry_b` (перенос обеих групп из `z1_porch`).
- `z4_corridor` — не одна из 9 комнат контента, а минимальная комната-финал; в `rooms.json` присутствует, чтобы `teleport`/`exit`/`onEnter` работали штатно; зона в HUD не показывается.
- Двухклеточные двери (`D` в двух соседних клетках) генератор превращает в два объекта с одним именем (оба ведут к одному `exit`/`event`), чтобы взаимодействие работало с любой соседней клетки.
- `B` — точка появления мини-босса / выпадения предмета на полу (`boss_spawn` в `z3_dining`); это проходимый пол, а не коллизия.
- В `z1_vestibule` клетка (13,2) под `fresco_01` (13,1) — пол (ниша/подход к фреске); это единственное отличие от ASCII-схемы `01` §3.2, без него у `fresco_01` нет соседней проходимой клетки.

### 3.3. Формат карт `/ Tiled`

- **Исходник** `content-src/maps/<roomId>.json`: `{ id, width: 30, height: 14, floor: "wood"|"plaster"|"tile", rows: string[14], objects: [{name,type,x,y,trigger?,untilFlag?,repeat?}], allowDisconnectedSpawns?: boolean }`; `type` ∈ `spawn|exit|interact|step`; в `rows` допустимы символы легенды `01` §2.4 (`# . D = ? T S N F I K R B W P o M E`) и шкаф `C` (тайл 11; в гардеробной вместо `W`, см. §8.2); описание формата и символов — `content-src/map-legend.md`. `floor` задаёт базовый тайл слоя `ground` для символов пола: `"wood"` → тайл 0 (паркет), `"plaster"` → 4, `"tile"` → 20 (плитка). `allowDisconnectedSpawns: true` — необязательное расширение для карт с несколькими компонентами спавнов (используется в `z2_corridor`, где завал `=` делит комнату на западную и восточную части); по умолчанию все спавны должны быть достижимы из первого спавна. Точные координаты объектов — из `01` §3–§5; генератор строит по `D`/`?`/`=`/`T` коллизии и объекты.
- **Генератор** `tools/build-maps.mjs` (выделяется из `gen-assets.mjs` или заменяет его карточную часть): пишет `public/maps/<roomId>.tmj` в формате текущих `.tmj` (слои `ground`, `walls`, `objects`; тайлсет `mansion.png`, `firstgid:1`; объекты с `tileX/tileY`, `untilFlag`, `trigger`; `type` объекта) и `src/core/mapIds.ts` со списком id карт для `BootScene`.
  - Проверки генератора: ровно 30×14; все спавны на проходимых клетках; каждый `exit`/`interact` имеет хотя бы одну соседнюю проходимую клетку-подход (объект может находиться в стене/на двери); объект `step` — на проходимой клетке; тайлы `=` и `T` — коллизия; `D` — дверной объект/коллизия (переход только взаимодействием).
  - В `walls` для `D`/`?` используется тайл двери/стены с `collides:true`; в `objects` — объект перехода. `?` до флага может быть скрыт визуально (генератор/сцена рисуют стену, если `untilFlag` не установлен) и/или блокироваться объектом с `untilFlag`.
- **`BootScene`** загружает карты по списку `MAP_IDS` (10 файлов), а не по жёсткому старому списку; `ContentLoader` читает `rooms.json` и `plan.json`.
- Валидатор карт (см. §4): размер 30×14, слои/тайлсет, спавны/объекты, BFS-компоненты проходимости (см. §4.3).

### 3.4. Документы, правда, флаги

**Новое по сюжету (.docx):** время действия — 2005 год (сюжет §1): тексты и реквизит без анахронизмов. `truth_count` в полной игре растёт от 11 записей из 17 (сюжет §3); в прототипе правда у `fresco_01`, `note_02`, `fresco_02` — все три входят в эти 11; порог `truth_count >= 5` для выбора в финале — полная версия. Двери сада (Z5) и подвала (Z7) открываются без отмычек, гибель Сони на них не влияет (сюжет §2); в прототипе этих дверей нет, требование — для контента и режима `full` валидатора (сюжет §8, F5).

**Документы и `truth_count`:**

| id | kind | image | truth | Флаги при первом чтении |
|---|---|---|---:|---|
| `note_01` | note | `art/notes/note_01.png` | 0 | `read_note_01`; `notesFound += note_01` |
| `fresco_01` | fresco | `art/frescoes/fresco_01.png` | +1 | `read_fresco_01`, `record_fresco_01`, `notesFound += fresco_01`, `truth_count +1` |
| `note_02` | note | `art/notes/note_02.png` | +1 | `read_note_02`, `record_note_02`, `notesFound += note_02`, `truth_count +1` |
| `note_03` | note | `art/notes/note_03.png` | 0 | `read_note_03`; `notesFound += note_03` |
| `fresco_02` | fresco | `art/frescoes/fresco_02.png`, `fresco_02_revealed.png` | +1 (только при вспышке) | `read_fresco_02`, `record_fresco_02`, `notesFound += fresco_02`, `truth_count +1`; без `flash_camera` — запись не добавляется |

Максимум прототипа — 3; порог полной игры `truth_count >= 5` не достигается. `record_<id>` ставится один раз (повторное чтение из журнала не меняет счётчик/флаги).

**Основные флаги прототипа (канон `01` §7.1 + служебные):** `front_door_sealed`, `intro_porch_seen` (служебный), `intro_vestibule_seen`, `map_opened`, `read_*`/`record_*` (§3.4), `box_medkit_taken`, `box_spare_taken`, `tutorial_shadow_done`, `z1_corridor_open`, `cloakroom_seen`, `cloakroom_mirror_seen`, `z2_corridor_seen`, `z2_plaster_trap_done`, `z2_beam_seen` (при необходимости), `lockpicks_spare_taken`, `lock_parlor_open`, `z2_pantry_to_corridor_open`, `z2_kitchen_seen`, `z2_wall_found`, `z2_pantry_seen`, `key_parlor_taken`, `z3_parlor_seen`, `restorer_kit_spare_taken`, `z3_dining_seen`, `kitchen_knife_taken`, `z3_chandelier_cut`, `z3_chandelier_down`, `boss_butler_intro_seen` (служебный), `boss_butler_dead`, `galoshes_taken`, `z3_easthall_seen`, `lock_east_open`, `z3_service_window_used`, `proto_end_seen` (служебный), `hero_<id>_dead` (ставится `killHero`).

**Флаги смерти героев:** `hero_gleb_dead`, `hero_lera_dead`, `hero_timur_dead`, `hero_sonya_dead`, `hero_mark_dead` — выставляются `PartySystem.killHero`; условия `heroDead`/`flag` читают их эквивалентно.

### 3.5. Тексты и ассеты

**Новое по арт-библии (.docx):** палитра — 16 цветов окружения + 3 цвета крови (арт-библия §3): кровь `#8E1F24` / `#4A1418` / `#B8323A` — только кровь, урон и HP; фиолетовый №15 — только перекраска и призраки; в обычном слое 6–8 цветов на зону. Смерть и кровь 18+ (§1.1): гибель героя 5–6 кадров — и в бою, и от ловушки; последний кадр = `hero_<id>_corpse.png` (24×16); декали крови 16×16. Это входит в чек-лист ассетов прототипа (§8) и требуется 01 §5.2 (люстра), §6.6 (штукатурка), 02 §3.8, 03 §4.10. Утверждённый референс внешности героев — «Герои — концепт (итог).jpg» (§5). Звук и музыка — §9. #31 (палитра) закрыт как not planned и не внедрён; анимация гибели (6 кадров по 90 мс), трупы `hero_<id>_corpse` 384×256 и декали крови 256×256 подключены в #32 (§8.2).

- Все сцены, записки, фрески, реплики, названия комнат/героев/предметов/монстров, подсказки, боевой лог, ошибки — в `public/i18n/ru.json`. Сцена/контент не содержат русских строк в коде.
- Ассеты: `art/sprites/heroes.png` (5 героев × 4 направления), `art/portraits.png` (5 героев, 3 выражения — обычный/испуг/раненый; ~~в прототипе допустим 1 базовый + рамка~~ → 15 портретов: 5 героев × 3 выражения (арт-библия §8; 03 §2.4); исторически `portraits.png` был 5 кадров 32×40; #33 (48×48) закрыт как not planned, три выражения реализованы в #61. Текущий лист — `portraits.webp` 960×576, 5×3 кадров 192×192, выражения `normal`/`scared`/`hurt` (`план-х16.md`)), `art/icons.png` (13+ иконок 16×16), `art/sprites/{wet_shadow,mold_rat,rag_doll,boss_butler}.png` (boss_butler 80×80 или 64×64 с масштабом), `art/notes/note_01..03.png` (160×200), `art/frescoes/fresco_01.png`, `fresco_02.png`, `fresco_02_revealed.png` (320×180), `tilesets/mansion.png` (тайлсет усадьбы: дерево/штукатурка/кафель, без бирюзовых полов), аудио `amb_z1`, `amb_z2`, `amb_z3`, `sfx_camera`, `sfx_ui_move`, `sfx_ui_confirm`, `sfx_ui_deny`, `sfx_hit`, `sfx_heal`, `sfx_truth`, `sfx_death`, `ui`, `battle`, `explore` (имена файлов — на усмотрение реализации, но единый список в `PrototypeSpec.ASSETS` (создан в #17, `src/systems/PrototypeSpec.ts`) для валидатора и `BootScene`). Живописные контракты после PR #77: портреты 960×576, записки 640×800, фрески 1280×720, маркеры 128×128, трупы 384×256, декали 256×256 (`public/art/world/*`).
- Шрифты по 03 §2.2: Pixelify Sans, Press Start 2P, PT Serif (self-hosted; текущий `@fontsource/pt-sans` заменяется/дополняется); тема `src/ui/theme.ts` приводится к палитре ~~03 §2.3~~ → арт-библии §3 (номера цветов в 03 §2.3 считать по арт-библии; расхождения — §8.2; #31 закрыт как not planned).
- Звук: `AudioBus` расширяется ключами из `01`/`03`; критические звуковые подсказки дублируются визуально; есть громкость/отключение (минимум — существующий mute + новые ключи).

---

## 4. `ContentValidate` v2

### 4.1. CLI и режим `prototype`

- `ValidateOptions`: `{ fileExists(path): boolean; mode?: 'prototype' | 'full' }`; по умолчанию `mode` берётся из `content.manifest.mode` (`"prototype"`), CLI поддерживает `--mode prototype|full` (и короткий `--prototype`).
- **Новое (архитектура, «Валидатор контента»):** у валидатора два режима — `prototype` (E2) и `full`. Режим `full` (обвалы Z8 и `coal_chute`, двери Z5/Z7 без отмычек, уязвимость финального босса, все `ending_0`…`ending_5`) — полная версия (сюжет §8, F5). Сейчас ~~`ContentValidate` принимает только `mode: "prototype"`~~ → CLI (`tools/validate-content.ts --mode prototype|full`) и `ContentMode` принимают и `full`, но для `full` выполняются только общие проверки (`validateGeneric`); проверки прототипа запускаются лишь при `prototype` (`ContentValidate.ts` стр. 931–933), проверок режима `full` пока нет.
- `tools/validate-content.ts`: читает `public/`, вызывает `validateContent(content, { fileExists, mode })`, печатает ошибки и итог `content ok: N rooms, M events, K endings, … (mode prototype|full)` (`formatSummary` также выводит heroes/items/monsters/encounters/notes/test saves). Ненулевой exit при ошибках.
- `package.json` (исторический статус W1–W7): `"validate-content"`, `"validate-content:full"`, `"build:maps"`. Скрипт `"gen:assets"` из #7 больше не существует: на `main` @ `bc4b2f8` звук генерирует `"gen:audio": "node tools/gen-assets.mjs"` (#47), арт скриптом не перезаписывается.
- `BootScene` вызывает `validateContent(content, { fileExists: () => true, mode: content.manifest.mode })` (в браузере файлы уже загружены; для ассетов — проверка по manifest/списку).
- `PrototypeSpec.ts` (~~создаётся в **W5**, до этого файла в репозитории нет и ни одна закрытая Issue его не называет; в W1 он не входил~~ → создан в #17 (§0.2, `main` @ `a5ee46d`)) — единый канонический список: герои, комнаты (9 + `z4_corridor`), предметы, монстры, встречи, обязательные события, goal-флаги, документы с `truth`, точки сохранения, ассеты, `HINT_IDS`. В `mode: 'prototype'` валидатор требует наличие всех канонических id и отсутствие старых id среза (`lev`, `lighter`, `soot`, `hall`, `fresco_truth_seen`, `ending_five` и т. п.). ~~До W5 соответствующие проверки живут в текущем `ContentValidate`/тестах среза.~~ → проверки по `PrototypeSpec` выполняет `ContentValidate` v2 (#17).
- **Остаток W1 по плану (закрыт в W5, #35):** `PlanSchema` (прямоугольники/подписи/линки комнат, зона тумана), загрузка `content/plan.json` в `ContentLoader` (`ContentDB.plan`) и проверки плана в валидаторе (`PlanSchema`, все 9 комнат Z1–Z3, симметричные связи, зона тумана Z4+) сделаны.

### 4.2. Статические проверки (расширение существующих)

1. **Идентификаторы/ссылки:** уникальность id всех сущностей; ссылки групп/героев/предметов/монстров/встреч/записок/событий/комнат/спавнов/выходов/интерактивных объектов; все события использованы; все `qte.id` имеют тексты `qte.<id>`; все `speaker` разрешаются (герой/narrator/$active/npc/monster); все `onEnter` существуют; `EndingSystem` тест-сейвы.
2. **Схемы:** Zod-валидация всех JSON (включая новые поля); `manifest.mode`; `SCHEMA_VERSION`.
3. **Карты:** для каждой комнаты — файл существует, 30×14, тайлы 16, слои `ground/walls/objects`, тайлсет; спавны на проходимых клетках; объекты `exit`/`interact` имеют подход; `step` на проходимой клетке; `rooms.json` ссылается на существующие объекты; `exits` не ведут в никуда; спавны существуют. **Не** требовать «exit не в стене» — двери в стенах допустимы; проверять достижимость подхода.
4. **Тексты:** все ключи `nameKey/descKey/titleKey/bodyKey/revealedKey/ending.*/say.text/qte.*/battle.*/hint.*` есть в `ru.json`; запрещённые слова (`sweet home`, `sweethome`, `mamiya`, `kazuo`, `ichirou`, `tagashi`, `capcom`, а также «оригинал» в UI-текстах по 03 §1.3) отсутствуют.
5. **Ассеты:** все `note.image`, `note.revealedImage`, фрески, спрайты монстров, карты, шрифты/аудио из `PrototypeSpec.ASSETS` (W5) существуют (`fileExists`).
6. **Контент-правила:** `notes.json` — ровно 3 документа с `truth: 1` (`fresco_01`, `note_02`, `fresco_02`), 2 без (`note_01`, `note_03`); для truth-документов в событиях есть `record_<id>` и `incCounter truth_count` (и нет для `note_01`/`note_03`); `boss_butler` encounter `noFlee: true`, `tutorial` у `enc_tutorial_shadow`; `qte_plaster` (1500 мс) в событиях `z2_corridor`; `qte_chandelier` (1200 мс); `z2_corridor` имеет `qte_plaster`; `ev_service_window` содержит `longAction` с `fastDurationMs` и не требует героя; `ev_chandelier_rope` содержит приоритетные ветки 600/900/900/4000 мс; сохранения — `z1_vestibule`/`z3_parlor` и события `ev_save_z1`/`ev_save_z3`; `z3_dining` восточный выход требует `boss_butler_dead`; `lock_east` требует `lock_east_open`; `ev_proto_end` в `z4_corridor`.
7. **Встречи:** все `monsterId` существуют; таблицы/веса корректны; комнаты с `chancePercent>0` имеют хотя бы одну random-встречу с этой комнатой; комнаты с 0% — не имеют `encounter` или имеют `chancePercent:0`; условия `when` ссылаются на существующие флаги/условия.
8. **Инварианты групп/героев:** 5 героев, стартовые группы 3+2, каждый герой в одной группе, уникальные предметы не совпадают, `startSlots` — валидные `normal`-предметы (или допустимые), `uniqueItem` у героя — `category:'unique'`.
9. **Ассеты/тексты UI-подсказок:** все `ui_tut_*` из 03 §5 имеют ключи в `ru.json` и определены в `tutorial.ts` (проверка через `PrototypeSpec.HINT_IDS`; ключи в `ru.json` есть, но текущий `PrototypeSpec.HINT_IDS` содержит 16 из 38 id 03 §5 — дополнить в W6/#36 вместе с `tutorial.ts`).

### 4.3. BFS-валидатор проходимости для 31 непустого подмножества живых героев (режим `prototype`)

**Цель:** для каждого `S ∈ 2^{gleb,lera,timur,sonya,mark} \ {∅}` (31 вариант) доказать, что прототип проходим от старта до экрана конца прототипа без условий, требующих конкретного героя/размера группы.

**Двухуровневая модель:**

1. **Тайловый BFS по комнатам (компоненты проходимости).**
   - Для каждой карты строится сетка проходимости по `runtime.blocked` (стены, мебель, `=`, дверные клетки `D`, объекты с `untilFlag`, ~~которые считаются непроходимыми при закрытом флаге~~ → клетки которых непроходимы всегда (см. следующий пункт); скрытые проходы — объекты/стены).
   - BFS разбивает проходимые клетки на компоненты связности (4-соседство). ~~Компоненты статичны относительно флагов (двери/переходы открываются взаимодействием с соседней клетки, а не ходьбой по двери).~~ → Компоненты статичны: клетка объекта с `untilFlag` всегда считается непроходимой (консервативно, независимо от флага), а флаг учитывается только на втором уровне — выход с `untilFlag` используется, когда флаг уже есть в фактах. Двери/переходы открываются взаимодействием с соседней клетки, а не ходьбой по двери (так в `PrototypeValidator.ts`: `isStaticBlocked`, `exitUntilFlags`).
   - Для каждого объекта карты вычисляются **approach-компоненты**: для `exit`/`interact`/`step` — компоненты соседних проходимых клеток (для объектов на проходимой клетке — её компонента). Для спавна — компонента клетки спавна.
   - Проверка: у каждого обязательного объекта/выхода есть approach-компонента; у спавнов — компонента; завал `=` реально разделяет коридор на западную и восточную компоненты `z2_corridor` (и восточная достижима только через `z2_kitchen → z2_pantry → service door`).
2. **BFS/фикспойнт достижимости по компонентам и фактам для каждого `S`.**
   - Начальные факты: живые герои = `S`; `flags` включает `hero_<h>_dead` для `h ∉ S`;held-предметы = `uniqueItem` живых героев `S` + их стартовые слоты (`medkit` у Глеба, если `gleb ∈ S`); `storyBag = ∅`; `notes = ∅`; активные компоненты = компоненты спавнов `party_a`/`party_b` в `z1_porch`.
   - **Правила вывода (фикспойнт до изменения):**
     - **Переходы-двери:** если approach-компонента объекта `exit` в комнате `R` достижима и `requires.flag` выполнено (или отсутствует) → компонента спавна `spawn` в целевой комнате достижима.
     - **Телепорты событий:** если ветка события выполнима и содержит `teleport` → добавляются компоненты спавна(ов) целевой комнаты (`active`/`all`).
     - **События/интерактивные объекты:** если approach-компонента объекта достижима и условия ветки выполнены (с учётом `if`/`elseIf`/`else` и вложенных `if`-действий) → применяются гранты: `setFlag`/`clearFlag` (монотонно, `clearFlag` для ключей/расходников не влияет на достижимость), `incCounter`, `addNote`, `giveItem` (`bag` → item в `storyBag`/held; `slot` → учитывается при `groupHasFreeSlot`; `floor` — опционально), `runEvent` (рекурсивно добавляет правила), `startBattle` (считается победой для любого непустого `S`: сценарии/босс проходимы по 02 §6; поражение не моделируется, так как проверяется существование прохождения), `longAction` (считается успешным; отмена/прерывание — не обязательный путь).
     - **`onEnter`/`onBecomeActive`:** если достижима любая компонента комнаты (или её спавн), enter-событие комнаты может выполниться; повторный вызов при переключении групп моделируется тем же правилом (флаги защищают от повторов).
     - **Подбор предметов:** поднятые `unique`/`spare`/`story` → `storyBag`; `normal` — не обязательны для критического пути; мёртвые герои из `S` считаются мёртвыми с самого начала, их уникальные предметы **не** доступны автоматически (иначе запасные предметы были бы не нужны); доступны только предметы из событий/контейнеров (запасные, ключ, нож).
   - **Семантика условий:** `flag`/`flagNot` по текущему множеству фактов; `hasItem`:
     - `bag` → `storyBag`;
     - `group` → `storyBag` или предметы любого живого героя `S` (игрок может сделать его группу активной; для проверки существования этого достаточно) — без `floorItems`;
     - `any` → `storyBag` или предметы любого живого героя `S`;
     `heroAlive`/`heroDead` — по `S`; `groupHasFreeSlot` — истинно, если у любого живого героя `S` меньше 2 обычных предметов (медикаменты можно расходовать; при необходимости учитывать `medkit` как расходник) — для критического пути несущественно; `anyOf`/`allOf`/`not` — рекурсивно.
   - **Условия ветвлений:** для `if/elseIf/else` каждая ветка компилируется в правило с условиями ветки (плюс отрицания предыдущих веток); вложенные `if` внутри `then` — дополнительные правила, применяемые в том же порядке; `say`/`fx`/`openNote`/`openFresco` грантов не дают, но `read_*`/`record_*` ставятся явными действиями.
   - **Цель для каждого `S`:** достижимы (в фактах) все обязательные milestone-флаги/комнаты: `front_door_sealed`, `intro_vestibule_seen`, `z1_corridor_open`, `read_note_01`, `tutorial_shadow_done`, `z2_plaster_trap_done`, `z2_wall_found`, `z2_pantry_to_corridor_open`, `lock_parlor_open`, `boss_butler_dead`, `lock_east_open`, `z3_service_window_used` или `z4_corridor` достижима, `proto_end_seen` / действие `prototypeEnd`; все 9 комнат достижимы (включая необязательную `z1_cloakroom`); `z4_corridor` достижим. Проверяется, что для каждого `S` находится хотя бы один путь с этими фактами.
   - **Запреты на критическом пути:** в `PrototypeSpec`/валидаторе отдельно проверяется, что ни одно обязательное для milestone событие/условие не использует `heroAlive` конкретного героя, `groupHasFreeSlot` как обязательное, `aliveCount >= 2`, `groupSize >= 2`, `anyOf` с героем и т. п.; 31-подмножественный прогон является исчерпывающей проверкой этого требования.
   - **Спецпроверки по гибели владельцев:**
     - `gleb ∉ S` ⇒ достижим `thermal_lamp_spare` (ящик `z1_vestibule`) и `z2_wall_found` достижим без тепловизора (через `longAction` 5000 мс);
     - `sonya ∉ S` ⇒ достижим `lockpicks_spare` (`z2_corridor`, крючок) или `key_parlor` (кладовая) → `lock_parlor_open`;
     - `timur ∉ S` ⇒ достижим `restorer_kit_spare` (`z3_parlor`, ящик под лесами) и `boss_butler_dead` достижим (в том числе без набора — обычными атаками);
     - `lera ∉ S` ⇒ `fresco_02` не требуется для milestone (достижимость не зависит от `read_fresco_02`).
   - **Реализация:** модуль `src/systems/PrototypeValidator.ts` (или секция `ContentValidate.ts`), вызываемый из `validateContent` при `mode === 'prototype'`; фикспойнт по правилам до стабилизации (лимит итераций ≥ 200); на каждое подмножество — понятная ошибка вида `prototype BFS: subset [gleb,mark] cannot reach boss_butler_dead` с перечнем недостающих фактов. Валидатор обязан быть быстрым (< ~1 с) и детерминированным.

### 4.4. Дополнительные проверки валидатора

- `qte_plaster`: `keys` включает `Space`/`Enter`, `windowMs: 1500`; `qte_chandelier`: `windowMs: 1200`; урон при провале — `6`/`10` по `leader` без DEF (проверка контента по действиям `onFail`).
- `boss_butler` встреча: `noFlee: true`, `enemies` = `boss_butler ×1`; у монстра `boss:true`, `kitWeak:true`, `prayImmune:true`, `pattern:'butler'`.
- `ev_service_window`: `longAction` с `fastDurationMs: 1200`/`durationMs: 4000`, `interruptOnEncounter: false`; не требует второй группы в условиях.
- Все `hero_<id>_dead` условия ссылаются на существующих героев; `hero_<id>_dead` флаги выставляются `PartySystem` (тест).
- Старые id/флаги/герои/предметы/монстры в `mode: 'prototype'` запрещены (защита от остатков среза).
- `z1_porch` старт: обе группы в `z1_porch`; `z1_vestibule` имеет `entry`/`entry_b`; `z1_porch` допускает перенос всех групп (событие с `teleport groups:'all'`).
- Карты: `z2_corridor` западная и восточная части не соединены внутри комнаты (BFS-компоненты), восточная часть достижима через `z2_kitchen → z2_pantry → service door`; все двери имеют подход; `z4_corridor` — 30×14.

### 4.5. Тесты валидатора

- `tests/content/validate.test.ts`: валидный контент → 0 ошибок; 31 подмножество → все проходят; мутация «убрать запасной тепловизор/крючок/набор/ключ» → валидатор ловит соответствующее подмножество; мутация «условие heroAlive на критическом пути» → ошибка; мутация «qte_plaster 1000 мс» / «boss noFlee false» → ошибка; `mode:'full'` не включается в прототипе.
- `tests/content/maps.test.ts`: генератор карт детерминирован; размеры/спавны/подходы; компоненты `z2_corridor`.
- `tests/content/playthrough.test.ts`: сценарный проход (см. §7, волна G) — все флаги, `truth_count = 3`, `boss_butler_dead`, `lock_east_open`, `PrototypeEnd`, `ending_0` при всех погибших.

---

## 5. UI и сцены (необходимое для прототипа)

### 5.1. Режимы, сцены и приоритет ввода

**`Session.mode`:** `explore | dialog | doc | qte | longAction | battle | menu | inventory | groups | journal | map | save | pause | settings | prototypeEnd | ending`.
**Сцены:** `Boot`, `Warning`, `Title`, `Explore`, `UI` (HUD/диалог/тосты/`longAction`), `Document`, `QTE`, `Battle`, `Map`, `Journal`, `Group`, `Inventory`, `Save`, `Pause`, `Settings`, `PrototypeEnd`, `Ending`. `flow.ts` (`PLAY`-список) и `main.ts` обновляются; переходы между сценами — по `Session.mode` и событиям `EventBus`.

**Приоритет ввода (03 §3.3):** системное затемнение/переход → QTE (только `Space`/`Enter`; любая другая клавиша — провал; на тач — «Нажать!») → модальный экран → диалог/сцена (`E/Enter/Z`; `Esc/X` в обязательных сценах не пропускает; `ev_cloakroom_first` — `autoMs`/«Далее») → `longAction` (`Esc/X` отменяет; движение и `Enter/I/J/G/M/Tab` заблокированы) → исследование (`E/Enter/Z` — взаимодействие/осмотр, `Tab` — переключение связки только при `intro_vestibule_seen` и двух живых группах, `G` — группы, `I` — инвентарь, `J` — журнал, `M` — карта после `map_opened`, `Esc/X` — пауза; стрелки/WASD — шаг/поворот).
`InputAdapter`: Confirm = `Enter`/`Z`, `E` — алиас подтверждения/осмотра (`isConfirm` без E; в меню/исследовании — `isConfirmOrInteract`), Cancel = `Esc`/`X`, QTE = только `Space`/`Enter` (E/Z — провал), `Tab`, `G`, `I`, `J`, `M`. `touchControls`: подписи «Действие», «Связка», «Инвентарь», «Журнал», «Карта», «Пауза/Назад», «Нажать!»; большие зоны ≥44 CSS px.

### 5.2. `ExploreScene` и HUD

- Карта 30×14 = 480×224 (смещение 0,0), HUD-полоса `y=224..269` (46 px). Камера не скроллится. Переход комнаты — затемнение 250 мс + проявление 250 мс; во время перехода ввод заблокирован, встреча не бросается.
- `ExploreScene`: рисует тайлы `ground/walls`, объекты, спрайты героев (активная группа — полный цвет, неактивная в той же комнате — отдельный маркер/полупрозрачность), лежащие предметы, маркеры интерактивных объектов/цели, трупы и декали крови текущей комнаты из `state.deaths` (384×256 и 256×256, #32), анимацию гибели по событию `death`, эффекты (вспышка `fx flash`, затемнение). Не применяет правила.
- `UIScene` HUD исследования (03 §3.1): верхняя строка «Связка A/B · активна» и `Z{1|2|3} · {комната}`; карточка связки (до 3 живых героев: мини-портрет, имя, HP-полоса, число HP); чип `Tab · B/A` только при двух живых группах и `intro_vestibule_seen`; нижняя полоса с контекстным действием и чипами `I Инвентарь`, `J Журнал`; тост-уведомления (включая «Правда +1 · запись в журнале» после закрытия документа); индикатор «Сохранение…».
- `longAction` UI: в нижней полосе — заголовок действия, полоса прогресса, оставшееся время (`2,4 с`), «Esc/X — отменить», предупреждение «[!] Может прервать бой» при `interruptOnEncounter`. `Session` ведёт таймер по реальному времени, каждые ~800 мс делает виртуальный шаг встречи; по завершении/отмене/прерывании возвращает результат в `EventRunner`. При отмене ресурсы не тратятся; прерывание встречей отменяет прогресс и запускает бой.
- Диалог/сцена (03 §4.2): нижняя зона `y=224..269` на базе W1–W7, портрет 48×48. Вопрос В.1 (портрет 48×48 не помещался в полосу 46 px при экране 480×270) закрыт переходом на ×16 и живописный стиль: показ портрета в диалоге 128×160, полоса HUD 184 px (`план-х16.md`). Имя спикера, текст; реплики мёртвых героев пропускаются; `ev_cloakroom_first` закрывается по `autoMs`/«Далее». `say` с длинным текстом разбивается на страницы; `narrator` — без имени/портрета.
- `DocumentScene`: обновляется под 03 §4.3: записка 160×200 (`art/notes/note_XX.png`), фреска 320×180 (`fresco_01.png`, `fresco_02_revealed.png` для раскрытой) — после #50/#62 показ ×4: живописные WebP-записки 640×800 и фрески 1280×720, PT Serif, прокрутка длинного текста, правая колонка (заголовок, тип, статус «Добавлено в журнал», бейдж «Правда +1» при первом чтении, подпись, «Закрыть»); `openFresco` с `revealed:false` не открывает документ для `fresco_02` (событие показывает только ремарку/визуал). Повторное чтение из журнала — без бейджа/тоста. Подложка 72%, HUD скрыт.
- `fx`: `Session`/`ExploreScene` обрабатывают `flash` (белый кадр 2–3 кадра, учитывать настройку «Уменьшить вспышки») и `fade` (затемнение) без изменения правил.

### 5.3. `MapScene` (план усадьбы)

- Открывается `M` после `map_opened`; до флага — отказ «Сначала найдите план усадьбы на стене» (03 §3.3, §4.5).
- Данные — `content/plan.json`: 9 комнат Z1–Z3 с контурами/названиями, связи, зона тумана «Восточное крыло» / `?` для Z4+ (без деталей). Не посещённые комнаты — серый контур/«?» (кроме `z4_corridor` — всегда туман), посещённые — название/контур; текущая комната активной связки — рамка; маркеры активной (A/B/точка) и второй живой связки (другая форма/буква) в посещённых комнатах. Без предметов/врагов/быстрого перемещения.
- `ev_plan_wall`: реплика/подсказка → `setFlag map_opened` → `openMap` (первое открытие сразу, без повторного `M`); закрытие `M`/`Esc/X`; позже `M` открывает снова.

### 5.4. `JournalScene`

- `J` в исследовании (не в бою/QTE/диалоге/`longAction`/документе); вкладки «Записки (n)», «Фрески (n)», «Кассеты (n)» (в прототипе неактивная заглушка «Кассеты появятся в полной версии»). Список найденных (канонический порядок), превью, кнопка «Открыть» → `DocumentScene` в режиме повторного чтения; «Правда: X / 3» и «в полной игре — X / 11»; пустые состояния из 03 §4.4. В журнале нет карты/целей/подсказок прохождения.
- `notesFound` содержит id найденных записей/фресок; `truth_count` берётся из `counters`.

### 5.5. `GroupScene`, `InventoryScene`, `SaveScene`, `PauseScene`, `SettingsScene`

- **`GroupScene` (`G`):** открывается при `intro_vestibule_seen`; иначе подсказка «Сначала осмотритесь в вестибюле» и экран не открывается. Две карточки «Связка A»/«Связка B» (портреты 24×24, имена, HP, уникальный предмет, комната/позиция, бейдж «активна»); одна карточка при одной группе; блок «Потери» (серые портреты с трещиной); операции «Сделать активной», «Передать героя», «Разделить» (только одна группа и ≥2 живых), «Слить группы» (одна комната, сумма ≤3), «Закрыть»; тексты отказов 03 §3.3/§3.9; `Tab` внутри экрана не используется. Операции не тратят шаг/не меняют `encounter_cooldown`.
- **`InventoryScene` (`I`):** вкладки «Герои» (карточки живых героев активной группы: портрет, HP, уникальный предмет, 2 слота; детали предмета; «Применить» только для `medkit` при hp < maxHp) и «Сюжетный мешок» (сетка иконок, детали, пометка «в бою доступен только действующему герою», пустое состояние). `medkit`: +15 HP, расход слота, запрет при полном HP; «Нет свободного слота…». Заменяет старую панель инвентаря в `UIScene`.
- **`SaveScene`:** открывается только `ev_save_z1`/`ev_save_z3` (`openSave`); заголовок «Сохранение», 3 слота (дата/время, время игры, активная связка), «Сохранить»/«Перезаписать?», «Закрыть»/`Esc/X`; «Сохранено» 1,5 с; при ошибке `localStorage` — сообщение 03 §3.3, игра продолжается. Загрузка — с титульного экрана/экранов концовок (см. §5.8).
- **`PauseScene` (`Esc/X`):** «Продолжить», «Инвентарь» (если доступен), «Журнал», «Карта» (если `map_opened`), «Настройки», «Управление», «Выйти в меню» (подтверждение, предупреждение о несохранённом прогрессе); без прямой записи сохранения. В бою — только «Продолжить»/«Настройки»/«Управление»/«Выйти в меню».
- **`SettingsScene`:** настройки 03 §8.1 (громкость, скорость текста, обучающие подсказки, увеличенное окно QTE +50% (2250/1800), уменьшить вспышки/анимации, тряска, контрастный фокус, предупреждение при запуске; язык — заглушка «русский», открытый вопрос E6 — §8.1 п. 2), хранятся отдельно от сейвов; «Сбросить настройки» не трогает сейвы/UI-флаги обучения. Логика настроек — `src/ui/settings.ts` (W6).
- **`tutorial.ts`:** UI-флаги `ui_tut_*` в `localStorage` вне `GameState`, сбрасываются новой игрой и кнопкой «Показать подсказки снова»; каталог подсказок 03 §5 (id, триггер/предикат по состоянию, текст-ключ, условие скрытия, одноразовость). Подсказки необязательны и не блокируют, не показываются в QTE/диалоге/бое/модалках (кроме разрешённых строк лога боя), адаптируются к составу (живые герои, `storyBag`, вторая связка). При отключённых подсказках остаются подсказки клавиш QTE и критические тексты событий. Файлы `src/ui/tutorial.ts` и `src/ui/settings.ts` — W6.

### 5.6. `QTEScene`

- Оверлей поверх `ExploreScene`; на время QTE исследование/встречи/`longAction` стоят; HUD затемнён на 60%, ввод HUD заблокирован; модалки/пауза недоступны.
- Окно: `qte_plaster` — 1500 мс, `qte_chandelier` — 1200 мс (с настройкой +50% — 2250/1800); клавиши `Space`/`Enter`; на тач — большая кнопка «Нажать!»; одна попытка; **свежее нажатие** (игнорировать удержание/автоповтор; нажатие, начатое до появления оверлея, не засчитывается); любая другая клавиша (включая `Z`, `Esc`, `X`, стрелки) — немедленный провал; клик/тап вне кнопки игнорируется (таймер идёт).
- Таймер по реальному времени (`performance.now()`), не по FPS/тикам сцены; визуал: панель, заголовок (`qte_plaster` — «Успеть отойти!», `qte_chandelier` — «Отскочить!»), полоса с маркером/зелёной зоной, таймер `1,5 с`, подсказка клавиш, баннер «УСПЕХ»/«ПРОВАЛ» 250 мс. Поведение при потере фокуса вкладки (`visibilitychange`/`blur`) — открытый вопрос E6 (§8.1 п. 4); звуковые подписи QTE — §8.1 п. 3.
- Результат `success`/`fail` возвращается в `EventRunner`; урон применяется `onFail`-действиями события (`damage leader 6/10` без DEF), анимация гибели и `GroupWipe` — по общим правилам; QTE само урон не наносит. Флаги `z2_plaster_trap_done`/`z3_chandelier_down` уже стоят до показа/обработки `GroupWipe`; повторное QTE после `GroupWipe` не запускается.

### 5.7. `BattleScene` (480×270)

- Компоновка 03 §4.10: фон комнаты/зоны затемнён; враги 64×64 (босс 80×80); до трёх карточек героев с портретами/HP; верхняя строка порядка хода по SPD (герои раньше врагов при равенстве); плашка цели (имя, HP, статусы `seams_open`/`lockDown`/`dazed`/`stunned`); лог (2 строки, русские имена действий); панель команд «Атака», «Предмет», «Молитва», «Бегство».
- «Бегство» скрывается полностью при `noFlee`/боссе. «Предмет»: список только доступных действующему герою (`uniqueItem`, его `slots`, `storyBag`); пассивные предметы серые с подписью «пассивный»; активные — `flash_camera`, `lockpicks`/`lockpicks_spare`, `dictaphone`, `medkit`; выбор цели/союзника; `medkit` только при hp < maxHp; отмена — без траты действия.
- Боевой лог: русские строки 03 §4.10 (действия босса «Серебряный поднос», «Пыль в глаза», «Замах подносом», «Скрип швов», реплики босса по триггерам, «Молитва не действует», «Швы раскрыты: DEF 1», «Толстая шкура…»). Подсказки боя (`ui_tut_battle_basic`, `ui_tut_battle_after_first`, `ui_tut_flee`, `ui_tut_boss_intro`, `ui_tut_boss_no_kit`, `ui_tut_boss_seams`) — строки в логе/плашке по 03 §5, не блокируют.
- Победа: обычный бой — «Победа» 600 мс → возврат в `Explore` на тот же тайл, `cooldown = 20`; босс — короткая плашка/без неё → `ev_boss_butler_victory` в исследовании (сцена, флаг, галоши, автосейв); никаких наград в случайных боях. Поражение/`GroupWipe` — 03 §4.12: анимация гибели 5–6 кадров (90 мс/кадр), серый портрет/трещина, сообщение «{Имя} погиб», переключение связки или `ending_0`.
- Ввод: `E/Enter/Z` — подтвердить/выбрать, стрелки/WASD — перемещение, `Esc/X` — назад/пауза, клик/тап — прямое действие; после подтверждения ввод блокируется до конца анимации/лога (≤600 мс).

### 5.8. `PrototypeEndScene` и `EndingScene`

- **`PrototypeEndScene`** (новый, `prototypeEnd`): заголовок «Конец прототипа»; текст 01 §6.9; статистика: время `мм:сс` (≥60 мин — `ч:мм:сс`), «Правда: X / 3» + «в полной игре — X / 11», найденные записи `n / 5` и список названий, выжившие (канонический порядок Глеб, Лера, Тимур, Соня, Марк), погибшие (или «Никто»), босс «Дворецкий из пакли — побеждён» (если `boss_butler_dead`). Кнопки: «В меню» (→ `TitleScene`, автосейв не удаляется), «Загрузить сохранение» (список `auto` + слоты 1–3, подтверждение загрузки, «Назад»). В основном состоянии `Esc/X` игнорируется. Показывается только если жива хотя бы одна группа; при `alive = 0` — `ending_0`. Строка автосохранения (показывать ли «Сохранено»/время/метку автосейва) — открытый вопрос E6 (§8.1 п. 6).
- **`EndingScene` (`ending_0`):** «Работа не закончена» / «Все погибли» / «Дом не отпустил никого. Фреска осталась незаконченной»; статистика (время, «Правда: X / 3» + подпись, выжившие «Никто», погибшие — все пятеро, босс побеждён/не побеждён); кнопки «В меню», «Загрузить сохранение». `EndingResolver` возвращает `ending_0` при `alive = 0` до матрицы концовок; `truth_count`/`finalChoice` на выбор `ending_0` не влияют.
- **`TitleScene`/`WarningScene`:** предупреждение 18+ при каждом запуске страницы (один раз за сессию) с кнопками «Продолжить» / «Настройки доступности»; титул 03 §4.1: «Новая игра», «Продолжить» (только при наличии `game.save.v2.auto`), «Загрузить», «Настройки», «Управление»; карточки слотов/автосейва с датой/временем/временем игры/составом; «Загрузить»/«Удалить»; экспорт/импорт JSON (`lastfresco-save-*`), подтверждение новой игры при наличии сейвов (ручные слоты не удаляются, UI-флаги обучения сбрасываются). Если сохранений нет — «Продолжить»/«Загрузить» скрыты.
- **`DebugPanel`:** обновить под новый контент (warp по комнатам из `content.rooms`, тест-сейвы `ending_0`, debug-бой `wet_shadow`, переключение `god`/`noenc`); `?seed`, `?touch=1`, `?debug=1` сохраняются.

### 5.9. Звук и доступность

- `AudioBus`/`settings.ts`: раздельные громкости (общая/музыка/звуки/эмбиент) или минимально — общая + mute; ключи `amb_z1/z2/z3`, `sfx_*`; вспышки учитывают «Уменьшить вспышки»; анимации — «Уменьшить анимации»; QTE +50%; контрастный фокус; портретная заглушка на тач (не перекрывает QTE); звуковые подсказки QTE дублируются визуально. Настройки по умолчанию баланс не меняют. Открытые вопросы E6 по этому блоку — §8.1 (пп. 1–5).

---

## 6. Команды сборки, линтинга, тестов и валидации

Окружение: Windows PowerShell 5.1; использовать `npm.cmd` (не `npm`), `npx.cmd`, `curl.exe` при необходимости. Node >= 22.

```powershell
# установка
npm.cmd install

# генерация карт и ассетов (после изменения content-src/ или генератора)
npm.cmd run build:maps          # node tools/build-maps.mjs → public/maps/*.tmj + src/core/mapIds.ts
npm.cmd run gen:audio           # исторический gen:assets больше нет; gen:audio → только public/audio/*.wav

# разработка / сборка
npm.cmd run dev                 # Vite, http://localhost:5173, --host 0.0.0.0
npm.cmd run build               # tsc --noEmit && vite build (typecheck + dist)
npm.cmd run preview

# проверки
npm.cmd run lint                # eslint .
npm.cmd test                    # vitest run
npm.cmd run validate-content    # tsx tools/validate-content.ts --mode prototype (Zod + статика + BFS 31 подмножеств)

# отдельные точечные запуски (при необходимости)
npm.cmd exec -- vitest run tests/content/playthrough.test.ts
npm.cmd exec -- tsx tools/validate-content.ts --mode prototype
```

- `package.json`: скрипт `build:maps` (`node tools/build-maps.mjs`) добавлен в #7. Исторический `gen:assets` заменён на `gen:audio` (`node tools/gen-assets.mjs`, только звук, #47). `validate-content` запускается с `--mode prototype`, `validate-content:full` — с `--mode full`; `build` остаётся `tsc --noEmit && vite build`. Актуальный список команд — `docs/ARCHITECTURE.md` и `README.md`.
- В браузере `BootScene` валидирует контент в режиме `content.manifest.mode` (ассеты — по `fileExists: () => true`, т. к. они уже загружены; список обязательных ассетов проверяется в `tools/validate-content.ts`).
- Тесты: `tests/systems/*` (Party/Inventory/EventRunner/Encounter/Movement/Save/Ending), `tests/battle/*`, `tests/content/*` (validate, maps, playthrough), `tests/ui/*` (логика экранов/подсказок без пиксельной эталонной съёмки — по 03 §9.2). Для UI-логики, не требующей Phaser, выделять чистые функции/контроллеры в `src/systems`/`src/ui`, чтобы тестировать в Vitest. Сейчас в репозитории уже есть `tests/content/validateContracts.test.ts`, `tests/tools/generators.test.ts`, `tests/systems/{schemas,save,gameFactory,encounter}.test.ts` и др. (W1/#6/#7/#8/#9/#13); `tests/content/playthrough.test.ts` — smoke-проверка загруженного контента (`validateAt('public')`, старт новой игры), без сценария критического пути; полноценный сценарий — #37 (W7).

---

## 7. Поэтапный план внедрения

Зависимости: `W1 → W2 → W3` и `W1 → W4`; `W2–W4 → W5`; `W5 → W6`; `W6 → W7`. Волны можно вести параллельно там, где нет общих файлов; контент (W4) — после стабилизации контрактов W1–W3.

### Волна W1 — Контракты, состояние v2, константы и сохранение
**Статус (16.12.2026):** закрыта — влиты #1, #2, #5, #6, #8, #9 (см. §0.2). ~~Открыт #4; контрактные хвосты (`PrototypeSpec.ts`, `PlanSchema` + загрузка `plan.json`) перенесены в W5.~~ → #4 закрыт; `PrototypeSpec.ts` создан в #17; остаток `PlanSchema` + загрузка `plan.json` закрыт в W5 (#35).

**Содержание:**
- `core/constants.ts` + `ui/theme.ts`: 30×14, `MAP_OX/OY=0` и снятие дублей `theme.ts` — **сделано (#5)**; перевод W6 на 480×270, `HUD_Y=224` (HUD 46 px) и раскладка HUD/сцен — **закрыты #18 и #19**. Текущий холст 1920×1080 — `план-х16.md`.
- `core/schemas.ts`: `GameState` v2 (`storyBag`, `counters`, `floorItems: Record`, `timers/repaint/finalChoice`, `schemaVersion:2`), `HeroDef.startSlots`, `ItemDef` (категории/эффекты), `MonsterDef` (флаги/pattern), `EncounterDef` (плоский), `RoomDef.encounter` (новый), `NoteDef.truth`, `Action`/`Condition` (§2.6), `Manifest.mode/files.plan` — **сделано (#6)**; `PlanSchema` — перенесено в W5 → **сделано в #35**.
- `systems/Conditions.ts`: общий вычислитель условий `conditionOk`/`conditionsOk` для `EventRunner` и `EncounterSystem.when` — **сделано (#6)**.
- `ContentLoader` (+ `plan.json` — загрузка `ContentDB.plan` сделана в #35, новые поля), `GameFactory` (группы `group_a/group_b`, `GROUP_IDS`, `START_COUNTERS`, стартовые слоты, `storyBag`, `counters`) — **сделано (#9)**; `SaveSystem` (ключи `game.save.v2.*`, `errors` отдельно, миграция v1→v2, отклонение несовместимых героев, legacy как резерв) — **сделано (#8)**; `state.ts` (хелперы `truthCount`, `bag`, `floorItemsByRoom`).
- `PrototypeSpec.ts` — канонические списки id — создан в #17 (W5).
**Зависимости:** нет.
**Критерии приёмки:** `npm.cmd run build` и `npm.cmd test` зелёные на новых unit-тестах схем/фабрики/миграции; `SCHEMA_VERSION = 2`; `createNewGame` даёт ожидаемое стартовое состояние 02 §1.2; старые v1-тесты либо обновлены под v2, либо явно удалены/заменены. #4 и #5 закрыты; остаток W1 (`PlanSchema` + загрузка `plan.json`) закрыт в #35 (W5); `constants.ts`/`theme.ts` переведены на 30×14/`MAP_OX=0`, `build`/`test` зелёные.

### Волна W2 — Системы исследования: Party, Inventory, EventRunner, Encounter, Movement, Ending, Save-логика
**Статус (16.12.2026):** влит `EncounterSystem` (#13); ~~`PartySystem`, `InventorySystem`, `EventRunner`, `MovementSystem`, `EndingSystem` — ещё открыты (Issues #10–#12, #14–#24, см. §0.2).~~ → `PartySystem` (#10), `InventorySystem` (#11), `EventRunner` (#12), `MovementSystem` (#14), `EndingSystem` (#15) влиты; W2 закрыта (§0.2, `main` @ `a5ee46d`).

**Содержание:**
- `PartySystem`: фиксированные id, `switchGroup` с гейтом `intro_vestibule_seen`, `transferHero`, `splitGroup`/`mergeGroups` по 02 §3, `killHero` с `hero_<id>_dead` и выпадением в `floorItems`, `GroupWipe`/`onBecomeActive`-хуки.
- `InventorySystem`: `storyBag`, `hasItem` scope (`bag/group/any`), `pickupFloor`/подбор по взаимодействию, категории предметов, `medkit` (+15, расход), выпадение при гибели, `groupHasFreeSlot`; убрать legacy-поведение `groupHasItem` (учёт предметов на полу комнаты).
- `EventRunner`: новые действия (`longAction`, `if`, `runEvent`, `incCounter`, `giveItem`, `removeItem`, `pickupFloor`, `teleport all`, `prototypeEnd`, `openMap`, `openSave`, `fx`, `startBattle {encounter}`), условия через общий `Conditions.ts` (`hasItem`, `heroDead`, `anyOf/allOf/not`, `groupHasFreeSlot`), пропуск реплик мёртвых, остановка события при `GroupWipe`, `autoMs`.
- `EncounterSystem` — **сделано (#13)**: `counters.encounter_cooldown`, условия комнаты `when`, `pickWeighted` (вес `weight ?? 1`), `rollEncounter`, `virtualSteps` (800 мс) для `longAction`, сброс 20 после боя; `RoomDef.encounter` новый формат; `minSteps` — legacy (не читается).
- `MovementSystem`: шаг/поворот, переходы по взаимодействию с дверью (без авто-`exit` шагом), приоритет пола/объекта, `teleport`/`transitionTo` (в т. ч. `groups:'all'`), блокировка дверных клеток; `EndingSystem`: `ending_0`, fallback, `materializeTestSave` под новые комнаты; автосейв-хуки.
**Зависимости:** W1.
**Критерии приёмки:** unit-тесты Party (все сценарии 02 §3.11), Inventory (`storyBag`/scope/подбор/смерть), EventRunner (ветвления `if`, `longAction` с отменой/прерыванием, `GroupWipe` прерывает событие), Encounter (cooldown 20, 0% без RNG, переход не шаг, виртуальные шаги — `tests/systems/encounter.test.ts` уже есть), Save/Ending; `npm.cmd test` зелёный.

### Волна W3 — Боевой движок v2
**Статус (16.12.2026):** влит (#16; см. §0.2, `main` @ `a5ee46d`).
**Содержание:**
- `battle/types.ts`, `formulas.ts`, `monsterAi.ts`, `BattleEngine.ts`, `setup.ts`, `applyBattle.ts`, новый `EnemyScaling.ts`.
- Масштабирование по `n`, порядок хода, формулы атаки/крита/молитвы/побега, статусы `stunned/lockDown/seams_open/dazed/dictaphoneBonus`, предметы (`flash_camera`, `lockpicks`/`lockpicks_spare`, `dictaphone`, `medkit`, пассивные `restorer_kit`/spare/`thermal_lamp`), паттерн `boss_butler` (4 шага, швы, `lastTrayTargetId`), `noFlee`/`tutorial`, `encounterId`, `BattleResult` с источниками предметов и `consumedFromBag`, `GroupWipe`/сброс босса, RNG-порядок 02 §5.10, удаление `retreat`/`fresco_truth_seen`.
**Зависимости:** W1 (схемы), может идти параллельно W2.
**Критерии приёмки:** `tests/battle/*` покрывают: воспроизводимость по seed; порядок хода; формулы/крит/мин. урон 2; молитву/иммунитет; побег и `noFlee`; `seams_open` (урон по текущей DEF, продление, spare, смерть Тимура, `effectiveDef`); цикл босса и «Пыль в глаза»; `lockDown`/`stunned`/`dazed`/`dictaphoneBonus`; масштабирование таблиц 02 §6.1 (все значения); `GroupWipe` с боссом; `applyBattleResult` (расход аптечки/выпадение/переключение группы). `npm.cmd test` зелёный.

### Волна W4 — Карты, ассеты и контент Z1–Z3
**Статус (16.12.2026):** каркас генераторов готов (#7: `tools/build-maps.mjs`, `tools/gen-assets.mjs`, `tools/lib/{maps,image,hash,audio}.mjs`); ~~контент и карты ещё старые (вертикальный срез) — сама волна открыта.~~ → контент (#20), тексты (#21), карты 30×14 (#22), спрайты (#23), аудио (#24) влиты; волна закрыта (§0.2, `main` @ `a5ee46d`). `public/content/plan.json` создан здесь; `PlanSchema`/загрузка сделаны в W5 (#35).

**Содержание:**
- `tools/build-maps.mjs` + `content-src/maps/*.json` для 10 карт (9 + `z4_corridor`), `src/core/mapIds.ts`, валидация генератора; обновление `tools/gen-assets.mjs` (тайлсет усадьбы, спрайты/портреты/иконки/монстры/записки/фрески/аудио) и `BootScene` (список карт/ассетов, 480×270).
- `public/content/*`: `manifest.json` (mode prototype, группы, plan), `heroes.json`, `items.json`, `monsters.json`, `encounters.json`, `rooms.json` (§3.2), `events.json` (все события 01 §7.1 по контрактам §2.6), `notes.json` (§3.4), **`public/content/plan.json`** (раскладка плана усадьбы для `MapScene`, §3.1), `endings.json` (`ending_0`), `test-saves.json`.
- `public/i18n/ru.json`: полный перенос всех текстов 01 §6 и микрокопии 03 (включая `hint.*`, `battle.*`, `qte.*`, `npc.*`).
**Зависимости:** W1 (схемы/loader), W2–W3 (семантика действий/боя — для корректных контрактов контента); карты и арт можно начинать сразу после W1.
**Критерии приёмки:** `npm.cmd run build:maps && npm.cmd run gen:assets` проходят без ошибок; все 10 карт 30×14; `validateContent` без BFS-части не находит структурных ошибок (после W5 — полный зелёный); все тексты/ассеты на месте, включая `plan.json`; `npm.cmd run build` компилируется.

### Волна W5 — `ContentValidate` v2, prototype-режим и BFS 31 подмножества
**Статус (16.12.2026):** влит — #17 (`ContentValidate` v2, `PrototypeSpec.ts`, `PrototypeValidator.ts`, BFS 31 подмножества); остаток `PlanSchema`, загрузка и проверки `plan.json` закрыт в #35 (см. §0.2).
**Содержание:**
- **Создать `src/systems/PrototypeSpec.ts`** (~~файла в репозитории нет; закреплён за этой волной~~ → создан в #17 (§0.2, `main` @ `a5ee46d`)): канонические списки героев, комнат (9 + `z4_corridor`), предметов, монстров, встреч, обязательных событий, goal-флагов, документов с `truth`, точек сохранения, `ASSETS`, `HINT_IDS` — для валидатора, `BootScene`/аудио и `tutorial.ts`.
- **Остаток W1:** `PlanSchema` (в `core/schemas.ts`), загрузка `content/plan.json` в `ContentLoader` (`ContentDB.plan`), проверки `plan.json` в валидаторе (все 9 комнат Z1–Z3, связи, зона тумана Z4+) → сделано в #35.
- Переработка `ContentValidate.ts`: новые статические проверки (§4.2), `mode: 'prototype'`, `PrototypeSpec`-проверки, спецпроверки (§4.4).
- `PrototypeValidator` (BFS компонент + фикспойнт по 31 подмножеству, §4.3).
- CLI `tools/validate-content.ts` (`--mode prototype|full`), `package.json` скрипт; тесты валидатора и карт (§4.5) — `tests/content/validate.test.ts`, `tests/content/maps.test.ts` (дополнить существующие `tests/content/validateContracts.test.ts` и `tests/tools/generators.test.ts`).
- Негативные тесты: удаление запасных/ключа/условий, неверные QTE/`noFlee`, критический путь с `heroAlive`.
**Зависимости:** W2, W3, W4.
**Критерии приёмки:** `npm.cmd run validate-content` → `content ok` для полного контента; все 31 подмножество проходят; негативные мутации ловятся; `npm.cmd test` включает `tests/content/validate.test.ts`, `maps.test.ts`; ошибки BFS читаемы и указывают подмножество/недостающие факты; `PrototypeSpec.ts` существует и используется валидатором и W6.

### Волна W6 — Сцены, UI, QTE, бой, сохранения, конец прототипа, обучение
**Статус (16.12.2026):** закрыто — влиты #3, #19, #18 (сцены/UI 480×270 и новые экраны), #36 (`WarningScene`, `tutorial.ts`, `settings.ts`); см. §0.2 и `main` @ `63ed0f2`.
**Содержание:**
- `main.ts`/`flow.ts`: 480×270, `pixelArt`, `roundPixels`, регистрация новых сцен; `BootScene`/`TitleScene`/`WarningScene` (18+, слоты, экспорт/импорт, «Продолжить» по auto); `InputAdapter`/`touchControls` (E/Enter/Z, Esc/X, Space/Enter QTE, G/I/J/M, подписи).
- **Явные новые файлы W6:** `src/scenes/WarningScene.ts` (предупреждение 18+ при запуске, «Продолжить»/«Настройки доступности»); `src/ui/tutorial.ts` (UI-флаги `ui_tut_*` в `localStorage` вне `GameState`, каталог подсказок 03 §5, сброс новой игрой/«Показать подсказки снова»); `src/ui/settings.ts` (настройки доступности/звука/текста вне `GameState`: громкость, скорость текста, QTE +50%, уменьшить вспышки/анимации, тряска, контрастный фокус, предупреждение при запуске, язык-заглушка); `src/scenes/MapScene.ts` (на данных `content.plan` из W4/W5).
- `ExploreScene` (30×14, HUD-раскладка, маркеры, `fx`, переходы 250 мс, декали/гибель), `UIScene` (HUD 03 §3.1, диалог, тосты, `longAction`-полоса).
- Новые сцены: `MapScene`, `JournalScene`, `GroupScene`, `InventoryScene`, `SaveScene`, `PauseScene`, `SettingsScene`, `PrototypeEndScene`; обновлённые `DocumentScene`, `QTEScene`, `BattleScene`, `EndingScene` (`ending_0`).
- `Session`: новые режимы, ограничение сохранения точками, `longAction`/виртуальные шаги, `prototypeEnd`, `onBecomeActive`, `GroupWipe`-UI, тосты «Правда +1», «{Имя} погиб», «Связка погибла», автосейв-индикаторы; `tutorial.ts`/`settings.ts` (UI-флаги вне `GameState`), `audio.ts`/`theme.ts`/`debugPanel.ts`.
**Зависимости:** W2, W3, W4, W5 (`PrototypeSpec`, `PlanSchema`/`plan.json`) (можно параллельно W5 по UI-части, но для ручного прохождения нужен валидный контент).
**Критерии приёмки:** все сцены запускаются из `Title → Explore → … → PrototypeEnd`; ручной сценарий 03 §6/§9.2 проходится; QTE с окнами 1500/1200, свежим нажатием, неверной клавишей и +50%; бой показывает лог/статусы/скрытие «Бегства»; экраны групп/инвентаря/журнала/карты/сохранения работают с клавиатуры и тача; `Esc/X`/`Tab`/`G/I/J/M` соблюдают приоритет; `npm.cmd run build` и `npm.cmd run lint` зелёные; UI-тесты 03 §9.2 (логика) проходят; `WarningScene`, `tutorial.ts`, `settings.ts` работают и покрыты тестами логики.

### Волна W7 — Интеграция, сценарные тесты, адаптивные ветки, документация
**Статус (исторический итог W7):** закрыто — влиты #37 (сценарный тест `playthrough.test.ts`), #38 (документация), #39 (тесты адаптивных веток), #40 (финальный прогон и чек-лист, `docs/CHECKLIST.md`). #28 и #34 закрыты; #31, #33 и #41 закрыты как not planned. Открытые хвосты после W1–W7 — #32 (см. §0.2; закрыт: анимация гибели, трупы, декали в `DeathSystem`/сценах); #35 закрыт; открыт только QA #64.
**Содержание:**
- **`tests/content/playthrough.test.ts` (расширить smoke-проверку до сценария критического пути; #37):** полный сценарий критического пути прототипа Z1–Z3 (старт `z1_porch` → все 9 комнат → босс → окно → `ev_proto_end`), проверка `truth_count = 3`, `notesFound` из 5, `boss_butler_dead`, `lock_east_open`, `z3_service_window_used`, галоши, автосейв; альтернативы (без `note_01` дверь не открывается; без тепловизора стена простукивается; ключ vs отмычки vs `lockpicks_spare`; окно без второй группы и с ней; без фотоаппарата `fresco_02` не читается). Сейчас файл — только smoke-проверка `validateAt('public')` и старта новой игры; сценарный проход отсутствует — открытый #37.
- **Адаптивные ветки:** гибель каждого из пяти героев (включая выдачу запасных `thermal_lamp_spare`/`lockpicks_spare`/`restorer_kit_spare`); `GroupWipe` в обучении, `qte_plaster`, `qte_chandelier`, на боссе; `ending_0` при всех погибших; отсутствие обмена; игра без подсказок; отмена `longAction`/прерывание встречей; сохранение/загрузка на контрольных точках (включая legacy `poslednyaya-freska:v1` и `errors`); `?seed`/`?debug=1`.
- **Документация (закреплено за W7):**
  - `README.md` — добавить `npm.cmd run build:maps` и `npm.cmd run gen:assets`, актуальные управление/раскладку/контент прототипа Z1–Z3 и `validate-content`, убрать старый воктру/управление (`Q`/`P`/`N`, «Пять выживших» и т. п.).
  - `docs/ARCHITECTURE.md` — переписать: убрать устаревшее (`stepsSinceEncounter`, `charges`, 480×320, плоский `floorItems`, `fresco_truth_seen`/`retreat`, `groupHasItem` с полом); описать 480×270/30×14, `counters` (`truth_count`, `encounter_cooldown`), `storyBag`, `floorItems` v2, `Conditions.ts`, `Item.battleEffect`/`passive` (и `@deprecated ItemBattle`), `SaveSystem` v2 (`game.save.v2.*`, `errors`, legacy-резерв), `EncounterSystem` (`when`/`virtualSteps`/`pickWeighted`, legacy `minSteps`), `GameFactory` (`group_a`/`group_b`, `Session.groupLabel`), `PrototypeSpec`, `build:maps`/`gen:assets`, `validate-content --mode prototype`.
  - при необходимости — `docs/PROTOTYPE.md` со ссылками на 01–03.
- Финальный прогон: `npm.cmd run build:maps`, `npm.cmd run gen:assets`, `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run validate-content`; ручной чек-лист 03 §9.1/9.2 (клавиатура + тач, ветки, доступность).
**Зависимости:** W5, W6 (и W1–W4).
**Критерии приёмки (итоговые, по 01 §8 и 03 §9.1):**
- все 9 комнат Z1–Z3 (+ stub `z4_corridor`) существуют, достижимы, имеют корректные выходы/объекты;
- критический путь и все условия 01 §8 выполняются; `truth_count` максимум 3; замена предметов при гибели работает;
- 31 подмножество живых героев проходимо (BFS-валидатор `prototype` — без ошибок);
- `boss_butler` (`noFlee`, швы, масштабирование, galoshes), QTE, встречи/cooldown, `longAction`, сохранения/автосейв, экран конца прототипа и `ending_0` соответствуют 01/02/03;
- тексты и ассеты полны, оригинальны, без запрещённых заимствований; UI/доступность по 03 §8;
- `README.md` и `docs/ARCHITECTURE.md` актуальны (480×270, 30×14, v2-сейвы, `build:maps`/`gen:assets`, валидатор `--mode prototype`; нет `stepsSinceEncounter`/`charges`/480×320);
- `tests/content/playthrough.test.ts` проходит новый сценарий прототипа Z1–Z3 и адаптивные ветки;
- `build`, `lint`, `test`, `validate-content` — зелёные.

---

## 8. Зафиксированные решения по расхождениям и риски

1. **`floorItems`:** канон 02 — `Record<roomId, Array<{itemId,x,y}>>`; миграция v1-плоского массива выполняется в `SaveSystem`. Код `MovementSystem/InventorySystem/ExploreScene` переводится на хелперы.
2. **`truth_count`/`encounter_cooldown`:** хранятся в `counters` (02 §1.1); доступ — через хелперы `truthCount(state)`, `encounterCooldown(state)` (`encounterCooldown` уже есть в `EncounterSystem.ts`, `truthCount` — W2). В контенте — `incCounter {name:'truth_count'}`.
3. **Двери:** переход по взаимодействию, дверные клетки непроходимы; `RoomDef.exits` — декларативный граф для валидатора и разрешения перехода; события-двери описывают только запертые/особые состояния и телепорты. «Выход в стене» не является ошибкой: проверяется наличие подхода.
4. **Подбор предметов:** только взаимодействием; авто-подбор шагом удаляется. Уникальные/сюжетные/запасные при подборе идут в `storyBag`; обычные — в свободный слот первого живого героя активной группы.
5. **`ev_galoshes_pickup`:** поддержан двумя путями — общим подбором с текущего тайла и interactable-хуком `boss_spawn` (`pickupFloor`), чтобы id из 01 §7.1 существовал в контенте.
6. **Совместимость сейвов:** старый срез несовместим по составу героев/контента; миграция v1→v2 переносит только форму, при неизвестных героях сохранение отклоняется с понятным сообщением. Ручные слоты не удаляются автоматически.
7. **Служебные флаги:** `intro_porch_seen`, `boss_butler_intro_seen`, `proto_end_seen`, `galoshes_taken` — вспомогательные, не конфликтуют с каноном; перечисляются в `PrototypeSpec` (W5).
8. **Ассеты:** процедурный `gen-assets.mjs` даёт рабочий fallback для пиксель-арта/аудио прототипа; финальный арт может заменить файлы без изменения контрактов. Если для арт-библии 18+ потребуются отдельные портреты/сцены — это отдельная художественная задача, не блокирующая механику.
9. **Риски:** (а) большой объём текстов 01/03 — выносить в i18n и проверять ключи валидатором; (б) сложность фикспойнт-BFS с отрицательными условиями — покрыть негативными тестами и ограничить правила контента явными флагами; (в) UI-объём (экраны 03) — разделить на W6a (HUD/диалоги/документы/QTE/бой/карта/конец) и W6b (подсказки/настройки/доступность/экспорт-импорт), не блокируя критический путь; (г) Phaser-сцены не тестируются пиксельно — логику выносить в чистые функции.
10. **Фактические решения реализации (синхронизировано с кодом на 16.12.2026):**
    - **Условия:** общий `src/systems/Conditions.ts` (`conditionOk`/`conditionsOk`, контекст `{groupId}`) для `EventRunner` и `EncounterSystem.when`; `groupHasItem` — алиас `hasItem` scope `group`.
    - **Предметы:** `ItemDef.battleEffect` (`type: 'heal' | 'flash' | 'lockDown' | 'dictaphone' | 'none'`, `power`/`lockAmount`/`prayerBonus`/`targets`) + `ItemDef.passive` (`kitWeakBonus`/`revealsWeakness`/`opensSeams`); старые `ItemBattle` (`none/heal/burn/flash/jab/suck`) и поля `battle`/`power` — `@deprecated`, только для миграции контента.
    - **Сохранения:** ключи `game.save.v2.slot1..3`, `game.save.v2.auto`; `SaveStore.errors` — отдельный список проблем чтения/миграции, не скрывающий валидные слоты; несовместимый/повреждённый legacy `poslednyaya-freska:v1` не блокирует v2-запись/чтение и остаётся резервом (удаляется после успешной миграции); частично записанные ключи при ошибке записи откатываются.
    - **Встречи:** `counters.encounter_cooldown` (20 после боя/срабатывания), `RoomDef.encounter.when` через `Conditions.ts`, `rollEncounter`/`virtualSteps` (800 мс, аккумулятор), взвешенный выбор `pickWeighted` (`weight ?? 1`); `minSteps` — legacy (схема принимает, логика не читает).
    - **Группы:** `GameFactory` создаёт `group_a`/`group_b` по порядку `manifest.groups`, `START_COUNTERS` = `{truth_count:0, encounter_cooldown:0}`; `Session.groupLabel` отображает `group_*` → `A`/`B`, legacy `g<N>` → `N`, прочее — как есть; `SaveSystem` нормализует legacy-id групп в канонические при миграции.

### 8.1. Открытые вопросы E6 (не блокируют W1–W7; решения фиксируются на этапе E6)

Источник: `Статус — что осталось.md` §2.3 (03 §10.2). В PLAN.md ранее был упомянут только масштаб; фиксируем все шесть:

1. **Дробный масштаб на узких телефонах** — §2.1 задаёт `pixelArt`/`roundPixels` и целочисленный ×2/×3/×4; поведение, когда целочисленный масштаб не помещается по ширине (дробный/чёрные поля/перенос), — решение E6.
2. **Локализация** — прототип использует `public/i18n/ru.json`; `SettingsScene` показывает язык-заглушку «русский»; состав языков и формат переключения — E6 (в W1–W7 не расширяется).
3. **Звуковые подписи QTE** — закрыто в #84: `sfx_qte_start`/`sfx_qte_tick`/`sfx_qte_success`/`sfx_qte_fail` и подписи `qte.caption.*`; при выключенном звуке остаётся визуальная подпись.
4. **Потеря фокуса вкладки в QTE** — закрыто в #84: `visibilitychange`/`blur` ставят таймер на паузу и продолжают с оставшимся временем; провала только из‑за потери фокуса нет.
5. **Визуальные пороги** — закрыто в #84: `LOW_HP_RATIO = 0.3`, `LOW_HP_BLINK_MS = 1200`, порог низкой полосы QTE `0.3` (`src/ui/visualThresholds.ts`).
6. **Строка автосохранения на экране конца прототипа** — закрыто в #84: `PrototypeEndScene` показывает `prototype_end.autosave`.

### 8.2. Расхождения новых документов и решения (редакция 16.12.2026; статусы сверены 20.12.2026, `main` @ `bc4b2f8`)

**А. План ↔ документы**

| Тема | Что было в плане | Что говорят документы | Решение |
|---|---|---|---|
| Источники 01/02/03 | Ссылки без редакций; ранее файлы не были найдены | 01–03 лежат в `Grok/game`, изменены 15.12.2026 | Ссылки оставлены, редакции указаны в шапке |
| Перекраска | Только поле `repaint: {}` (§2.2) | 01 §0: «перекраска» башни — полная версия (F2–F5); арт-библия §3: Z6, RepaintSystem | В прототипе `repaint` всегда `{}`; механика — полная версия |
| Двери сада (Z5) и подвала (Z7) | Не упоминались | Сюжет §2: открываются без отмычек; сюжет §8 (F5): проверяет валидатор полной игры | Записано в §3.4; в прототипе правок нет, проверка — режим `full` |
| Кровь 18+ и палитра | «Тайлсет без бирюзовых полов», «палитра 03 §2.3» | Арт-библия §1.1, §3, §8: 16 + 3 цвета крови, гибель 5–6 кадров, трупы, декали | Добавлено в §3.5. #31 (палитра) закрыт как not planned; #32 (гибель, трупы, декали крови) закрыт |
| `items.json` | 13 позиций при 12 перечисленных | 01 §7.2 + стартовые 02 §1.3 = 12 | 12 позиций (§3.1); в коде 12 — правок нет |
| `ev_galoshes_pickup` | `!flagNot galoshes_taken` (двойное отрицание) | 01 §7.1: галоши один раз после `boss_butler_dead` | `flagNot galoshes_taken` (§2.6); в коде так и есть |
| BFS §4.3 | «Компоненты статичны относительно флагов» и одновременно «непроходимы при закрытом флаге» | `src/systems/PrototypeValidator.ts` (`isStaticBlocked`, `exitUntilFlags`); `main` @ `a5ee46d` | Текст приведён к реализации (§4.3) |
| Длительность `lockDown` | «на 2 раунда» | Архитектура: «на 2 хода»; 02 §1.3: до конца следующего раунда | Канон 02 (приоритет механик); в коде `untilRound = round + 1` — правок нет |
| Люстра | 1200 мс, `scope: any`, `ev_chandelier_rope` | Архитектура: 800 мс, `scope: bag`, `ev_chandelier`; 02 §0 называет пример иллюстративным | Действуют 01/02; код совпадает с 01/02 |
| Реестр комнат | 9 комнат + stub `z4_corridor` | Сюжет §5.0: 22 комнаты (9 прототип + 13 полная версия) | Прототип не меняется (§3.2) |
| Режимы валидатора | Только `prototype` | Архитектура: `prototype` и `full` | `full` — полная версия (§4.1) |
| Экран 480×270 | Уже в плане W1–W7 | Арт-библия, архитектура, 03 | Исторический контракт W6; #18 закрыт. Текущий холст 1920×1080 — `план-х16.md` |
| Портрет 48×48 в диалоге | 03 §4.2 | 03 §4.2: `x=8, y=226` — выходит за нижний край 270 на 4 px | Вопрос В.1 закрыт переходом на ×16 и живописный стиль |
| Статус §0.2 | Открыты #4, #10–#12, #14–#24 | Код `bc4b2f8`, Issues; W1–W7 закрыты | Обновлено (§0.2): #18, #28, #32, #34, #35 закрыты; #31, #33, #41 — not planned; открыт только QA #64 |
| Портреты прототипа (§3.5) | «в прототипе допустим 1 базовый + рамка» | Арт-библия §8: 15 портретов (5 героев × 3 выражения); 03 §2.4: три выражения | 15 портретов как требование арт-библии. #33 (48×48) закрыт как not planned; текущий лист `portraits.webp` 960×576 (5×3 кадров 192×192, #61) |
| Шкаф в гардеробной | План §3.2 раньше: `wardrobe` (4,1) `W` | 01 §3.3: шкаф; легенда 01 §2.4: `W` — служебное окно | Символ `C`, тайл 11 (коллизия); `W` остаётся служебным окном. #34 закрыт |
| `PlanSchema` / `plan.json` | `PlanSchema` + загрузка `plan.json` — W5 | — (расхождение плана с кодом, не с документами) | Сделано в #35 |

**Б. Расхождения внутри документов** (документы не исправляются; для реализации действует указанное решение)

| Где | Расхождение | Как читать |
|---|---|---|
| 03 §2.3 | «Красные оттенки 14/15/18»: в палитре арт-библии §3 №14 — синий, №15 — фиолетовый, №18 нет | Красная полоса низкого HP — цвет 13 (03 §2.4); кровь — три цвета крови арт-библии §1.1 |
| 03 §2.3 | Цвет 5 указан как `#56605C`, в арт-библии §3 №5 — `#6B7A73` | Вопрос В.2 закрыт: после перехода на ×16 и живописный стиль пиксельная палитра 03 §2.3 больше не целевой контракт; #31 закрыт как not planned |
| 02 §6.1 | Ссылки на несуществующий §6.4 | По смыслу — §6.2 (`boss_butler`) |
| 03 §4.10 | Ссылка на «файл 01, §2.5», а §2 в 01 заканчивается на §2.4 | Трупы и декали — по арт-библии §1.1, §8 (03 §4.10 сам ссылается и на неё) |
| 01 §2.4 / §3.3 | `W` в легенде — служебное окно, в схеме гардеробной `W` (x4, y1) — платяной шкаф | В прототипе клетка (4,1) — символ `C` (тайл шкафа 11), не `W` |
| Архитектура ↔ 01/02 | Пример люстры: 800 мс, `scope: bag`, `ev_chandelier` против 1200 мс, `scope: any`, `ev_chandelier_rope` | 01/02 (02 §0) |
| Архитектура ↔ 02 | Отмычки: «на 2 хода» против «текущий раунд + следующий» | 02 §1.3 |
| 03 §4.2 ↔ §3.1 | Портрет 48×48 при `y=226` занимает до y=273, зона диалога `y=224..269` (46 px) | Вопрос В.1 закрыт переходом на ×16: показ портрета 128×160 в полосе 184 px |

**В. Вопросы, снятые после W1–W7**

1. **Портрет 48×48 в диалоге** (03 §4.2) — закрыт в связи с переходом на ×16 и живописный стиль. На холсте 1920×1080 портрет в диалоге показывается 128×160 и помещается в полосу HUD 184 px (`план-х16.md`).
2. **Цвет 5 палитры:** `#56605C` (03 §2.3) или `#6B7A73` (арт-библия §3) — закрыт в связи с переходом на ×16 и живописный стиль. Пиксельная палитра больше не целевой контракт; #31 закрыт как not planned.

---

## 9. Трассировка критериев готовности (01 §8, 03 §9.1)

| Критерий | Где обеспечивается | Проверка |
|---|---|---|
| 9 комнат + `z4_corridor`, карты 30×14, выходы/достижимость | §3.2–3.3, W4 | `maps.test.ts`, `validate-content` |
| `note_01 → enc_tutorial_shadow → z1_corridor_open` | §2.6, `ev_z1_corridor_door`, `rooms.json` | `playthrough.test.ts`, BFS |
| Балка непроходима; восток через кухню/кладовую | §3.2–3.3, BFS-компоненты | `maps.test.ts`, BFS |
| `key_parlor`/отмычки/`lockpicks_spare` открывают `lock_parlor` | `ev_z2_parlor_door`, §2.4 | `eventRunner.test.ts`, BFS |
| `qte_plaster` 1 раз, 1500 мс, −6 HP лидеру, не блокирует | §2.6, `ev_z2_corridor_first`, `QTEScene` | `eventRunner/qte`-тесты, validate |
| `fresco_02` только со вспышкой, необязательна | `ev_fresco_02`, §3.4 | `eventRunner.test.ts`, BFS (без Леры) |
| Верёвка: 600/900/4000 мс, приоритеты | `ev_chandelier_rope`, `longAction` | unit-тесты EventRunner, validate |
| `qte_chandelier` 1200 мс, −10 HP, босс всегда | `ev_chandelier_qte`, `QTEScene` | тесты QTE, validate |
| `boss_butler`: noFlee, масштаб, швы, galoshes, дверь | §2.5, §2.8, `ev_boss_butler_*` | `battle.test.ts`, validate, playthrough |
| `ev_service_window`: одиночка, 4000/1200, `lock_east_open`, `z4_corridor` | `ev_service_window`, `longAction` | unit-тесты, BFS, playthrough |
| Экран конца прототипа, `ending_0`, сохранение не ломается | §2.9, §5.8 | `ending.test.ts`, `ui/endings.test.ts` |
| 31 подмножество живых героев проходимо | §4.3 | BFS-валидатор (prototype) |
| Нет условий `aliveCount≥2`/`groupSize≥2` на критическом пути | §4.3 (31-подмножественный прогон + скан) | validate |
| Запасные предметы при гибели владельцев | §2.4, §2.6, §4.3 | validate, eventRunner-тесты |
| `storyBag` не теряется; предметы падают на пол | §2.3–2.4 | party/inventory-тесты |
| Тексты/ассеты/18+ | §3.5, 03 §9 | validate, ручной чек-лист |
| UI/сцены/обучение/доступность | §5, 03 §9 | UI-тесты, ручной чек-лист |

---

## 10. Следующий этап (редакция 30.12.2026, `main` @ `290fca5`)

> Историческая часть W1–W7 выше не переписывается. Полный план следующего этапа с контрактами, объёмами, зависимостями, кандидатами в задачи и рисками — в [`docs/PLAN-NEXT.md`](docs/PLAN-NEXT.md) (редакция 5 от 30.12.2026). Ниже — сводка и сверка состояния.

**Сверка 30.12.2026 (`main` @ `290fca5`, после F6–F10 и P2):** закрытие прототипа и полная версия завершены — **P2 (#82–#85, PR #138, `ac1ec45`)**, **F6 (#107, PR #134, `9308342`)**, **F7 (#108–#109, PR #135, `0be6bb4`)**, **F8 (#110–#112, `ac3589a`)**, **F9 (#113–#117, PR #136, `c235767`)**, **F10 (#118–#120, PR #137, `6e8b63a`)**. Остаток: **T1–T7 (#127–#133)** — отдельные тикеты по решению 26.12.2026, ни один не размечен `ready` (декомпозиция под волну не выполнялась); ручные задачи **#64** (финальный прогон ×16) и **#121** (ручной прогон браузер/телефон) — за пользователем. Источник истины по ходу выполнения — [`docs/PLAN-NEXT.md`](docs/PLAN-NEXT.md).

**Сверка 27.12.2026 (`main` @ `339a288`, после F5 #105/#106):** `npm.cmd test` — 101 файл / 690 тестов, все прошли; `npm.cmd run lint` — чисто; `npm.cmd run build` — успешно (предупреждение Vite о чанке ~1.83 МБ); `validate-content` — `content ok: 10 rooms, 43 events, 1 endings, 5 heroes, 12 items, 4 monsters, 7 encounter tables, 5 notes, 1 test saves (mode prototype)`; `validate-content:full` — `content ok: 20 rooms, 94 events, 1 endings, 5 heroes, 20 items, 9 monsters, 17 encounter tables, 15 notes, 1 test saves (mode full)` (пока только `validateGeneric`, без проверок F8). Открытых PR нет; `origin/main` = локальный `main` @ `339a288`. Прототип Z1–Z3 и пилот ×16 закрыты (включая #32, #35, #56–#62); снимок прототипа — `content-src/prototype/`.

**Закрыто в волнах P и F (детали — `docs/PLAN-NEXT.md` §1.1, §6):**

- **P1 (#78, `7ff6c0a`):** `thermal_lamp.revealsWeakness` — пассивная подсветка уязвимостей в боевом UI (02 §1.3), без изменения урона, с тестом.
- **P1b (#79, `b29b42d`):** камера `ExploreScene` — базовый зум `CAMERA_ZOOM_BASE = 0.6` (×1.67) и колесо мыши до `CAMERA_ZOOM_MAX = 2` (шаг `0.1`, сглаживание `0.2`, clamp, только режим `explore`, вертикальное смещение фокуса, `preventDefault`; pinch-zoom отложен). Контракт — `docs/PLAN-NEXT.md` §3.5.
- **F0 (`eafbcfe`):** канон `docs/FULL-DESIGN.md` и ADR режима `full` (`docs/ADR-full-mode.md`).
- **F1 (`99ca64d`):** `GameState` v3 (`SCHEMA_VERSION = 3`), `MIGRATIONS[2→3]`, расширенные схемы (`MonsterDef`/`ItemDef`, кассеты, `EndingSchema.when`, `Condition`/`Action`), снимок прототипа `content-src/prototype/` и CLI `--root`.
- **F2 (`1dc52dd`):** системы правил без Phaser — `EndingSystem`, `FinalChoiceSystem`, `CassetteSystem`, `RepaintSystem`, `RhythmPuzzleSystem`, `TimerSystem`.
- **F3 (`be4c7a5`):** боевые расширения — `boss_damp` (туман), `boss_keeper`, `boss_seversky` (3 фазы, призыв, уязвимость `fresco_07`/`cassette_01_heard`), `wall_crawler`/`garden_scarecrow`/`knight_mannequin`, `flash_camera_spare` (50%), `dictaphone_spare` (студия), `qte_glass`/`qte_beam`, RNG и симуляции.
- **F4 (`7d3f78c`) и F5 (`4ef52d0`, PR #126, #105/#106):** контент Z4–Z7 — 20 комнат (Z1–Z7), 94 события, 20 предметов, 9 монстров (6 обычных + 3 босса), 17 таблиц встреч, 15 документов (9 truth); в Z5 — `qte_glass`, `boss_damp`, `key_tower`; в Z6 — `ev_qte_beam` в `z6_top`, перекраска (`repaint_tower`), ритм насоса (`ev_pump_panel`), `lock_cellar`/`coal_chute`, документы Z6; в Z7 — `knight_mannequin`, `boss_keeper`, `key_hall_1`, потайная лестница в Z8, документы Z7. **F5 выполнена целиком по прежнему плану, без обновлений 26.12.2026.** Снимок прототипа не менялся (`mode: "prototype"`, `schemaVersion: 2`).
- **F6 (`9308342`, PR #134, #107):** контент Z8 и финал — `fresco_07`, `note_08`, `cassette_01`, `lens_tower`/`key_hall_2`, `boss_seversky`, финальный выбор, `ending_0..5` + тест-сейвы, `plan.json` 22 комнаты без тумана.
- **F7 (`0be6bb4`, PR #135, #108/#109):** живописные ассеты и звук зон Z4–Z8 (тайлсеты, враги, боссы, документы/кассеты, перекраска, эффекты).
- **F8 (`ac3589a`, #110–#112):** валидатор `full` — `FullSpec`, `validateFull`, `FullValidator` (BFS 31 подмножества на 22 комнатах) и негативные тесты.
- **F9 (`c235767`, PR #136, #113–#117):** UI полной версии — кассеты/плеер, `EndingScene` `ending_0..5`, финальный выбор, туман/фазы/призыв в бою, перекраска/ритм/проектор, карта 22 комнат, подсказки/доступность.
- **F10 (`6e8b63a`, PR #137, #118–#120):** playthrough полной версии, адаптивные ветки, миграция сейва прототипа v2→v3, документация; **#121** (ручной QA браузер/телефон) — за пользователем.
- **P2 (`ac1ec45`, PR #138, #82–#85):** анимация шага героя, hover-состояние строк UI, E6 QTE (`blur`/`visibilitychange`), чистка легаси `'atelier'`.

**Что остаётся незакрытым (детали — `docs/PLAN-NEXT.md` §1.2–§1.3, §6):**

- **Ручные задачи пользователя (вне цикла автоволн):** #64 — QA на телефоне (память, ориентация, читаемость, старт < 5 с) и проход ручного чек-листа `docs/CHECKLIST.md` §4 с фиксацией результата в §0; #121 — ручной прогон полной версии в браузере и на телефоне, чек-лист. Обе открыты и за пользователем.
- **T1–T7 (#127–#133) — отдельные тикеты обновлений (решение 26.12.2026):** голоса ролей (T1 #127 Z6–Z7, T2 #128 Z8, T3 #129 добор Z1–Z5), эпилоги пятерых (T4 #130), «карта врёт» (T5 #131), субтитры звука (T6 #132), визуальная дорожка ритм-загадки Z5 (T7 #133). Все созданы по решению пользователя 26.12.2026; ни один не размечен `ready` — декомпозиция под волну не выполнялась. В DoD F6–F10 не входят.
- **После релиза (F11.1–F11.4)** — вне #105–#121: «Люди и память» (эхо 2004-й, «один на один», recap «Ранее…», «ошибки учат»), «Фрески оживают», «Дом слышит», «После финала».
- #31, #33, #41 остаются закрытыми как **not planned** (палитра арт-библии, портреты 48×48, шрифты/9-slice/целочисленный масштаб) — зафиксированные решения, не дефекты.

**Волны следующего этапа (`docs/PLAN-NEXT.md` §6–§7):**

| Волна | Содержание | Статус на 30.12.2026 |
|---|---|---|
| P0 | #64 — QA на телефоне и финальный прогон ×16; ручная задача пользователя, старт не блокирует | открыта (ручная) |
| P1 | `thermal_lamp.revealsWeakness` — пассивная подсветка уязвимостей в боевом UI (02 §1.3), без изменения урона, тест | ✅ #78, `7ff6c0a` |
| P1b | Камера `ExploreScene`: `CAMERA_ZOOM_BASE = 0.6` (×1.67) + зум колесом мыши `[0.6, CAMERA_ZOOM_MAX = 2]`, шаг/сглаживание/clamp, только режим `explore`, вертикальное смещение фокуса, проверка запасов 412/476/832; тесты, документация, скриншот | ✅ #79, `b29b42d` |
| P2 | Отложено (не блокирует старт): анимация шага (#82), hover-состояние UI (#83), вопросы E6 (#84), чистка `'atelier'` (#85) | ✅ #82–#85, PR #138, `ac1ec45` |
| F0 | Канон-инвентаризация `doc3`/`doc1`/`doc2` → `docs/FULL-DESIGN.md`; ADR режима `full` | ✅ #80, #81, #122, `eafbcfe` |
| F1 | Контракты и схема: `GameState` v3 (`SCHEMA_VERSION = 3`, `CONTENT_SCHEMA_VERSION = 2` для манифеста), `NoteSchema` (кассеты), `EndingSchema.when`, `Condition`/`Action`, типизированные `repaint`/`timers`/`finalChoice`, `MonsterDef`/`ItemDef`; `SaveSystem.MIGRATIONS[2→3]` и тест сейва прототипа v2 → v3; снимок `content-src/prototype/` и CLI `--root` | ✅ #86–#89, `99ca64d` |
| F2 | Системы правил без Phaser: `EndingSystem` (ending_0..5, вариант ending_3), `FinalChoiceSystem` (порог `truth_count >= 5`), `CassetteSystem`, `RepaintSystem`, ритм-загадка/проектор/`timers` | ✅ #90–#96, `1dc52dd` |
| F3 | Боевые расширения: `boss_damp` (туман), `boss_keeper`, `boss_seversky` (3 фазы, призыв теней, уязвимость `fresco_07`/`cassette_01_heard`), новые враги, `flash_camera_spare` (50%), `dictaphone_spare` (студия), QTE `qte_glass`/`qte_beam`, порядок RNG и симуляции | ✅ #97–#102, `be4c7a5` |
| F4 | Контент Z4–Z5: комнаты/карты, события, встречи, `qte_glass`, `boss_damp`, `key_tower`, документы Z4–Z5 | ✅ #103–#104, `7d3f78c` |
| F5 | Контент Z6–Z7: `qte_beam`, перекраска, ритм-загадка, `lock_cellar`/`coal_chute`, `knight_mannequin`, `boss_keeper`, `key_hall_1`, документы/кассеты Z6–Z7 | ✅ #105–#106, PR #126, `4ef52d0` (целиком по прежнему плану) |
| F6 | Контент Z8 и финал: `fresco_07`, `note_08`, `cassette_01`, `lens_tower`/`key_hall_2`, `boss_seversky`, финальный выбор, `ending_0..5` + тест-сейвы, `plan.json` 22 комнаты без тумана | ✅ #107, PR #134, `9308342` |
| F7 | Живописные ассеты зон Z4–Z8 (тайлсеты, 3 врага, 3 босса, документы/кассеты, перекраска, эффекты) и звук | ✅ #108–#109, PR #135, `0be6bb4` |
| F8 | Валидатор `full`: `FullSpec.ts`, `validateFull`, `FullValidator` (BFS 31 подмножества на 22 комнатах, truth ≥ 5, обе ветки уязвимости, двери Z5/Z7 без отмычек, обвалы Z8/`coal_chute`), негативные тесты | ✅ #110–#112, `ac3589a` |
| F9 | UI полной версии: «Кассеты» и плеер, `EndingScene` `ending_0..5`, финальный выбор, туман/фазы/призыв в бою, перекраска, ритм-загадка/проектор, карта 22 комнат, подсказки/доступность | ✅ #113–#117, PR #136, `c235767` |
| F10 | Playthrough полной версии, адаптивные ветки, совместимость сохранений прототипа, документация, ручной QA (браузер + телефон) | ✅ #118–#120, PR #137, `6e8b63a`; #121 (ручной QA) — за пользователем |

**ADR режима `full` (F0, #81):** архитектурные решения следующего этапа, принятые пользователем 20.12.2026 (`docs/PLAN-NEXT.md` §2.2, §3.1, §9.1 п. 3–4), зафиксированы в [`docs/ADR-full-mode.md`](docs/ADR-full-mode.md) и `docs/ARCHITECTURE.md` (§«ADR: режим `full` и контент-пак»). Сводка:

1. **Контент-пак.** `public/content/` = полная версия (надмножество прототипа): `manifest.mode = "full"`, `manifest.schemaVersion = 2` (схема уже допускает `'full'` — `src/core/schemas.ts:547`); id комнат/событий/флагов/предметов/героев Z1–Z3 сохраняются (`01` §0); прототипного контента в `public/` не остаётся. Конец прототипа решает контент, а не код: в снимке `z4_corridor` — stub с `ev_proto_end`, в полном контенте — реальная комната Z4; проверок `manifest.mode` в `EventRunner`/`Session` нет.
2. **Снимок прототипа.** `content-src/prototype/content/*.json`, `content-src/prototype/maps/*.tmj`, `content-src/prototype/i18n/ru.json`, `manifest.json` (`schemaVersion: 2`, `mode: "prototype"`). Регрессия — `validate-content --mode prototype --root content-src/prototype` (`tools/validate-content.ts` уже читает `--root`) + `PrototypeSpec`/`PrototypeValidator` без изменений. Снимок не ломается бампом состояния: версии состояния и манифеста отвязаны, в снимке нет `GameState`-сейвов (`test-saves.json` — только `id/endingId/alive/flags`), контентные Zod-схемы расширяются только необязательными полями.
3. **Сохранения.** `SCHEMA_VERSION = 3` для `GameState`/сейвов (`src/core/constants.ts`, `GameFactory` пишет 3), `MIGRATIONS[2→3]` в существующий цикл `migrate` (`SaveSystem.ts:346-362`) — цепочка v0/v1 → v2 → v3, дефолты `finalChoice: null`, `repaint: {}`, `timers: []` без потери данных; `ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2` (не бампается — снимок прототипа валиден без изменений); ключи `game.save.v2.slot1..3`/`game.save.v2.auto` по умолчанию не переименовываются (версия — в `state.schemaVersion`; опция F1 — `game.save.v3.*` с одноразовым чтением v2-ключей); сейв прототипа v2 читается, мигрирует 2→3 и загружается (тест-фикстура F1 и тест полной сборки F10); даунгрейд v3 → v2 не поддерживается и отклоняется существующим `SaveError`.
4. **Ленивая загрузка зон.** При росте с 10 до 22 карт и арта загрузка ассетов по зонам: конфиг `zoneAssets`/`*Assets` по образцу `BOOT_SPRITESHEETS`/`BOOT_IMAGES` (`src/bootConfig.ts`), с прогресс-баром и метрикой старта < 5 с; **включается/уточняется по замерам** #64 — при запасе допустима полная предзагрузка.
5. **Связь с F1:** `GameState` v3 и контентные схемы — #86, `MonsterDef`/`ItemDef.battleEffect` — #87, `MIGRATIONS[2→3]` и тест сейва прототипа v2 → v3 — #88, снимок `content-src/prototype/` и CLI `--root` — #89. Альтернативы, последствия и риски — в [`docs/ADR-full-mode.md`](docs/ADR-full-mode.md). Код и контент в этой задаче не менялись; id/тексты полной версии не выдумываются — источник `docs/FULL-DESIGN.md` (F0).

**Обязательное vs «хорошо бы» (30.12.2026):**

- **Выполнено:** P1 (#78), P1b (#79), F0–F5 (`eafbcfe`, `99ca64d`, `1dc52dd`, `be4c7a5`, `7d3f78c`, `4ef52d0`), F6–F10 (`9308342`, `0be6bb4`, `ac3589a`, `c235767`, `6e8b63a`) и P2 (`ac1ec45`).
- **Ручные задачи (осталось, за пользователем):** #64 (QA на телефоне и финальный прогон ×16) и #121 (ручной прогон полной версии в браузере и на телефоне). Обе обязательны и открыты.
- **Отдельные тикеты обновлений T1–T7** (решение 26.12.2026; вне объёма #105–#121; GitHub-issues #127–#133): T1 (#127) голоса ролей Z6–Z7, T2 (#128) голоса ролей Z8, T3 (#129) добор голосов Z1–Z5, T4 (#130) эпилоги пятерых, T5 (#131) «карта врёт», T6 (#132) субтитры звука, T7 (#133) визуальная дорожка ритм-загадки Z5. Ни один не размечен `ready` — ожидают декомпозиции и разметки под волну. В F6–F10 как обязательные подзадачи не входят.
- **После релиза (F11.1–F11.4)** — вне #105–#121: F11.1 «Люди и память» (эхо 2004-й, «один на один», recap «Ранее…», «ошибки учат»), F11.2 «Фрески оживают», F11.3 «Дом слышит», F11.4 «После финала».
- **Отложено / «хорошо бы»:** pinch-zoom, дополнительные полировочные ассеты.

**Решения и отложенные вопросы** (полный список — `docs/PLAN-NEXT.md` §9):

- **Решения 20.12.2026 (в силе):** старт P1 ∥ P1b ∥ F0 (#64 ведёт пользователь); `thermal_lamp.revealsWeakness` реализуем (пассивная подсветка уязвимостей в боевом UI, без изменения урона); `public/content/` = полная версия (`mode: "full"`), снимок прототипа — `content-src/prototype/` (`validate-content --mode prototype --root content-src/prototype`); сохранения — `schemaVersion: 3` с `MIGRATIONS[2→3]`, `ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2`; камера — базовый зум `0.6` и колесо мыши до ×2; проектор — в `z8_gallery`; «три доски» и ритм-загадка уже реализованы в F5.
- **Решения 26.12.2026:** голоса ролей (T1–T3), эпилоги пятерых (T4), «карта врёт» (T5), субтитры звука (T6), визуальная дорожка ритм-загадки (T7) — отдельными тикетами (#127–#133) вне #105–#121; recap «Ранее…», «ошибки учат», «один на один», эхо 2004-й — после релиза (F11.1); QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2; канон в F5–F10 не расширять; F5 (#105, #106) выполнена целиком по старому плану (PR #126, `4ef52d0`).
- **Отложено (не блокирует F6):** источник живописного арта F7 (уточнить до старта #108/#109), pinch-zoom, расширение канона сверх F6 (чтение вслух, реставрация слоями, «Цвет 13» и т. п.) — только отдельными тикетами/после релиза по явному решению пользователя. Открытые вопросы F6 — `docs/PLAN-NEXT.md` §9.2.
