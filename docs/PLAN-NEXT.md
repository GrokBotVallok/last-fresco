# PLAN-NEXT.md — следующий этап «Последней фрески»: закрытие прототипа и переход к полной версии

**Статус:** план следующего этапа после завершения волн W1–W7 и пилота ×16. **Редакция 4 от 27.12.2026:** P1, P1b и F0–F5 выполнены, следующая волна — F6 (#107, контент Z8 и финал); #108 (арт Z4–Z5) разблокирована. Зафиксированы решения 26.12.2026 (§9.3): голоса ролей, эпилоги пятерых, «карта врёт», субтитры звука и визуальная дорожка ритм-загадки — отдельными тикетами **T1–T7** (#127–#133) вне объёма #105–#121; F11.1–F11.4 — после релиза; QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2. Решения 20.12.2026 (редакция 3, §9.1) в силе: `public/content/` = полная версия (`mode: "full"`), снимок прототипа — `content-src/prototype/`, `GameState` v3 (`SCHEMA_VERSION = 3`, `MIGRATIONS[2→3]`), `ManifestSchema.schemaVersion = 2`; камера — `CAMERA_ZOOM_BASE = 0.6` и колесо до ×2 (§3.5). #64 — ручная задача пользователя (см. §6).
**База аудита:** `main` @ `339a288` (27.12.2026), рабочее дерево чистое (исторический аудит 20.12.2026 — `8de71af`).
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

### Журнал редакций `PLAN-NEXT.md`

| Дата | Что изменилось | Источник | Разделы |
|---|---|---|---|
| 20.12.2026 | Редакция 1: аудит `main` @ `8de71af`, план закрытия прототипа (P0–P2) и полной версии (F0–F10), контракты, 44 задачи-кандидата, риски, открытые вопросы | Аудит Архитектора 20.12.2026; `PLAN.md` §10 | весь документ |
| 20.12.2026 | Редакция 2: зафиксированы решения пользователя — старт **P1 ∥ F0** (#64 — ручная задача пользователя); `thermal_lamp.revealsWeakness` **реализуем** (пассивная подсветка уязвимостей в боевом UI, без изменения урона); контент-пак **`public/content/` = полная версия** (`mode: "full"`), снимок прототипа — **`content-src/prototype/`**; сохранения — **`schemaVersion: 3`** с `MIGRATIONS[2→3]` (не обратимое расширение v2), `ManifestSchema.schemaVersion` отвязан (`CONTENT_SCHEMA_VERSION = 2`). Вопросы «анимация шага», «арт F7», «E6» помечены отложенными и не блокирующими старт | Ответы пользователя 20.12.2026 | Шапка, §1.2, §2.2, §2.3, §3.1, §5–§10, Журнал |
| 20.12.2026 | Редакция 3: добавлена задача **P1b** — камера `ExploreScene`: базовый отдалённый зум `CAMERA_ZOOM_BASE = 0.6` (×1.67) и **зум колесом мыши** до `CAMERA_ZOOM_MAX = 2` (шаг/сглаживание/clamp, вертикальное смещение фокуса, только режим `explore`); контракт — §3.5, задача 2а в §7, риски и DoD | Требование и уточнение пользователя 20.12.2026 | Шапка, §1.2, §3.5, §6, §7, §8, §10 |
| 26–27.12.2026 | Редакция 4: решения 26.12.2026 по «дешёвым идеям» — голоса ролей (T1–T3), эпилоги пятерых (T4), «карта врёт» (T5), субтитры звука (T6), визуальная дорожка ритма (T7) отдельными тикетами (#127–#133) вне объёма #105–#121; F5 (#105, #106) — целиком по старому плану и выполнена (PR #126, `4ef52d0`); «эхо 2004-й», «один на один», recap «Ранее…», «ошибки учат» — после релиза (F11.1); QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2; канон в F5–F10 не расширяется. Актуализированы статусы P1/P1b/F0–F5, следующий — F6 (#107); база — `main` @ `339a288` | Вчерашний план 26.12.2026; решения пользователя; `git log`; прогоны 27.12.2026 | Шапка, Журнал, чек-лист, §1, §3–§4, §6–§10 |

### Чек-лист выполнения волн (актуально на 27.12.2026, `main` @ `6e8b63a`)

- [ ] **P0** — #64 (ручной QA на телефоне и финальный прогон по метрикам ×16)
- [x] **P1** — #78 (`thermal_lamp.revealsWeakness` в боевом UI, влито `7ff6c0a`)
- [x] **P1b** — #79 (камера `ExploreScene`: зум `0.6` и колесо до ×2, влито `b29b42d`)
- [ ] **P2** *(отложено; решение 26.12.2026: QTE `blur`/`visibilitychange` и suspend-автосейв остаются здесь, в F10 не вытаскиваются)* — #82, #83, #84, #85 (анимация шага, hover UI, QTE E6, чистка `atelier`)
- [x] **F0** — #80, #81, #122 (`docs/FULL-DESIGN.md`, ADR режима `full`, правка ссылок, влито `eafbcfe`)
- [x] **F1** — #86, #87, #88, #89 (`GameState v3`, схемы, `MIGRATIONS[2→3]`, снимок прототипа и `--root`, влито `99ca64d`)
- [x] **F2** — #90, #91, #92, #93, #94, #96 (системы правил без Phaser; #95 проектор закрыта ранее; PR #123, влито `1dc52dd`)
- [x] **F3** — #97, #98, #99, #100, #101, #102 (боссы Z5/Z7/Z8, враги, предметы, QTE, тесты RNG и баланса; PR #124, влито `be4c7a5`)
- [x] **F4** — #103, #104 (контент Z4–Z5; PR #125, влито `7d3f78c`)
- [x] **F5** — #105, #106 (контент Z6–Z7; PR #126, влито `4ef52d0`)
- [x] **F6** — #107 (контент Z8 и финал; PR #134, влито `9308342`)
- [x] **F7** — #108, #109 (живописные ассеты и звук Z4–Z8; PR #135, влито `0be6bb4`)
- [x] **F8** — #110, #111, #112 (`FullSpec`, `FullValidator`, негативные тесты; влито `ac3589a`)
- [x] **F9** — #113, #114, #115, #116, #117 (UI полной версии; PR #136, влито `c235767`)
- [ ] **F10** — #118, #119, #120 выполнены (PR #137, влито `6e8b63a`); остаётся #121 (ручной QA в браузере и на телефоне)

**Отдельные тикеты обновлений (решение 26.12.2026; вне объёма #105–#121; рабочие ID; GitHub-issues #127–#133):**

- [ ] **T1** (#127) — голоса ролей Z6–Z7 (после F5 — разблокирован; не входит в #105/#106)
- [ ] **T2** (#128) — голоса ролей Z8 (после #107; не входит в #107)
- [ ] **T3** (#129) — голоса ролей, добор Z1–Z5 (F9/F10)
- [ ] **T4** (#130) — эпилоги пятерых (F9/F10; не входит в #114)
- [ ] **T5** (#131) — «карта врёт» (F9; не входит в #116)
- [ ] **T6** (#132) — субтитры звука (F9/F10; не входит в #117)
- [ ] **T7** (#133) — визуальная дорожка ритм-загадки Z5 (F9; не входит в #116)

**После релиза (F11; вне #105–#121):** F11.1 «Люди и память» (эхо 2004-й, «один на один», recap «Ранее…», «ошибки учат»), F11.2 «Фрески оживают», F11.3 «Дом слышит», F11.4 «После финала» — см. §6.

---

## 1. Анализ текущего состояния (факты на 27.12.2026)

**Сводка 27.12.2026 (`main` @ `339a288`, после F5 #105/#106):** закрыты P1 (#78), P1b (#79) и волны F0–F5. Следующая — **F6 (#107, контент Z8 и финал)**; #108 (арт Z4–Z5) уже разблокирована. Открыты F6 (#107), F7 (#108–#109), F8 (#110–#112), F9 (#113–#117), F10 (#118–#121); #64 (P0) — ручная задача пользователя; P2 (#82–#85) отложены. Решения 26.12.2026 — §9.3: обновления T1–T7 (#127–#133) ведутся отдельными тикетами вне #105–#121, F11.1–F11.4 — после релиза, QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2, канон в F5–F10 не расширяется.

### 1.1. Что реализовано и проверено

| Блок | Факт | Где подтверждено |
|---|---|---|
| Прототип Z1–Z3 | снимок `content-src/prototype/`: 10 комнат (9 + stub `z4_corridor`), 43 события, 5 героев, 12 предметов, 4 монстра, 7 таблиц встреч, 5 документов (`note_01..03`, `fresco_01..02`, 3 с `truth: 1`), `ending_0`, 1 тест-сейв; `mode: "prototype"`, `schemaVersion: 2` | `content-src/prototype/`; `docs/ARCHITECTURE.md`; `validate-content` |
| Пилот ×16 | Холст 1920×1080 (`SCREEN_SCALE = 4`), `WORLD_SCALE = 16`, мировой тайл 256, `pixelArt: false`, `LINEAR`, 17 сцен ×4, прогресс загрузки, WebP (#63); камера — `CAMERA_ZOOM_BASE = 0.6` и колесо до ×2 (#79, §3.5) | `план-х16.md`; `docs/ARCHITECTURE.md`; `src/core/constants.ts` |
| Живописный арт | 24 WebP в `public/art/**` + `public/tilesets/mansion.webp` (2066×1034, margin/spacing 2): герои #56, тайлсет #57, мир/маркеры/трупы/декали #58, иконки #59, враги/босс #60, портреты #61, записки/фрески #62 | `план-х16.md`; `docs/CHECKLIST.md` §0 |
| Гибель/трупы/декали | #32 закрыт: 6 кадров по 90 мс, `hero_<id>_corpse` 384×256, декали 256×256, `state.deaths` | `docs/ARCHITECTURE.md` §`DeathSystem` |
| P1 и P1b | **P1 (#78):** `thermal_lamp.revealsWeakness` — пассивная подсветка уязвимостей в боевом UI, влито `7ff6c0a`. **P1b (#79):** камера `ExploreScene` — базовый зум `0.6` и колесо мыши до ×2, влито `b29b42d` | `git log`; `docs/ARCHITECTURE.md`; §3.5 |
| F0–F3 | **F0:** канон `docs/FULL-DESIGN.md` и ADR (`eafbcfe`). **F1:** `GameState` v3, схемы, `MIGRATIONS[2→3]`, снимок прототипа и CLI `--root` (`99ca64d`). **F2:** системы правил без Phaser (`1dc52dd`). **F3:** боевые паттерны, запасные предметы, `qte_glass`/`qte_beam` (`be4c7a5`) | `git log`; `docs/ARCHITECTURE.md`; `docs/FULL-DESIGN.md` |
| F4–F5 — полный пак `public/content/` | 20 комнат (Z1–Z7), 94 события, 20 предметов, 9 монстров (6 обычных + 3 босса), 17 таблиц встреч, 15 документов (9 truth), 1 концовка (`ending_0`), 1 тест-сейв; `mode: "full"`, `schemaVersion: 2`. Есть `z4_corridor`/`z4_studio`/`z5_*`, `qte_glass`, `boss_damp`, `qte_beam` (в `z6_top`), перекраска `z6_top` (`repaint_tower`), ритм насоса (`ev_pump_panel`), `lock_cellar`/`coal_chute`, `knight_mannequin`, `boss_keeper`, `key_hall_1`, документы Z4–Z7 | `public/content/`; `tests/content/full/`; PR #125 (`7d3f78c`), PR #126 (`4ef52d0`) |
| Проверки 27.12.2026 | `npm.cmd test` — 101 файл / 690 тестов, все прошли; `npm.cmd run lint` — чисто; `npm.cmd run build` — успешно (предупреждение Vite о чанке ~1.83 МБ); `validate-content` — `content ok: 10 rooms, 43 events, ..., 5 notes, 1 test saves (mode prototype)`; `validate-content:full` — `content ok: 20 rooms, 94 events, 1 endings, 5 heroes, 20 items, 9 monsters, 17 encounter tables, 15 notes, 1 test saves (mode full)` (пока только `validateGeneric`, без проверок F8) | прогон 27.12.2026; `package.json` |
| Issues / PR | Закрыты #78, #79, #80–#81, #86–#106, #122–#126; открыты P0 #64, P2 #82–#85, F6 #107, F7 #108–#109, F8 #110–#112, F9 #113–#117, F10 #118–#121; открытых PR нет | `git log`; GitHub |

### 1.2. Что остаётся незакрытым в прототипе/пилоте

| # | Пункт | Факт | Источник / ссылка | Класс |
|---|---|---|---|---|
| 1 | QA на телефоне и финальный прогон ×16 (#64) | Не выполнен: проверка памяти, ориентации, читаемости, времени старта < 5 с на мобильной сети, ручной чек-лист браузера/устройства не пройден. **Решение 20.12.2026:** остаётся ручной задачей пользователя; старт P1/P1b/F0 не блокирует; на 27.12.2026 всё ещё открыт | `план-х16.md` §Порядок работ п. 9, §Риски; `docs/CHECKLIST.md` §4, §6 | **Обязательное** (P0, ведёт пользователь) |
| 2 | Анимация шага героя | Один кадр на направление при крупном герое (256×384): шаг плохо читается. **Решение 20.12.2026:** отложено, не блокирует старт | `план-х16.md` §Риски | Отложено (P2) |
| 3 | Hover-состояние UI | В `DESIGN.md` §2.2 отмечено «❌ нет»: курсор мыши не подсвечивает строки. **Решение 20.12.2026:** отложено, не блокирует старт | `DESIGN.md:122` | Отложено (P2) |
| 4 | Открытые вопросы E6 и браузерный UX | Звуковые подписи QTE (сейчас только `sfx_ui_confirm`/`sfx_ui_deny` на результате), потеря фокуса вкладки в QTE (`blur`/`visibilitychange`), строка автосохранения на `PrototypeEndScene`, визуальные пороги, suspend-автосейв при закрытии вкладки. **Решение 20.12.2026 и 26.12.2026:** отложены и остаются в P2, в F10 не вытаскиваются; пункт о дробном масштабе снят `Phaser.Scale.FIT` ×16 | `PLAN.md` §8.1; `src/scenes/QTEScene.ts`; §9.3 | Отложено (P2) |
| 5 | Легаси-хвост `EndingSystem.testSaveSpawn` | Запасная комната `'atelier'` от старого среза в списке предпочтений (не влияет на прототип, т.к. не найдена); чистка — #85 в P2 | `src/systems/EndingSystem.ts` | Отложено (P2, #85) |
| 6 | #31, #33, #41 | Закрыты как **not planned** и не внедрены: палитра арт-библии, портреты 48×48, шрифты/9-slice/целочисленный масштаб. Это зафиксированные решения, а не дефекты; три выражения портретов реализованы (#61) | `PLAN.md` §0.2; `DESIGN.md` §4 | Решение зафиксировано |

**Закрыто:** P1 (#78, `thermal_lamp.revealsWeakness`, влито `7ff6c0a`); P1b (#79, камера `0.6` + колесо до ×2, влито `b29b42d`); #32, #35, #56–#62 и волны W1–W7.

### 1.3. Что из полной версии ещё не реализовано (после F5)

| Аспект | Текущее состояние | Где в коде/контенте |
|---|---|---|
| Комнаты | 20 из 22 (Z1–Z7): Z1–Z3 + Z4–Z5 (F4) + Z6–Z7 (F5); нет `z8_gallery` и `z8_hall` (F6) | `public/content/rooms.json`; `PLAN.md` §3.2 |
| План усадьбы | Всё ещё 9 комнат прототипа + туман `east_wing`; 22 комнаты и снятие тумана — F6 | `public/content/plan.json` |
| Документы и правда | 15 из 17 документов, 9 из 11 записей правды; нет `fresco_07` и `note_08` (обе с truth +1, F6); порог `truth_count >= 5` уже достижим | `public/content/notes.json`; `PLAN.md` §3.4 |
| Кассеты | `NoteSchema.kind: cassette` есть; `cassette_01`/`cassette_02` в контенте, `CassetteSystem` (F2) и `cassette_02_heard` (F5) работают; вкладка «Кассеты» в `JournalScene` — заглушка до F9 | `src/core/schemas.ts`; `src/systems/CassetteSystem.ts`; `docs/ARCHITECTURE.md` |
| Концовки | Код `EndingSystem` и условия `EndingSchema.when` готовы (F1–F2), но `endings.json` содержит только `ending_0`; `ending_1..ending_5` и тест-сейвы на каждую концовку и ветви `ending_3` — F6 | `src/systems/EndingSystem.ts`; `public/content/endings.json`; `public/content/test-saves.json` |
| Финальный выбор | `FinalChoiceSystem` и `finalChoice` в состоянии готовы (F1–F2); контент Z8 и экран выбора — F6/F9 | `src/systems/FinalChoiceSystem.ts` |
| Перекраска, ритм-загадка, `timers`, проектор | Системы и конфиги F2 (`RepaintSystem`, `RhythmPuzzleSystem`, `TimerSystem`) и контент Z6/панели насоса (F5) есть; визуал/UI и доработка ритм-загадки — F9/T7 (#133); проектор Z8 — F6/F9 | `src/core/repaintConfig.ts`, `rhythmConfig.ts`; `public/content/events.json` |
| Предметы полной версии | 20 из 21: есть `flash_camera_spare`, `crowbar`, `dictaphone_spare`, `key_tower`, `cassette_01`, `cassette_02`, `lens_tower`, `key_hall_1`; нет `key_hall_2` (F6) | `public/content/items.json` |
| Враги и боссы | 9 из 10 монстров: 6 обычных (включая `wall_crawler`, `garden_scarecrow`, `knight_mannequin`) и 3 босса (`boss_butler`, `boss_damp`, `boss_keeper`); нет `boss_seversky` (F6) | `public/content/monsters.json`; `01` §0; 02 §8.1–8.3 |
| QTE полной версии | `qte_glass` (Z5, 1500 мс / 12 HP) и `qte_beam` (Z6, 1200 мс / 14 HP) — в контенте и `qteConfig.ts`; `qte_beam` срабатывает в `z6_top` (`ev_qte_beam`) | `src/core/qteConfig.ts`; `public/content/events.json`; 02 §7.4 |
| Валидатор `full` | Скрипт `validate-content:full` есть, но режим `full` пока выполняет только `validateGeneric`; `FullSpec`/`FullValidator`/`validateFull` и BFS 31 подмножества на 22 комнатах — F8 | `src/systems/ContentValidate.ts`; `tools/validate-content.ts`; `docs/ARCHITECTURE.md` §Валидатор |
| F7 (арт/звук) | Живописные ассеты и звук Z4–Z8 ещё не закрыты: #108 (Z4–Z5) уже разблокирована, #109 (Z6–Z8) — после F6 | `public/art/**`; `public/audio/**` |

---

## 2. Архитектурное решение следующего этапа

### 2.1. Принципы (сохраняются)

1. Правила — в `src/core`, `src/systems`, `src/battle` без Phaser (`tests/core/noEngine.test.ts`); сцены только рисуют и пробрасывают ввод.
2. `Session` — единственный владелец `GameState` и переходов режимов.
3. Контент data-driven и валидируемый (Zod + статика + BFS); все читаемые строки — в `public/i18n/ru.json`.
4. Детерминизм: только `Rng`; порядок вызовов RNG фиксирован и покрыт тестами; `Math.random()` в правилах запрещён.
5. Никаких магических литералов: размеры, координаты, тайминги, шансы, цвета, id, ключи и строковые метки — в именованных константах/конфигах (`PLAN.md` §1.1 п. 8, §1.3; `docs/ARCHITECTURE.md` §Константы и конфигурация).
6. Целевой стиль — живописный (`план-х16.md`): мир ×16, экран ×4, WebP, линейная фильтрация.

### 2.2. Режим контента полной версии (принято 20.12.2026; ADR фиксирует в F0)

- **Один репозиторий, один активный контент-пак — `public/content/` = полная версия (принято).** Полная версия — надмножество прототипа: id комнат, событий, флагов, предметов и героев Z1–Z3 сохраняются (01 §0); `public/content/` становится набором полной версии с `manifest.mode = "full"` (схема уже допускает `'full'` — `src/core/schemas.ts:547`). Прототипный контент в `public/` не остаётся.
- **Снимок прототипа для регрессии — `content-src/prototype/` (принято).** Текущий набор Z1–Z3 + stub `z4_corridor` переносится без изменений: `content-src/prototype/content/*.json`, `content-src/prototype/maps/*.tmj`, `content-src/prototype/i18n/ru.json`; `manifest` снимка — `schemaVersion: 2`, `mode: "prototype"`. Регрессию охраняют `validate-content --mode prototype --root content-src/prototype` (CLI читает каталог целиком через существующий `--root`, `tools/validate-content.ts`) и `PrototypeSpec`/`PrototypeValidator` (без изменений). **Снимок не ломается бампом состояния до v3:** (а) версия состояния `GameState`/сейвов отвязана от версии манифеста — `SCHEMA_VERSION = 3` в `GameStateSchema`, а `ManifestSchema.schemaVersion` использует `CONTENT_SCHEMA_VERSION = 2` (формат контент-пака не меняется: оба манифеста — и полный, и снимок — остаются `schemaVersion: 2`, различие только в `mode`); (б) в снимке нет сохранений состояния (`test-saves.json` — только `id/endingId/alive/flags`, без `schemaVersion`); (в) расширение контентных Zod-схем (`NoteSchema.kind: 'cassette'`, поля `EndingSchema.when`, `Condition`/`Action` и т. п.) — только новые **необязательные** поля, поэтому JSON снимка валиден и в v3-кодовой базе; (г) `PrototypeSpec`/`PrototypeValidator` не читают `SCHEMA_VERSION` и проверяют канонический набор прототипа как раньше.
- **Конец прототипа решает контент, а не код.** В снимке прототипа `z4_corridor` остаётся stub с `ev_proto_end`; в полном контенте `z4_corridor` — реальная комната Z4 (реестр F0), а `ev_proto_end` заменяется первым событием Z4. Никаких проверок `manifest.mode` в `EventRunner`/`Session` для ветвления контента.
- **Сохранения — `schemaVersion: 3` с явной миграцией (принято).** `GameState` v3: `finalChoice: string | null`, типизированные `repaint` и `timers` (дефолты `{}`/`[]`), `schemaVersion: 3` (`SCHEMA_VERSION = 3` в `src/core/constants.ts`; `GameFactory` пишет v3). `SaveSystem`: в существующий цикл `migrate` (`while raw.schemaVersion !== SCHEMA_VERSION`) добавляется `MIGRATIONS[2→3]` — цепочка v0/v1 → v2 → v3; миграция переводит `schemaVersion` в 3 и заполняет новые/типизированные поля дефолтами без потери данных. Ключи хранения `game.save.v2.slot1..3`/`game.save.v2.auto` по умолчанию **не переименовываются** (версия живёт в `state.schemaVersion` blob; опция F1 — перейти на `game.save.v3.*` с одноразовым чтением v2-ключей по образцу `poslednyaya-freska:v1`, если это признают нужным). Сохранение прототипа v2 (слот/авто/экспорт) читается в сборке полной версии, мигрирует 2→3 и загружается — тесты F1 и F10; даунгрейд (v3-сейв в старом прототипном билде) не поддерживается и отклоняется существующим `SaveError`. Ключи `game.save.v2.*` остаются именами ключей, а не версией схемы.
- **Карты и ассеты — общие.** `content-src/maps/*.json` (30×14) → `public/maps/*.tmj`; тайлсет(ы) зон расширяются с сохранением контракта `margin`/`spacing` 2 px и `WORLD_TILE = 256`; живописные WebP поставляются по зонам.
- **Ленивая загрузка по зонам (mitigation риска памяти).** С ростом с 10 до 22 карт и ростом арта видеопамять и время старта растут; в F1/F7 предусмотреть загрузку ассетов зоны по требованию (конфиг `*Assets`/`zoneAssets`, тот же подход, что `BOOT_SPRITESHEETS`/`BOOT_IMAGES`), с сохранением прогресс-бара и метрики старта < 5 с. Если замеры #64 покажут запас — можно оставить полную предзагрузку.

### 2.3. Структура модулей (добавления полной версии)

```
src/
  core/
    constants.ts           # SCHEMA_VERSION = 3 (GameState/сейвы), CONTENT_SCHEMA_VERSION = 2 (manifest)
    schemas.ts             # GameState v3 (typed repaint/timers/finalChoice), Note cassette, Ending conditions, Condition/Action, Monster phases
    repaintConfig.ts       # NEW: слои/состояния перекраски, цвета (арт-библия §3), тайминги
    cassetteConfig.ts      # NEW: параметры прослушивания/плеера (F0/F2)
    finalConfig.ts         # NEW: порог truth_count >= 5, варианты финального выбора (F0/F2)
  systems/
    SaveSystem.ts          # MIGRATIONS[2→3], GameState v3 в слотах/авто/экспорте (ключи game.save.v2.* сохраняются)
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
  prototype/               # NEW (принято): снимок прототипа Z1–Z3: content/*.json, maps/*.tmj, i18n/ru.json (manifest schemaVersion 2, mode prototype)
public/
  content/                 # полная версия (принято): manifest.mode = "full", 22 комнаты, 17 документов, ending_0..5
  content/plan.json        # 22 комнаты, туман снят
  i18n/ru.json             # тексты полной версии
  art/**, tilesets/**      # живописные ассеты зон Z4–Z8
  audio/**                 # amb_z4..z8, новые sfx
tools/
  validate-content.ts      # --mode full становится полноценным; снимок прототипа через --root content-src/prototype
tests/
  systems/full/*.test.ts, battle/full/*.test.ts, content/full/*.test.ts, fixtures/saves/ (сейв прототипа v2 для миграции 2→3)
```

---

## 3. Контракты взаимодействия

### 3.1. Схемы данных (F1; `GameState` v3 и контент-пак — приняты 20.12.2026, имена полей — проект, финализируется в F0/F1)

| Контракт | Было | Становится |
|---|---|---|
| `GameState.schemaVersion` | `2` (`SCHEMA_VERSION`) | **`3`** (`SCHEMA_VERSION = 3` в `src/core/constants.ts`); `GameFactory` пишет 3; `SaveSystem.MIGRATIONS[2→3]` переводит сейвы v2 → v3 (в т. ч. цепочку v0/v1 → v2 → v3); ключи `game.save.v2.*` по умолчанию сохраняются |
| `Manifest.schemaVersion` | `2` (тот же `SCHEMA_VERSION`) | **`2` (`CONTENT_SCHEMA_VERSION = 2`)** — отвязано от версии состояния: оба манифеста (полный `mode: "full"` и снимок `content-src/prototype/` с `mode: "prototype"`) остаются `schemaVersion: 2`, формат контент-пака не меняется |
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
| `Manifest.mode` | `'prototype' \| 'full'` | без изменений; `public/content/manifest.json` — `mode: 'full'`, `schemaVersion: 2`, `plan: 'content/plan.json'`; снимок `content-src/prototype/manifest.json` — `mode: 'prototype'`, `schemaVersion: 2` |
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
- `validate-content --mode prototype --root content-src/prototype` остаётся зелёным (регрессия прототипа; снимок на `manifest.schemaVersion: 2`, `mode: "prototype"`; см. §2.2).

### 3.4. Контракт UI-слоя (F9)

- `JournalScene`: вкладка «Кассеты (n)» активна в полном контенте (в снимке прототипа — заглушка), список, «Прослушать» → плеер/расшифровка, флаг `cassette_<id>_heard`, `notesFound`.
- `EndingScene`: рендер любой концовки из `endings.json` (заголовок, абзацы, статистика, «В меню»/«Загрузить»); вариант `ending_3` — по контракту F0.
- Финальный выбор: экран/секция с вариантами, доступность выбора по условиям (`truth_count >= 5`, флаги), запись `finalChoice`; `Esc/X` не обходит обязательный выбор.
- `BattleScene`: индикация тумана (`fog`), фаз (`phase`), призванных теней, статуса «Слои не поддаются», реплик боссов; `flash_camera_spare` — шанс 50% в логе.
- `ExploreScene`: визуал перекраски (слои `repaint`), ритм-загадка/проектор — по F0; туман на карте снят.
- `MapScene`: 22 комнаты, все связи, без зоны `east_wing` (если F0 не решит иначе).
- `tutorial.ts`/`ru.json`/`settings.ts`: подсказки новых механик, тексты, доступность — по 03 §5/§8 с расширением на полную версию.
- Все раскладки — ×4 (1920×1080), константы в `*Layout.ts`/`*Config.ts`, без магических литералов.

### 3.5. Камера `ExploreScene`: базовый зум и зум колесом мыши (P1b; принято 20.12.2026)

| Константа (модуль `src/core/constants.ts` рядом с `CAMERA_MARGIN_*`) | Значение | Обоснование / происхождение (комментарий в коде обязателен) |
|---|---|---|
| `CAMERA_ZOOM_BASE` | `0.6` | Требование пользователя 20.12.2026: отдалить в 1.5–2 раза (`0.5–0.67`). `0.6` ≈ ×1.67 — середина диапазона: между полосами видно ~12.5 × 5.05 тайла (было ~7.5 × 3), герой на экране 154×230 px (~21% высоты вместо ~36%), маркеры 128 → 77 px и иконки 256 → 154 px остаются читаемыми; `0.5` даёт 15 × 6 тайлов и героя 128×192 px (слишком мелко) |
| `CAMERA_ZOOM_MAX` | `2` | Требование пользователя: «до ×2» относительно текущего масштаба (`zoom = 1`). Верхняя граница физически оправдана: при zoom 2 герой 256×384 → 512×768 экранных px и почти заполняет просвет между полосами 776 px (768 px), выше — уже не помещается |
| `CAMERA_ZOOM_STEP` | `0.1` | Шаг одного щелчка колеса (аддитивный, в единицах zoom); от `0.6` до `2.0` — 14 шагов; конкретное значение фиксируется тестом |
| `CAMERA_ZOOM_LERP` | `0.2` | Сглаживание приближения текущего зума к целевому за кадр (в `update()` сцены); при `reduceAnimations` из `settings.ts` — мгновенно (lerp = 1) |
| `CAMERA_ZOOM_WHEEL_DIR` / знак | `deltaY < 0` — приближение, `deltaY > 0` — отдаление | Стандартная семантика колеса; знак — в именованной константе/функции |

- **Чистые функции в `src/exploreLayout.ts`** (без Phaser, тестируются в Vitest): `clampCameraZoom(zoom): number` (clamp в `[CAMERA_ZOOM_BASE, CAMERA_ZOOM_MAX]`), `nextCameraZoom(current, wheelDeltaY): number` (шаг `CAMERA_ZOOM_STEP` по знаку `deltaY`, затем clamp), `cameraVerticalOffset(zoom, heroFrameH): number` — вертикальное смещение фокуса, чтобы экранная позиция ног героя была `max(SCREEN_H / 2, TOP_BAR_H + HERO_FRAME_H × zoom)` (при zoom ≤ ~1.09 смещение 0; при zoom 2 ноги на ~888–896 px, голова на 120–128 px — герой целиком между полосами); `cameraVisibleWorld(zoom)` — видимая область мира (ширина `SCREEN_W / zoom`, высота между полосами `(SCREEN_H − TOP_BAR_H − HUD_H) / zoom`).
- **`ExploreScene`:** в `create()` — `camera.setZoom(CAMERA_ZOOM_BASE)` (или текущий зум сессии) и `camera.setFollowOffset(0, cameraVerticalOffset(zoom, HERO_FRAME_H))`; подписка на `wheel` (`this.input.on('wheel', ...)`) только когда `session.mode === 'explore'` (в `dialog`/`longAction`/`doc`/`qte`/`battle`/`menu`/`inventory`/`groups`/`journal`/`map`/`save`/`pause`/`settings`/`prototypeEnd`/`ending` зум не меняется); в `update()` — плавная интерполяция текущего зума к целевому (`CAMERA_ZOOM_LERP`, при `reduceAnimations` — сразу), применение `camera.setZoom(current)` и пересчёт `cameraVerticalOffset`; очистка подписки в `shutdown` (правило повторного входа сцены, `docs/ARCHITECTURE.md` §Повторный вход в сцену).
- **Границы и края:** `cameraBounds(room)` и запасы 412/476/832 проверяются на всём диапазоне `[0.6, 2]` тестами: при базовом зуме ноги/голова героя на краевых рядах не уходят под полосы; при `zoom = 2` вертикальное смещение удерживает героя в просвете 120..896 px; чёрные поля за краем карты у стен допустимы (уменьшаются при отдалении: 832 мировых px при 0.6 — это ~26% экрана против ~43% при zoom 1; при приближении у края ~37%).
- **Ввод и браузер:** колесо над canvas не скроллит страницу (Phaser `preventDefaultWheel`/явный `preventDefault` на `wheel`-событии canvas); `UIScene` и модальные сцены ×4 не подписываются на `wheel` и не вызывают `setZoom`; бой/документы/карта/сохранение и др. не масштабируются. Проверка — тестом (в `UIScene`/`BattleScene` нет вызова `setZoom`) и вручную колесом на модальном экране.
- **Зум между комнатами и загрузками:** выбранный зум живёт в сцене в рамках сессии; при смене комнаты — `camera.centerOn` с текущим зумом и пересчёт границ/смещения; новая игра/загрузка начинают с `CAMERA_ZOOM_BASE`. В `GameState` зум не пишется (презентация, не правила).
- **Читаемость:** имена героев (`HERO_NAME_FONT_SIZE = 40` мировых px) при 0.6 станут 24 экранных px и 80 px при 2 — при визуальной проверке при необходимости поднять константу (напр. `12 * SCREEN_SCALE`) с комментарием; маркеры 128 px (77 px при 0.6), иконки предметов 256 px (154 px), трупы 384×256 (230×154), декали 256 (154) — оценить на скриншотах.
- **Производительность:** видимая область вырастает с ~32 до ~88 тайлов (12.5 × 7.03) при 0.6; тайлмап 30×14 = 420 тайлов, рендер тайлами с кулингом камеры остаётся дешёвым; глубина и сортировка по `tile y` не меняются.
- **Отложено (не блокер):** pinch-zoom на тач-устройствах, кнопки зума в тач-панели, сохранение зума в настройках.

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
npm.cmd test                    # vitest run (101 файл / 690 тестов на 27.12.2026)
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

Для снимка прототипа (после F1): `npm.cmd exec -- tsx tools/validate-content.ts --mode prototype --root content-src/prototype`.
Точечные тесты: `npm.cmd exec -- vitest run tests/content/playthrough.test.ts`.

---

## 6. Поэтапный план внедрения

Обозначения: **P** — закрытие прототипа; **F** — полная версия. Приоритет: P0/P1/P1b и F-волны — обязательны; P2/P3 — отложены/«хорошо бы». Зависимости указаны по волнам; внутри волны задачи можно вести параллельно, если не пересекаются файлы.

**Решения пользователя 20.12.2026 (старт):** **P1 и F0 запускаются параллельно**; **P1b (камера)** — приоритетная быстрая правка, запускается сразу же (рядом с P1/F0); **P0 (#64)** остаётся ручной задачей пользователя и старт не блокирует; **F1** — после F0; **P2** (анимация шага, hover, E6) отложены и старт не блокируют.

**Статус на 27.12.2026 (`main` @ `339a288`):** **P1 (#78), P1b (#79) и F0–F5 выполнены**; **F5** (#105, #106) реализована целиком по прежнему плану (PR #126, `4ef52d0`) — без T1–T7 (#127–#133). **Следующая волна — F6 (#107, контент Z8 и финал)**; **#108 (F7, арт Z4–Z5) разблокирована**. **Решения 26.12.2026 (§9.3):** голоса ролей, эпилоги пятерых, «карта врёт», субтитры звука и визуальная дорожка ритм-загадки — отдельными тикетами **T1–T7** (#127–#133) вне объёма #105–#121; «эхо 2004-й», «один на один», recap «Ранее…», «ошибки учат» — после релиза (F11.1); QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2; канон в F5–F10 не расширяется. P0 (#64) — по-прежнему ручная задача пользователя; P2 (#82–#85) отложена.

### Этап P — закрытие прототипа (до/параллельно F0)

| Волна | Содержание | Зависимости | Критерии приёмки |
|---|---|---|---|
| **P0** | #64: QA на телефоне и финальный прогон по метрикам `план-х16.md` (память, ориентация, читаемость, время старта < 5 с, ручной чек-лист `docs/CHECKLIST.md` §4), фиксация результата в `docs/CHECKLIST.md` §0, закрытие #64. **Ручная задача пользователя** (решение 20.12.2026) | нет; старт P1/P1b/F1 не блокирует | Чек-лист §4 пройден на устройстве/браузере; метрики зафиксированы; `build`/`lint`/`test`/`validate-content` зелёные; #64 закрыт |
| **P1** | `thermal_lamp.revealsWeakness`: **реализовать** (решение 20.12.2026) — пассивная подсветка уязвимостей в боевом UI по 02 §1.3, без изменения урона: чистая функция правила (какие цели уязвимы для доступных действующему герою предметов — `kitWeak`/`restorer_kit`/`restorer_kit_spare`, `ghost`/`flash_camera`, `prayImmune` и т. п.) + отображение в панели цели/списке предметов `BattleScene`; тексты — в `ru.json`; тест на поведение (подсветка есть/нет по предметам действующего героя и меткам монстра; формулы и лог боя не меняются) | нет (параллельно F0) | Код, типы, контент, документация (`docs/ARCHITECTURE.md` §Бой, `README.md`) и тесты согласованы; `test`/`lint`/`validate-content` зелёные |
| **P1b** | **Камера `ExploreScene`: базовый отдалённый зум + зум колёсиком мыши до ×2** (требование пользователя 20.12.2026; приоритетно, быстрая правка восприятия; контракт — §3.5). Базовый вид отдаляется в 1.5–2 раза: `CAMERA_ZOOM_BASE = 0.6` (≈ ×1.67); колесо мыши в `ExploreScene` меняет зум в диапазоне `[CAMERA_ZOOM_BASE, CAMERA_ZOOM_MAX = 2]` шагом `CAMERA_ZOOM_STEP` с плавным сглаживанием (`CAMERA_ZOOM_LERP`), clamp; только режим `explore` (модальные экраны/`UIScene`/бой/документы зум не меняют и не масштабируются); `wheel` не скроллит страницу; пересчёт/проверка зависимых параметров: запасы `CAMERA_MARGIN_TOP/BOTTOM/SIDE` (412/476/832), `CAMERA_DEADZONE`, `CAMERA_LERP`, снап `centerOn` при смене комнаты, вертикальное смещение фокуса при приближении (иначе на zoom > ~1.09 голова героя уходит под верхнюю полосу/за экран — см. §3.5); читаемость имён/маркеров/иконок/декалей; тесты чистых функций зума, `exploreCamera`, `constants`; пометки в `план-х16.md`/`docs/ARCHITECTURE.md`/`DESIGN.md`/`README.md`; скриншот. Pinch-zoom на телефоне — «хорошо бы», не блокер | нет (приоритетно, параллельно P1/F0) | Базовый вид отдалён в 1.5–2 раза (при 0.6: ~12.5 тайла по ширине и ~5.05 тайла между полосами вместо ~7.5×3); колесо мыши плавно/шагами меняет зум от базового до `CAMERA_ZOOM_MAX = 2` и обратно, clamp работает; колесо не скроллит страницу и не меняет зум вне `explore`; `UIScene`/бой/документы/модалки не затронуты; герой не прячется под полосами на краях карты и при изменении зума; камера по-прежнему плавно следит за активной точкой и мгновенно встаёт на вход при смене комнаты; все тесты и `lint` зелёные; магических литералов нет; скриншот приложен |
| **P2** *(отложено; статус 27.12.2026)* | Отложено (решения 20.12.2026 и 26.12.2026; не блокирует старт и F-волны): анимация шага героя (#82); hover-состояние строк UI (#83); вопросы E6 (#84: QTE `blur`/`visibilitychange`, звуковые подписи QTE, строка автосохранения на `PrototypeEndScene`, визуальные пороги); чистка легаси `'atelier'` в `EndingSystem.testSaveSpawn` (#85). **Решение 26.12.2026:** QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2 и не вытаскиваются в F10 | нет | Каждый пункт — отдельная небольшая issue; вернуться не раньше F9/F10 или по запросу |

### Этап F — полная версия

| Волна | Содержание | Зависимости | Критерии приёмки |
|---|---|---|---|
| **F0. Канон-инвентаризация и ADR** | Извлечь из `doc3`, `doc1`, `doc2` и 01–03 исчерпывающий канон полной версии в `docs/FULL-DESIGN.md`: реестр 22 комнат (id, зоны, связи, события, предметы), 17 документов и 11 записей правды, кассеты, концовки `ending_0..5` и вариант `ending_3`, условия финала и порог `truth_count >= 5`, финальный выбор, перекраска (слои, Z6), ритм-загадка, проектор, `timers`, новые враги/боссы/QTE/предметы, требования F5 (обвалы Z8 и `coal_chute`, двери Z5/Z7 без отмычек). ADR фиксирует **принятые 20.12.2026** решения: `public/content/` = полная версия (надмножество, `mode: "full"`), снимок прототипа — `content-src/prototype/`, сохранения `schemaVersion: 3` с `MIGRATIONS[2→3]` (`ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2`), ленивая загрузка ассетов зон. | нет (параллельно P1/P1b) | `docs/FULL-DESIGN.md` содержит таблицы всех сущностей и ссылки на разделы источников; ADR зафиксирован в `PLAN.md`/`docs/ARCHITECTURE.md`; нет неразрешённых id-вопросов, блокирующих F1 |
| **F1. Контракты и схема** | `GameState` **v3**: `SCHEMA_VERSION = 3` (состояние/сейвы), `CONTENT_SCHEMA_VERSION = 2` (манифест, оба пака), `finalChoice: string \| null`, типизированные `repaint`/`timers`; расширение схем (§3.1): `NoteSchema` (кассеты), `EndingSchema.when`, `Condition`/`Action`, `MonsterDef` (паттерны/туман/призыв/уязвимость), `ItemDef.battleEffect` (`chancePercent`, `studioOnly`). `SaveSystem`: `MIGRATIONS[2→3]` в цепочке `migrate` (v0/v1 → v2 → v3), `GameFactory` пишет v3, ключи `game.save.v2.*` по умолчанию сохраняются; тест загрузки сохранения прототипа v2 → v3 (слот/авто/импорт). `ContentLoader`/`Manifest`: `public/content/` = полный пак и план 22 комнат; снимок прототипа в `content-src/prototype/` (`manifest.schemaVersion: 2`, `mode: "prototype"`) и CLI `--root`; `PrototypeSpec`/`PrototypeValidator` остаются для снимка без изменений. | F0 | `npm.cmd test` зелёный (новые тесты схем/миграции 2→3); `validate-content --mode prototype --root content-src/prototype` зелёный; `GameFactory` даёт `schemaVersion: 3`; типы/константы без магических литералов; ADR реализован |
| **F2. Системы полной версии (правила без Phaser)** | `EndingSystem` — матрица `ending_0..5` и вариант `ending_3`; `FinalChoiceSystem` — выбор и порог `truth_count >= 5`; `CassetteSystem` — кассеты, `cassette_<id>_heard`, `notesFound`, стационарный `dictaphone_spare` (+1 к молитве только в `z4_studio`); `RepaintSystem` — слои/состояния перекраски, детерминизм; `Conditions`/`EventRunner` — новые условия/действия из F1; механики ритм-загадки, проектора и `timers` — если подтверждены F0 (`*Config.ts` + системы + тесты). | F1 | Unit-тесты всех систем; `EndingSystem` покрывает все концовки и приоритет `ending_0`; детерминизм `RepaintSystem`/кассет; `npm.cmd test` зелёный |
| **F3. Боевые расширения** | `battle/types.ts`: `fog`, `phase`, `summon`, `vulnerableRule`; `monsterAi.ts`/`BattleEngine.ts`: паттерны `damp`, `keeper`, `seversky` (3 фазы, призыв `max(0, aliveCount−1)` теней), туман и снятие вспышкой/молитвой; `flash_camera_spare` (50%), `dictaphone_spare` (студия), `knight_mannequin` (броня/отмычки); `qte_glass` и `qte_beam` (данные `qteSpec`, `ru.json`, `FullSpec`); расширенная таблица порядка RNG + тесты детерминизма и симуляции баланса. | F1 (схемы), F2 (`CassetteSystem` для уязвимости) | `tests/battle/full/*` покрывают все паттерны/фазы/туман/призыв/уязвимость/шансы; побитовая воспроизводимость по seed; `npm.cmd test` зелёный |
| **F4. Контент Z4–Z5** | Комнаты Z4 и Z5 по реестру F0 (включая реальный `z4_corridor`, `z4_studio`): `content-src/maps/*.json` + `public/maps/*.tmj`, `rooms.json`, `events.json`, `encounters.json`, `notes.json`, `items.json` (`flash_camera_spare` после `hero_lera_dead`, `crowbar`, `dictaphone_spare`, `key_tower`), тексты `ru.json`; `ev_proto_end` в `z4_corridor` заменён продолжением; Z5: `qte_glass` + обязательный бой с `garden_scarecrow`, `boss_damp`, `key_tower`. | F1–F3, F0 | `build:maps` детерминирован; контент проходит `validateGeneric`; тесты событий/прохождения зон; i18n-ключи на месте |
| **F5. Контент Z6–Z7** — ✅ выполнено 26–27.12.2026 (PR #126, `4ef52d0`) | Z6 (башня): `qte_beam`, перекраска, ритм-загадка, код подвала (`lock_cellar`), `coal_chute` — по F0; Z7 (хранилище): `knight_mannequin`, `boss_keeper`, `key_hall_1`, потайная лестница в Z8; документы/кассеты Z6–Z7; тексты. **Реализовано целиком по прежнему плану; голоса ролей T1–T3 (#127–#129) и прочие обновления 26.12.2026 в объём не входили** | F4 | Аналогично F4; механики Z6 покрыты тестами систем/событий |
| **F6. Контент Z8 и финал** — **следующая волна** | Z8 (парадный зал): `fresco_07`, `cassette_01`, `lens_tower`/`key_hall_2` — по F0; `boss_seversky`; финальный выбор; `endings.json` `ending_0..ending_5` + вариант `ending_3`; `test-saves.json` на каждую концовку; `plan.json` 22 комнаты без тумана; все 17 документов и 11 truth. **Канон не расширять** (решение 26.12.2026); открытые вопросы F6 — §9.2 | F5, F2 | Все 22 комнаты и 17 документов в контенте; `truth_count` максимум 11; концовки и тест-сейвы на месте |
| **F7. Ассеты полной версии** — #108 разблокирована; #109 — после F6 | Живописные: тайлсеты/карты зон Z4–Z8 (ноль швов, margin/spacing 2), 3 врага 256×256, 3 босса 320×320, документы/кассеты (17 шт. + обложки), варианты перекраски Z6, эффекты тумана/призыва; звук `amb_z4..z8`, новые SFX; при необходимости — ленивая загрузка по зонам (F1-контракт). **#108 (Z4–Z5)** — можно вести параллельно F6; **#109 (Z6–Z8)** — после F6 | F0 (реестр), F4–F6 — по мере готовности зон | `paintedArt`-тесты размеров и WebP; `validateSpritesheets` зелёный; метрика старта < 5 с; визуальная проверка в браузере/на телефоне |
| **F8. Валидатор `full`** | `FullSpec.ts` и `FullValidator.ts`; `validateFull` в `ContentValidate.ts` (§3.3); CLI `--mode full` по умолчанию для полного контента; негативные тесты мутаций (убрать `flash_camera_spare`/`key_tower`, дверь Z5 с отмычками, уязвимость Северского одним путём, truth-документ без `truth`, неверные окна QTE, отсутствие концовки). | F3–F6 (контент/системы), F1 | `npm.cmd run validate-content:full` — `content ok: 22 rooms, …, 17 notes, …, (mode full)`; все 31 подмножество проходят; негативные мутации ловятся; время < ~3 с |
| **F9. UI полной версии** | `JournalScene` — вкладка «Кассеты» и плеер; `EndingScene` для `ending_0..5` и варианта `ending_3`; экран финального выбора; `BattleScene` — туман/фазы/призыв/«Слои не поддаются»/реплики; `ExploreScene` — перекраска, ритм-загадка/проектор; `MapScene` — 22 комнаты; `tutorial.ts`/`ru.json`/`settings.ts` — подсказки и доступность новых механик; раскладки ×4 и тесты layout. | F2, F3 (правила), контент F4–F6 — по мере готовности | Все новые экраны/состояния в 1920×1080 без обрезки; логика вынесена в чистые функции/контроллеры и покрыта тестами; сцены не меняют `GameState` в обход `Session`; `sceneReuse.test.ts` зелёный |
| **F10. Интеграция, тесты полной версии, документация, QA** | `tests/content/full/playthrough.test.ts` (критический путь 22 комнат, 11 truth, боссы, финал, все концовки); адаптивные ветки (гибель владельцев, замена `flash_camera_spare`, отсутствие отмычек в Z5/Z7, обвалы Z8/`coal_chute`); тест загрузки сохранения прототипа v2 → v3 в полной сборке; обновление `docs/ARCHITECTURE.md`, `docs/PROTOTYPE.md`, `README.md`, `DESIGN.md`, `docs/CHECKLIST.md`; ручной QA (браузер + телефон) и чек-лист полной версии. | F1–F9 | `build`, `lint`, `test`, `validate-content` (снимок) и `validate-content:full` зелёные; playthrough и адаптивные ветки зелёные; ручной чек-лист пройден; документация актуальна |

### Обязательное vs «хорошо бы» (актуализировано 27.12.2026)

- **Выполнено:** P1 (#78, `7ff6c0a`), P1b (#79, `b29b42d`), F0–F5 (`eafbcfe`, `99ca64d`, `1dc52dd`, `be4c7a5`, `7d3f78c`, `4ef52d0`).
- **Обязательно (осталось):** все волны F6–F10 в объёме, достаточном для прохождения полной версии с 22 комнатами, 11 записями правды, концовками `ending_0..5`, перекраской и финальным выбором, и зелёного `validate-content:full`; F6 (#107) — следующая; #108 (F7, Z4–Z5) разблокирована; #109 (F7, Z6–Z8) — после F6.
- **P0 (#64)** — обязательная, но ручная задача пользователя; старт P1/P1b/F0 не блокировала и остаётся открытой.
- **Отдельные тикеты обновлений T1–T7 (решение 26.12.2026)** — вне объёма #105–#121; ведутся своими тикетами (GitHub-issues #127–#133), не входят в F6–F10 как обязательные подзадачи и не расширяют канон: T1 (#127) голоса ролей Z6–Z7 (разблокирован после F5), T2 (#128) голоса ролей Z8 (после #107), T3 (#129) добор голосов Z1–Z5 (F9/F10), T4 (#130) эпилоги пятерых (F9/F10), T5 (#131) «карта врёт» (F9), T6 (#132) субтитры звука (F9/F10), T7 (#133) визуальная дорожка ритм-загадки Z5 (F9). Детали — §7.1.
- **После релиза (F11.1–F11.4)** — вне #105–#121: F11.1 «Люди и память» (эхо 2004-й, «один на один», recap «Ранее…», «ошибки учат»), F11.2 «Фрески оживают», F11.3 «Дом слышит», F11.4 «После финала».
- **Отложено / «хорошо бы» (не блокирует старт и F-волны):** P2 (#82–#85) — анимация шага, hover-состояние UI, вопросы E6 (звук/`blur` QTE, строка автосейва, визуальные пороги), чистка `'atelier'`; **решение 26.12.2026: QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2 и в F10 не вытаскиваются**; в полной версии — дополнительные полировочные ассеты, расширенная локализация.

---

## 7. Кандидаты в атомарные задачи (для `@planner`)

Формат: `Заголовок` — зависимости.

**Статус на 27.12.2026:** выполнены задачи **2** (P1 #78), **2а** (P1b #79) и **7–29** (F0–F5; PR #122–#126). **Следующая — 30 (F6 #107)**; 31 (#108) разблокирована, 32 (#109) — после 30. Задачи 1 (#64) и 3–6 (P2/P3) открыты/отложены. Отдельные обновления 26.12.2026 — **T1–T7** (#127–#133) в §7.1 (вне объёма #105–#121).

### Этап P
1. `qa: проверка на телефоне и финальный прогон по метрикам ×16 (#64)` — нет; **ручная задача пользователя**, старт P1/P1b/F0 не блокирует.
2. ✅ `feat(battle/ui): thermal_lamp.revealsWeakness — пассивная подсветка уязвимостей в боевом UI по 02 §1.3, без изменения урона; тест на поведение` — нет (P1 #78; влито `7ff6c0a`; решение 20.12.2026: реализовать, вариант «убрать поле» отклонён).
2а. ✅ `feat(camera): отдалить камеру ExploreScene и добавить зум колесом мыши — CAMERA_ZOOM_BASE = 0.6 (×1.67), CAMERA_ZOOM_MAX = 2, CAMERA_ZOOM_STEP = 0.1, CAMERA_ZOOM_LERP = 0.2 в core/constants.ts; чистые функции clampCameraZoom/nextCameraZoom/cameraVerticalOffset/cameraVisibleWorld в exploreLayout.ts; setZoom + wheel-событие только в режиме explore + followOffset + снап/границы при смене комнаты; проверка запасов 412/476/832, deadzone/lerp, читаемости имён/маркеров/иконок/декалей; preventDefault колеса; тесты clamp/шага/exploreCamera/constants; пометки в план-х16.md, ARCHITECTURE.md, DESIGN.md, README.md (управление); скриншот` — нет (P1b #79; влито `b29b42d`; требование и уточнение пользователя 20.12.2026).
3. `polish: анимация шага героя при крупном спрайте` — нет (P2 #82; отложено, не блокирует старт).
4. `polish: hover-состояние строк UI` — нет (P2; отложено, не блокирует старт).
5. `polish: E6 — обработка blur/visibilitychange в QTE, звуковые подписи QTE, строка автосохранения на конце прототипа, визуальные пороги` — нет (P2; отложено, не блокирует старт).
6. `chore: убрать легаси-комнату 'atelier' из EndingSystem.testSaveSpawn` — нет (P3; отложено).

### Этап F
7. `docs: канон полной версии — реестр 22 комнат, 17 документов (11 truth), кассеты, концовки, перекраска, ритм-загадка, проектор, timers (docs/FULL-DESIGN.md)` — нет (F0; стартует параллельно P1/P1b).
8. `docs: ADR режима full — public/content = полная версия (надмножество), снимок прототипа content-src/prototype/, сохранения schemaVersion 3 + MIGRATIONS[2→3] (CONTENT_SCHEMA_VERSION = 2), ленивая загрузка зон` — нет (F0; параллельно P1/P1b).
9. `feat(schema): GameState v3 (SCHEMA_VERSION = 3 для состояния/сейвов, CONTENT_SCHEMA_VERSION = 2 для ManifestSchema); типизированные finalChoice/repaint/timers; расширить NoteSchema (cassette), EndingSchema.when, Condition/Action` — 7, 8 (F1).
10. `feat(schema): расширить MonsterDef (damp/keeper/seversky, fog, summon, vulnerableAfter) и ItemDef.battleEffect (chancePercent, studioOnly)` — 7, 8 (F1).
11. `feat(save): MIGRATIONS[2→3] в SaveSystem (цепочка v0/v1→2→3, ключи game.save.v2.* сохраняются), GameFactory пишет v3; тест загрузки сохранения прототипа v2 → v3 (слот/авто/экспорт-импорт)` — 9 (F1).
12. `feat(content): снимок прототипа в content-src/prototype/ (manifest schemaVersion 2, mode prototype) и CLI validate-content --root; validate-content --mode prototype --root content-src/prototype зелёный; PrototypeSpec/PrototypeValidator без изменений` — 8, 9 (F1).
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
28. ✅ `content(z6): комнаты Z6 (башня), qte_beam, перекраска, ритм-загадка, код подвала/coal_chute, документы Z6` — 16, 17, 19, 24, 27 (F5; #105, выполнено в `4ef52d0`).
29. ✅ `content(z7): комнаты Z7 (хранилище), boss_keeper, knight_mannequin, key_hall_1, документы/кассеты Z7` — 21, 28 (F5; #106, выполнено в `4ef52d0`).
30. `content(z8): парадный зал Z8, fresco_07, cassette_01, lens_tower/key_hall_2, boss_seversky, финальный выбор, ending_0..5 + тест-сейвы, plan 22 комнаты` — 13, 14, 22, 29 (F6 #107; **следующая волна**; канон не расширять).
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
42. `test(save): совместимость сохранения прототипа v2 → v3 в полной сборке (слот/авто/импорт, экспорт v3)` — 11, 30 (F10).
43. `docs: обновить ARCHITECTURE, PROTOTYPE, README, DESIGN, CHECKLIST под полную версию` — 41 (F10).
44. `qa: ручной прогон полной версии в браузере и на телефоне, чек-лист` — 31, 32, 41, 43 (F10).

### 7.1. Отдельные тикеты обновлений 26.12.2026 (вне объёма #105–#121; GitHub-issues #127–#133)

Формат: `Заголовок` — зависимости. **Канон в F5–F10 не расширяется**: это самостоятельные обновления поверх готового контента; в F6–F10 не входят как обязательные подзадачи. Рабочие ID T1–T7 — для планирования; GitHub-issues: #127–#133.

- **T1 (#127).** `voices(z6–z7): голоса ролей Z6–Z7` — после F5 (разблокирован: F5 #105/#106 выполнена без голосов; не входит в #105/#106). Голоса ролей — отдельный проход озвучки/реплик по персонажам Z6–Z7.
- **T2 (#128).** `voices(z8): голоса ролей Z8` — после #107 (F6; не входит в #107).
- **T3 (#129).** `voices(z1–z5): голоса ролей, добор Z1–Z5` — после F4/F5, к F9/F10.
- **T4 (#130).** `endings: эпилоги пятерых` — после F6 (концовки) и к F9/F10; не входит в #114 (`EndingScene`).
- **T5 (#131).** `ui(map): «карта врёт»` — F9; не входит в #116 (`MapScene`, 22 комнаты).
- **T6 (#132).** `ui/a11y: субтитры звука` — F9/F10; не входит в #117 (подсказки/доступность).
- **T7 (#133).** `ui(rhythm): визуальная дорожка ритм-загадки Z5` — F9; не входит в #116 (`ExploreScene`, перекраска/ритм/проектор); правила ритм-загадки уже в F2/F5.

### 7.2. После релиза (F11; вне #105–#121)

- **F11.1 «Люди и память»** — эхо 2004-й, «один на один», recap «Ранее…», «ошибки учат» (решение 26.12.2026: после релиза).
- **F11.2 «Фрески оживают»**, **F11.3 «Дом слышит»**, **F11.4 «После финала»** — после релиза, отдельными задачами.

---

## 8. Риски и меры

| Риск | Влияние | Мера |
|---|---|---|
| Канон извлечён в F0 (`docs/FULL-DESIGN.md`), но §9.3–9.4 ещё содержат открытые вопросы F6 (комната `note_08`, вход в Z8, `save_z7`, второй триггер `qte_beam` в Z8) | F6 может разойтись с каноном или заблокироваться | Перед #107 закрыть открытые вопросы F6 в `docs/FULL-DESIGN.md`/issue #107; канон в F5–F10 не расширять (решение 26.12.2026); id и тексты не выдумывать |
| Объём полной версии: 22 комнаты (×2,4 к прототипу) + 13 карт + новые боссы/ассеты | Сроки и стоимость; арт — самый дорогой блок | Волны по зонам Z4→Z5→Z6→Z7→Z8; код F1–F3 параллельно; арт F7 инкрементально по зонам; приоритет обязательного минимума (все 22 комнаты, 11 truth, концовки, перекраска, финал) |
| Миграция сохранений v2 → v3 (`schemaVersion: 3`) | Потеря прогресса прототипа; поломка strict-схем; v3-сейв не читается старым билдом | Явная `MIGRATIONS[2→3]` в цикле `migrate` (`SaveSystem`), цепочка v0/v1→v2→v3, дефолты для `finalChoice`/`repaint`/`timers` без потери данных; `GameFactory` пишет v3; тест-фикстура сейва прототипа v2 → загрузка в полной сборке (слот/авто/экспорт-импорт); ключи `game.save.v2.*` по умолчанию не переименовываются; `ManifestSchema.schemaVersion` = `CONTENT_SCHEMA_VERSION = 2` не даёт бампу состояния сломать контент; даунгрейд v3→v2 не поддерживается и отклоняется существующим `SaveError` |
| Снимок прототипа расходится с активным контентом или ломается от v3 | Регрессии прототипа незаметны; `validate-content --mode prototype` падает | Снимок в `content-src/prototype/` с `manifest.schemaVersion: 2`, `mode: "prototype"`; контентные Zod-схемы расширяются только необязательными полями; в снимке нет `GameState`-сейвов; `validate-content --mode prototype --root content-src/prototype` + `PrototypeSpec`/`PrototypeValidator` в прогонах; снимок не редактируется под полную версию |
| Камера: базовый зум 0.6 и колесо до ×2 (`P1b`) | На базовом зуме мельчают имена/маркеры/иконки; при приближении герой (768 px при zoom 2) не помещается в просвет 776 px, голова уходит под верхнюю полосу/за экран; колесо может скроллить страницу или менять зум в модалках; `exploreCamera.test.ts` предполагает zoom = 1 | Именованные `CAMERA_ZOOM_BASE/MAX/STEP/LERP`; чистые функции `clampCameraZoom`/`nextCameraZoom`/`cameraVerticalOffset`/`cameraVisibleWorld` в `exploreLayout.ts` с тестами; вертикальное смещение фокуса удерживает героя в просвете 120..896 px на всём `[0.6, 2]`; зум и `wheel` только в режиме `explore` (модалки/`UIScene` не подписаны); `preventDefault` колеса на canvas; проверка читаемости имён (при необходимости поднять `HERO_NAME_FONT_SIZE`), маркеров/иконок/декалей по скриншотам; тесты `exploreCamera`/`constants` обновляются под видимую область и clamp; pinch-zoom отложен |
| Производительность и «чёрные поля» при отдалении | Больше тайлов в кадре (~88 вместо ~32), видимые края карты у стен | Тайловый рендер с кулингом камеры (тайлмап 30×14 = 420 тайлов) остаётся дешёвым; чёрные поля у стен уменьшаются при отдалении (~26% против ~43% при zoom 1) и проверяются на краевых рядах тестами и скриншотом |
| `validate-content:full` и BFS 31 подмножества × 22 комнаты | Долгий прогон, ложные тупики из-за новых условий | Фикспойнт с лимитом итераций; обе ветки уязвимости Северского и двери Z5/Z7 без отмычек — явные правила `FullValidator`; негативные тесты; бюджет < ~3 с |
| `BattleEngine`: фазы, призыв, туман, условная уязвимость | Сложнейшее изменение; риск сломать детерминизм и существующие бои | Новые поля `BattleState` без изменения старых паттернов; расширенная таблица RNG 02 §5.10 + тесты воспроизводимости; симуляции баланса как для `boss_butler` |
| Рост видеопамяти и времени старта (WebP ×2+ ассетов) | Метрика старта < 5 с и мобильная память | Ленивая загрузка по зонам (F1/F7), прогресс-бар `BootScene`, замеры на #64 и в F10 |
| Стиль и рейтинг 18+ новых ассетов/текстов | Расхождение с арт-библией; правовые риски | Живописный стиль и палитра 16 + 3 цвета крови; `validateGeneric` (запрещённые слова, i18n); ручная визуальная проверка |
| Магические литералы в новых сценах/системах | Нарушение `PLAN.md` §1.1 п. 8 | Все новые значения — в `*Config.ts`/`*Layout.ts`/`constants.ts`/JSON с комментарием о происхождении; ревью каждой задачи |
| Отложенные E6, P2 и «дешёвые идеи» 26.12.2026 | Неопределённость контрактов; расползание объёма F-волн | **QTE `blur`/`visibilitychange` и suspend-автосейв остаются в P2** (#84), в F10 не вытаскиваются; анимация шага (#82), hover (#83), чистка `'atelier'` (#85) — P2; обновления T1–T7 (#127–#133) — отдельными тикетами вне #105–#121; F11.1–F11.4 — после релиза |
| Голоса ролей, субтитры звука и доступность (T1–T3, T6; #127–#129, #132) | Звук/текст могут разойтись с новыми зонами; доступность не покрыта | Отдельные тикеты T1–T7 (#127–#133) с зависимостями (§7.1): T1 после F5, T2 после F6, T3 к F9/F10, T6 к F9/F10; в F5–F10 не входят как обязательные подзадачи; канон не расширяют |
| Расширение канона в F6–F10 (чтение вслух, реставрация слоями, «Цвет 13», второй триггер `qte_beam` в Z8) | Расползание объёма и сроков | Решение 26.12.2026: канон в F6–F10 не расширять; спорные пункты — только через отдельные открытые вопросы/тикеты после релиза (F11) или по явному решению пользователя |

---

## 9. Решения по открытым вопросам (20.12.2026 и 26.12.2026) и отложенные вопросы

### 9.1. Принятые решения 20.12.2026 (зафиксированы в плане; выполнены в P1/P1b/F0–F2)

1. **Старт.** **P1 (`revealsWeakness`) и F0 (канон из `.docx`) запускаются параллельно.** К ним же приоритетно добавляется **P1b (камера)** — быстрая правка восприятия. **#64 (QA на телефоне)** остаётся ручной задачей пользователя и старт не блокирует.
2. **`thermal_lamp.revealsWeakness`.** **Реализуем** (вариант «убрать поле» отклонён): пассивная подсветка уязвимостей в боевом UI по 02 §1.3 — без изменения урона и формул; правило выносится в чистую функцию, отображение — в `BattleScene`; тест на поведение. Документация (`docs/ARCHITECTURE.md` §Бой, `README.md`) обновляется в той же задаче.
3. **Контент-пак полной версии.** Принято: **`public/content/` = полная версия** (надмножество прототипа, `manifest.mode = "full"`, `manifest.schemaVersion = 2`), **снимок прототипа Z1–Z3 — `content-src/prototype/`** (`content/*.json`, `maps/*.tmj`, `i18n/ru.json`; `manifest.schemaVersion = 2`, `mode = "prototype"`), регрессия — `validate-content --mode prototype --root content-src/prototype` + `PrototypeSpec`/`PrototypeValidator` без изменений. Детали совместимости снимка с v3 — §2.2.
4. **Сохранения.** Принято: **`schemaVersion: 3`** с явной миграцией **`MIGRATIONS[2→3]`** в `SaveSystem` (цепочка v0/v1 → v2 → v3), а не обратимо совместимое расширение v2. `SCHEMA_VERSION = 3` — версия `GameState`/сейвов; `ManifestSchema.schemaVersion` отвязан (`CONTENT_SCHEMA_VERSION = 2`), поэтому снимок прототипа и его валидация не ломаются. Сохранение прототипа v2 (слот/авто/экспорт) мигрирует 2→3 и загружается в полной сборке (тесты F1 и F10); ключи `game.save.v2.*` по умолчанию не переименовываются (версия — в `state.schemaVersion`; опция F1 — переход на `game.save.v3.*` с одноразовым чтением v2-ключей).
5. **Камера `ExploreScene`.** Принято (требование и уточнение пользователя 20.12.2026): базовый отдалённый зум **`CAMERA_ZOOM_BASE = 0.6`** (×1.67 от текущего `zoom = 1`, в диапазоне 0.5–0.67) и **зум колесом мыши** в диапазоне **`[CAMERA_ZOOM_BASE, CAMERA_ZOOM_MAX = 2]`** (максимум — ×2 относительно текущего масштаба), шаг `CAMERA_ZOOM_STEP = 0.1`, сглаживание `CAMERA_ZOOM_LERP = 0.2`, clamp; только режим `explore`; колесо не скроллит страницу; вертикальное смещение фокуса при приближении; контракт — §3.5, задача 2а в §7.

### 9.2. Отложено и открытые вопросы F6 (статус 27.12.2026)

1. **Анимация шага героя (P2, #82).** Отдельные кадры шага (5 героев × 4 направления × 2–4 кадра, живописный арт) или один кадр на направление — решить позже; не блокер.
2. **Арт полной версии (F7, #108–#109).** Кто/как производит живописные ассеты новых зон (ручная живопись, генерация с ретушью, апскейл-пайплайн) — уточнить до старта F7; #108 (Z4–Z5) уже разблокирована, на контент F6 не влияет.
3. **E6 и браузерный UX (P2, #84).** Звуковые подписи QTE, поведение при `blur`/`visibilitychange` в QTE, строка автосохранения на `PrototypeEndScene`, визуальные пороги, suspend-автосейв при закрытии вкладки — отложены; решение 26.12.2026: **остаются в P2**, в F10 не вытаскиваются.
4. **Pinch-zoom на тач-устройствах и кнопки зума в тач-панели** — «хорошо бы», не блокер (P1b выполнена).
5. **Открытые вопросы F6 (#107), требуют решения до/в ходе волны:** комната документа `note_08` (`z8_gallery` или `z8_hall`); точка входа в Z8; комната `save_z7` (`z7_vault` уже есть — подтвердить); нужен ли второй триггер `qte_beam` в Z8 (сейчас `ev_qte_beam` в `z6_top`). Канон в F5–F10 не расширять (решение 26.12.2026).
6. **Расширение канона после F5** (чтение вслух, реставрация слоями, «Цвет 13», доп. эпилоги/сцены сверх T1–T7 (#127–#133)) — не входит в F6–F10; только отдельные тикеты/после релиза (F11) по явному решению пользователя.

### 9.3. Принятые решения 26.12.2026 («дешёвые идеи» → отдельные тикеты, после релиза, P2)

| # | Идея | Решение 26.12.2026 | Куда внесено |
|---|---|---|---|
| 1 | Голоса ролей Z6–Z7 | Отдельные тикеты **T1** (#127; после F5 — разблокирован; вне #105/#106) | §6, §7.1 |
| 2 | Голоса ролей Z8 | **T2** (#128; после #107; вне #107) | §6, §7.1 |
| 3 | Голоса ролей Z1–Z5 (добор) | **T3** (#129; F9/F10) | §6, §7.1 |
| 4 | Эпилоги пятерых | **T4** (#130; F9/F10; вне #114) | §6, §7.1 |
| 5 | «Карта врёт» | **T5** (#131; F9; вне #116) | §6, §7.1 |
| 6 | Субтитры звука | **T6** (#132; F9/F10; вне #117) | §6, §7.1 |
| 7 | Визуальная дорожка ритм-загадки Z5 | **T7** (#133; F9; вне #116; правила ритм-загадки уже в F2/F5) | §6, §7.1 |
| 8 | Recap «Ранее…», «ошибки учат», «один на один», эхо 2004-й | После релиза — **F11.1 «Люди и память»** | §6, §7.2 |
| 9 | QTE `blur`/`visibilitychange`, suspend-автосейв | Остаются в **P2** (#84), в F10 не вытаскиваются | §1.2, §6, §8 |
| 10 | F5 (#105, #106) | Выполнена целиком по старому плану (PR #126, `4ef52d0`), без обновлений 26.12.2026; канон в F5–F10 не расширять | §1, §6, §10 |

Итог: **T1–T7 (#127–#133) — отдельные тикеты вне объёма #105–#121** (рабочие ID); **F11.1–F11.4 — после релиза**; F5 закрыта, следующая волна — **F6 (#107)**, #108 разблокирована. Решения 20.12.2026 (§9.1) и принятые ранее договорённости (`public/content/` = full, снимок в `content-src/prototype/`, `GameState` v3, `ManifestSchema.schemaVersion = 2`, проектор в `z8_gallery`, «три доски» и ритм-загадка уже в F5) в силе.

---

## 10. Критерии готовности (Definition of Done)

**Прототип (этап P):**

- **P1 (✅ #78, `7ff6c0a`):** `thermal_lamp.revealsWeakness` реализовано — пассивная подсветка уязвимостей в боевом UI по 02 §1.3 без изменения урона; тест на поведение зелёный; `docs/ARCHITECTURE.md` §Бой и `README.md` обновлены.
- **P1b (✅ #79, `b29b42d`):** базовый вид `ExploreScene` отдалён в 1.5–2 раза (`CAMERA_ZOOM_BASE = 0.6`, видно ~12.5 × 5.05 тайла между полосами); колесо мыши плавно/шагами меняет зум от базового до `CAMERA_ZOOM_MAX = 2` и обратно с clamp, только в режиме `explore`; колесо не скроллит страницу; `UIScene`/бой/документы/модалки не масштабируются; герой не прячется под полосами на краях карты и на всём диапазоне зума (вертикальное смещение фокуса); тесты `exploreCamera`/`constants`/чистых функций зелёные; магических литералов нет; пометки в `план-х16.md`/`docs/ARCHITECTURE.md`/`DESIGN.md`/`README.md`; скриншот приложен. Pinch-zoom — отложен.
- **P0 (#64, открыта):** ручная задача пользователя — чек-лист `docs/CHECKLIST.md` §4 пройден, метрики ×16 зафиксированы, #64 закрыт (старт P1/P1b/F0 не блокирует).
- **P2 (#82–#85, отложено):** анимация шага, hover UI, E6 (включая QTE `blur`/`visibilitychange` и suspend-автосейв), чистка `'atelier'` — остаются в P2, не входят в F10.

**Полная версия (этап F):**

- **F0–F5 (✅ выполнены: `eafbcfe`, `99ca64d`, `1dc52dd`, `be4c7a5`, `7d3f78c`, `4ef52d0`):** канон `docs/FULL-DESIGN.md` и ADR; `GameState` v3 и схемы; системы правил без Phaser; боевые паттерны, запасные предметы и QTE; контент Z4–Z7 (20 комнат, 94 события, 20 предметов, 9 монстров/3 босса, 17 таблиц встреч, 15 документов/9 truth, перекраска, ритм-загадка, `lock_cellar`/`coal_chute`). На 27.12.2026: 101 файл / 690 тестов, `lint`/`build`/`validate-content`/`validate-content:full` зелёные (`validate-content:full` пока без проверок F8).
- **F6 (#107, следующая):** Z8 (2 комнаты), `fresco_07`, `note_08`, `cassette_01`, `lens_tower`/`key_hall_2`, `boss_seversky` (3 фазы, обе ветки уязвимости), финальный выбор, `ending_1..ending_5` + вариант `ending_3`, тест-сейвы на каждую концовку, `plan.json` на 22 комнаты без тумана; все 17 документов и 11 truth.
- **F7–F10:** живописные ассеты и звук Z4–Z8 (#108–#109); `FullSpec`/`FullValidator`/`validateFull` и BFS 31 подмножества (#110–#112); UI полной версии (#113–#117); playthrough, миграция сейвов v2→v3, документация, ручной QA (#118–#121).
- Контент-пак: `public/content/` — полная версия (`manifest.mode = "full"`, `manifest.schemaVersion = 2`); снимок прототипа — `content-src/prototype/` (`manifest.schemaVersion = 2`, `mode = "prototype"`).
- 22 комнаты (9 Z1–Z3 без изменений поведения + 13 Z4–Z8), 10 существующих карт и 13 новых 30×14, `plan.json` на 22 комнаты без тумана.
- 17 документов, из них 11 записей правды; `truth_count` 0..11, порог ≥ 5 достижим; кассеты и `cassette_01_heard`; `notesFound` включает все типы.
- Концовки `ending_0..ending_5` + вариант `ending_3`, финальный выбор, тест-сейвы на каждую концовку; `ending_0` по-прежнему при `alive = 0` до матрицы.
- `boss_butler`, `boss_damp`, `boss_keeper`, `boss_seversky` (3 фазы, обе ветки уязвимости), враги `wall_crawler`, `garden_scarecrow`, `knight_mannequin`; QTE `qte_glass`/`qte_beam`; предметы полной версии (`flash_camera_spare`, `crowbar`, `dictaphone_spare`, сюжетные ключи/кассеты/линза).
- Перекраска (Z6), ритм-загадка, проектор, `timers` — в объёме, подтверждённом F0.
- `validate-content --mode prototype --root content-src/prototype` и `validate-content:full` зелёные; BFS 31 подмножества на 22 комнатах проходит; негативные мутации ловятся.
- Сохранения: `GameState.schemaVersion = 3` (`SCHEMA_VERSION = 3`), `MIGRATIONS[2→3]` в `SaveSystem`; сохранение прототипа v2 (слот/авто/экспорт) загружается в полной версии через миграцию 2→3; новые сейвы пишутся как v3 и проходят нормализацию; снимок прототипа валиден (`CONTENT_SCHEMA_VERSION = 2`).
- Живописный арт всех зон и звук; метрика старта < 5 с; ручной QA (браузер + телефон) пройден.
- `npm.cmd run build`, `lint`, `test` зелёные; `docs/ARCHITECTURE.md`, `docs/PROTOTYPE.md`, `README.md`, `DESIGN.md`, `docs/CHECKLIST.md`, `PLAN.md`/`docs/PLAN-NEXT.md` актуальны.

**Отдельно (вне DoD #105–#121):**

- **T1–T7** (#127–#133) (§7.1): учитываются отдельными тикетами, не входят в критерии готовности F6–F10 и не расширяют канон; T1 разблокирован после F5, T2 — после F6; GitHub-issues #127–#133.
- **F11.1–F11.4** (§7.2): после релиза; recap «Ранее…», «ошибки учат», «один на один», эхо 2004-й — в F11.1.
- **P2 (#82–#85):** отложенные пункты, включая QTE `blur`/`visibilitychange` и suspend-автосейв, не входят в релизный DoD полной версии, если отдельно не решено иначе.
