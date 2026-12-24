# ADR: режим `full` — контент-пак, снимок прототипа, сохранения v3 и ленивая загрузка зон

**Статус:** принято (решения пользователя 20.12.2026); документ фиксирует ADR без изменения кода/контента — задача #81 (F0).
**База:** `main` @ `3a069aa` (24.12.2026).
**Источники решения:** [`PLAN-NEXT.md`](PLAN-NEXT.md) §2.2, §2.3, §3.1, §3.3, §6 (F0/F1/F7), §7 п. 8–12, §8 (риски), §9.1 п. 3–4, §10 (DoD); `PLAN.md` §10.
**Связанные документы:** [`ARCHITECTURE.md`](ARCHITECTURE.md) (§Состояние, §SaveSystem, §Контент и карты, §Валидатор), `docs/FULL-DESIGN.md` (канон полной версии, волна F0 — после его создания; id и тексты берутся оттуда, в этом ADR не выдумываются), [`PROTOTYPE.md`](PROTOTYPE.md).

---

## 1. Контекст и проблема

Полная версия «Последней фрески» — **надмножество прототипа**: 22 комнаты (9 прототипа Z1–Z3 + 13 новых Z4–Z8), 17 документов (11 записей правды, порог `truth_count >= 5`), концовки `ending_0..ending_5` + вариант `ending_3`, финальный выбор, перекраска, кассеты, новые враги/боссы/QTE/предметы (`PLAN-NEXT.md` §1.3, §4; `01` §0). Всё живёт в одном репозитории с одной кодовой базой и одним прототипом Z1–Z3, который уже закрыт и проверен (81 файл / 575 тестов, `validate-content --mode prototype` зелёный).

Нужно одновременно обеспечить:

1. **Один активный контент-пак** без дублирования логики ветвления по режиму в правилах (`EventRunner`, `Session`).
2. **Регрессию прототипа Z1–Z3** (валидатор `prototype`, BFS 31 подмножества, `PrototypeSpec`/`PrototypeValidator`) — прототипный набор должен остаться проверяемым, даже когда `public/content/` станет полной версией.
3. **Совместимость сохранений прототипа**: `GameState` растёт (типизированные `finalChoice`/`repaint`/`timers`, новые поля), существующие сейвы v2 в слотах/авто/экспорте не должны потеряться.
4. **Независимость версии состояния от версии контент-пака**, чтобы бамп состояния не ломал снимок прототипа и его валидацию.
5. **Рост ассетов и времени старта** при переходе с 10 на 22 карты и росте арта: метрика старта < 5 с и мобильная память должны сохраниться.

Решения по всем четырём пунктам **приняты пользователем 20.12.2026** (`PLAN-NEXT.md` §9.1 п. 3–4) и здесь только фиксируются, чтобы F1 (схемы/сейвы/снимок контента) и F7 (ленивая загрузка) реализовывались без повторного обсуждения.

---

## 2. Решение 1 — один активный контент-пак: `public/content/` = полная версия

**Принято:** `public/content/` — набор **полной версии** (надмножество прототипа); прототипного контента в `public/` не остаётся.

- `public/content/manifest.json`: `mode: "full"`, `schemaVersion: 2` (см. решение 3 — `CONTENT_SCHEMA_VERSION = 2`), `titleKey`, `startRoom: "z1_porch"`, `groups` (`group_a`/`group_b`), `plan: "content/plan.json"`, `files`.
- Схема уже допускает режим `full`: `ManifestModeSchema = z.enum(['prototype', 'full'])` (`src/core/schemas.ts:547`), поле `mode` в `ManifestSchema` (`src/core/schemas.ts:553`).
- **id Z1–Z3 сохраняются** (комнаты, события, флаги, предметы, герои; `01` §0): полная версия — строгое надмножество, поведение прототипа Z1–Z3 не меняется сменой пака.
- **Конец прототипа решает контент, а не код.** В снимке прототипа (решение 2) `z4_corridor` остаётся stub-комнатой с событием `ev_proto_end` и действием `prototypeEnd`; в полном контенте `z4_corridor` — реальная комната Z4 (реестр `docs/FULL-DESIGN.md`, F0), а `ev_proto_end` заменяется первым событием Z4 (F4). **Никаких проверок `manifest.mode` в `EventRunner`/`Session` для ветвления контента нет.**
- Следствие для `ContentValidate` в браузере: `BootScene` уже передаёт `mode: content.manifest.mode` (`docs/ARCHITECTURE.md` §Валидатор), поэтому в полной сборке `validateContent` идёт в режиме `full` (до F8 режим `full` выполняет только `validateGeneric` — `src/systems/ContentValidate.ts:1137-1144`), а снимок прототипа проверяется CLI с `--root` (решение 2).

---

## 3. Решение 2 — снимок прототипа Z1–Z3 в `content-src/prototype/`

**Принято:** текущий набор прототипа переносится без изменений в `content-src/prototype/`:

```
content-src/
  prototype/
    content/*.json     # копия content/*.json (heroes, items, rooms, events, monsters, encounters, notes, endings, test-saves, plan)
    maps/*.tmj         # копия public/maps/*.tmj (10 карт 30×14)
    i18n/ru.json       # копия public/i18n/ru.json
    manifest.json      # schemaVersion: 2, mode: "prototype"
```

- Снимок **не редактируется под полную версию**; новый контент Z4–Z8 пишется только в `public/content/` (активный пак) и `content-src/maps/*.json` → `public/maps/*.tmj`.
- **Регрессия прототипа**:
  - `validate-content --mode prototype --root content-src/prototype` — CLI уже читает каталог целиком через `--root` (`tools/validate-content.ts`, `DEFAULT_CONTENT_ROOT = 'public'`, `CliOptions.root/mode`), т. е. `npm.cmd exec -- tsx tools/validate-content.ts --mode prototype --root content-src/prototype` (`PLAN-NEXT.md` §5);
  - `PrototypeSpec`/`PrototypeValidator` и режим `prototype` в `ContentValidate` остаются **без изменений** и проверяют канонический набор Z1–Z3 (9 комнат + stub `z4_corridor`, 5 героев, 12 предметов, 4 монстра, 7 таблиц встреч, 5 документов, `ending_0`, план с туманом `east_wing`, BFS 31 подмножества).
- **Снимок не ломается бампом состояния до v3** (`PLAN-NEXT.md` §2.2):
  - (а) версия состояния `GameState`/сейвов отвязана от версии манифеста: `SCHEMA_VERSION = 3` — для `GameStateSchema`/сейвов, `ManifestSchema.schemaVersion` использует `CONTENT_SCHEMA_VERSION = 2`; формат контент-пака не меняется — оба манифеста (полный и снимок) остаются `schemaVersion: 2`, различие только в `mode`;
  - (б) в снимке нет сохранений `GameState`: `test-saves.json` содержит только `id/endingId/alive/flags` (без `schemaVersion`), а `EndingSystem.materializeTestSave` собирает состояние в рантайме;
  - (в) расширение контентных Zod-схем (`NoteSchema.kind: 'cassette'`, поля `EndingSchema.when`, `Condition`/`Action`, `MonsterDef`, `ItemDef.battleEffect`) — только новые **необязательные** поля, поэтому JSON снимка валиден и на v3-кодовой базе;
  - (г) `PrototypeSpec`/`PrototypeValidator` не читают `SCHEMA_VERSION` и проверяют набор прототипа как раньше.

---

## 4. Решение 3 — сохранения `schemaVersion: 3` и `MIGRATIONS[2→3]`, манифест остаётся `CONTENT_SCHEMA_VERSION = 2`

**Принято:** `GameState` и сейвы переходят на `schemaVersion: 3` с явной миграцией (а не обратимо совместимым расширением v2).

### 4.1. Константы и схема

| Что | Было (`main` @ `3a069aa`) | Станет (F1) |
|---|---|---|
| Версия состояния/сейвов | `SCHEMA_VERSION = 2` (`src/core/constants.ts:3`); `GameStateSchema.schemaVersion: z.literal(SCHEMA_VERSION)` (`src/core/schemas.ts:80`) | `SCHEMA_VERSION = 3` (`src/core/constants.ts`); `GameState` v3, `GameFactory` пишет 3 |
| Версия контент-пака | `ManifestSchema.schemaVersion: z.literal(SCHEMA_VERSION)` (`src/core/schemas.ts:552`) | `CONTENT_SCHEMA_VERSION = 2` (`src/core/constants.ts`), `ManifestSchema.schemaVersion: z.literal(CONTENT_SCHEMA_VERSION)`; **не бампается** |
| `finalChoice` | `z.null()` (`src/core/schemas.ts:97`) | `z.union([z.string().min(1), z.null()])`, default `null`; допустимые значения — `FinalConfig`/`FullSpec` (F0/F2) |
| `repaint` | `z.record(z.string(), z.unknown())` (`src/core/schemas.ts:96`) | `z.record(z.string(), RepaintStateSchema)` по `repaintConfig.ts` (арт-библия §3), default `{}` |
| `timers` | `z.array(z.unknown())` (`src/core/schemas.ts:95`) | `z.array(TimerStateSchema)` — только если `doc3` требует таймеров (F0); иначе оставить `unknown[]` и не расширять |

Имена полей/формат `RepaintStateSchema`/`TimerStateSchema` — проект, финализируется в F0/F1 (`PLAN-NEXT.md` §3.1). Точный состав — в `docs/FULL-DESIGN.md` и задаче #86.

### 4.2. Миграция в `SaveSystem`

- Сейчас: `MIGRATIONS = { 0: migrateToV2, 1: migrateToV2 }` (`src/systems/SaveSystem.ts:217-219`), цикл `migrate` — `while ((raw.schemaVersion ?? 0) !== SCHEMA_VERSION)` с `MIGRATIONS[version]` и защитой от зацикливания (`SaveSystem.ts:346-362`).
- Станет: добавляется `MIGRATIONS[2] = migrateToV3` (переход **2 → 3**) в тот же цикл; цепочка **v0/v1 → v2 → v3** работает без изменения алгоритма цикла. `migrateToV2` продолжает писать `out.schemaVersion = SCHEMA_VERSION` (`SaveSystem.ts:211`) — после бампа это 3, поэтому в F1 `migrateToV2` завершает шаг значением `2` (или цепочка строится явно: `0/1 → 2`, `2 → 3`), а `migrateToV3` переводит `schemaVersion` в `3` и заполняет новые/типизированные поля дефолтами **без потери данных**: `finalChoice: null`, `repaint: {}`, `timers: []`, типизация `repaint`/`timers` по §3.1, сохранение всех существующих полей v2 (`floorItems`, `deaths`, `counters`, `storyBag`, `notesFound`, `roomsVisited`, `flags`, группы).
- `GameFactory` (`createNewGame`) пишет `schemaVersion: 3`; `normalizeState`/`parseState` валидируют v3-схему.
- **Ключи хранения по умолчанию не переименовываются:** `SAVE_SLOT_KEYS = ['game.save.v2.slot1', 'game.save.v2.slot2', 'game.save.v2.slot3']`, `SAVE_AUTO_KEY = 'game.save.v2.auto'` (`src/systems/SaveSystem.ts:10-11`) остаются именами ключей, а не версией схемы — версия живёт в `state.schemaVersion` blob. Опция F1 (по решению, не по умолчанию): перейти на `game.save.v3.*` с одноразовым чтением v2-ключей по образцу legacy-переноса `poslednyaya-freska:v1` (`SAVE_KEY`/`LEGACY_SAVE_KEY`, `migrateLegacyIfNeeded`).
- **Совместимость сохранения прототипа:** сейв v2 прототипа (ручной слот, автосейв, экспортный JSON) читается сборкой полной версии, мигрирует 2→3 и загружается. В F1 — тест-фикстура сейва прототипа v2 → v3 (слот/авто/экспорт-импорт, задача #88); в F10 — тест загрузки в полной сборке (`PLAN-NEXT.md` §6 F10, задача 42 §7).
- **Даунгрейд v3 → v2 не поддерживается:** сейв v3 в старом прототипном билде (где `SCHEMA_VERSION = 2`) отклоняется существующим `SaveError` в цикле `migrate` (`save.schema:3`) и `normalizeState` (`SAVE_REJECTED_MESSAGE = 'Сохранение повреждено или создано другой версией'`, `src/systems/SaveSystem.ts:14,42-55`). Отдельной «обратной» миграции не делаем.

---

## 5. Решение 4 — ленивая загрузка ассетов по зонам (F1/F7)

**Проблема:** при росте с 10 до 22 карт и росте живописного арта (тайлсеты/карты зон Z4–Z8, 3 врага, 3 босса, 17 документов/кассеты, варианты перекраски, звук) видеопамять и время старта растут; метрика старта < 5 с и мобильная память под угрозой (`PLAN-NEXT.md` §4, §8).

**Принято:** в F1/F7 заложить **загрузку ассетов по зонам** — конфиг вида `zoneAssets`/`*Assets` по образцу существующих `BOOT_SPRITESHEETS` и `BOOT_IMAGES` (`src/bootConfig.ts:43,62`):

- ассеты группируются по зоне (`z1..z3` — ядро/прототип загружается на старте; `z4..z8` — по требованию при входе в комнату зоны);
- при входе в зону `BootScene`/новый загрузчик догружает её ассеты с тем же **прогресс-баром** (`BOOT_PROGRESS_*`, подпись «Загрузка N%», снятие слушателя `progress` при повторном входе — `#63`) и снимает подписку/освобождает ресурсы по правилам повторного входа в сцену (`docs/ARCHITECTURE.md` §Повторный вход в сцену);
- **метрика старта < 5 с сохраняется**; замеры — #64 (P0, ручная задача) и F10;
- **оговорка «включается/уточняется по замерам»:** если замеры #64 покажут запас, допустима полная предзагрузка (без ленивой загрузки); окончательный выбор (что грузится на старте, что по зонам, порог/триггер догрузки, освобождение текстур) фиксируется по результатам замеров в F1 (контракт) и F7 (реализация, задача #31 §7 `art(z4–z5)`/`art(z6–z8)`).
- Новые значения (ключи зон, лимиты, имена конфигов) — в именованных конфигах (`src/core/*Config.ts`/`src/bootConfig.ts`), без магических литералов (`PLAN-NEXT.md` §2.1 п. 5).

---

## 6. Последствия и влияние на волну F1 и далее

| Задача F1 (`PLAN-NEXT.md` §7 п. 9–12) | Что делает по ADR |
|---|---|
| **#86** `feat(schema): GameState v3 …` | `SCHEMA_VERSION = 3`, `CONTENT_SCHEMA_VERSION = 2`; `GameStateSchema.schemaVersion` → 3, `ManifestSchema.schemaVersion` → `CONTENT_SCHEMA_VERSION`; `finalChoice: string \| null`, типизированные `repaint`/`timers`; `NoteSchema.kind: 'cassette'` (+ `audioKey?`, `transcriptKey?`/`bodyKey`, `flagOnHeard?`), `EndingSchema.when` (+ `truthMin?`/`truthMax?`/`finalChoice?`/`variantOf?`/`cassetteHeard?`/`flags?`), `Condition` (+ `truthAtLeast`/`finalChoice`/`cassetteHeard`), `Action` (+ `setFinalChoice`/`playCassette`/`repaint`/ритм/проектор по F0) — только **новые необязательные** поля, чтобы JSON снимка прототипа остался валиден |
| **#87** `feat(schema): MonsterDef / ItemDef.battleEffect` | `MonsterDef.pattern + 'damp' \| 'keeper' \| 'seversky'`, `fog?`, `summon?`, `vulnerableAfter?`; `ItemDef.battleEffect`: `chancePercent?` (`flash_camera_spare` 50), `studioOnly?` (`dictaphone_spare`, `z4_studio`); `crowbar` — `story` |
| **#88** `feat(save): MIGRATIONS[2→3] …` | `MIGRATIONS[2] = migrateToV3` в цикле `migrate` (цепочка v0/v1 → v2 → v3); `GameFactory` пишет v3; ключи `game.save.v2.*` сохраняются; тест-фикстура сейва прототипа v2 → v3 (слот/авто/экспорт-импорт); даунгрейд отклоняется `SaveError` |
| **#89** `feat(content): снимок прототипа …` | `content-src/prototype/` (`content/*.json`, `maps/*.tmj`, `i18n/ru.json`, `manifest.json` c `schemaVersion: 2`, `mode: "prototype"`); CLI `validate-content --mode prototype --root content-src/prototype` зелёный; `PrototypeSpec`/`PrototypeValidator` без изменений |

**Дальше:**
- **F2/F3** — новые системы (`EndingSystem` `ending_0..5`, `FinalChoiceSystem`, `CassetteSystem`, `RepaintSystem`) и боевые паттерны опираются на поля v3 из #86/#87.
- **F4–F6** — `public/content/` наполняется Z4–Z8 (`manifest.mode = "full"`), `ev_proto_end` в `z4_corridor` заменяется продолжением Z4; `public/content/plan.json` — 22 комнаты без тумана.
- **F7** — живописные ассеты Z4–Z8 и звук; ленивая загрузка по зонам (решение 4) по контракту F1 и замерам #64.
- **F8** — `FullSpec`/`FullValidator`/`validateFull` (`--mode full` — полноценный); снимок прототипа остаётся регрессией через `--root content-src/prototype`.
- **F10** — тест совместимости сейва прототипа v2 → v3 в полной сборке (задача 42 §7), обновление `docs/ARCHITECTURE.md`/`docs/PROTOTYPE.md`/`README.md`/`DESIGN.md`/`docs/CHECKLIST.md`.

**Карты и ассеты — общие:** `content-src/maps/*.json` (30×14) → `public/maps/*.tmj` (`npm.cmd run build:maps`); тайлсет(ы) зон расширяются с сохранением контракта `margin`/`spacing` 2 px, раскладки `mansion.webp` 2066×1034 и `WORLD_TILE = 256` (`docs/ARCHITECTURE.md` §Контент и карты); живописные WebP поставляются по зонам.

**Что этот ADR НЕ меняет:** код (`src/`, `public/`, `tests/`, `tools/`), контент и файлы не переносятся — только документация; исторические разделы `docs/ARCHITECTURE.md` и `PLAN.md` не переписываются (пометки — по факту `main` @ `3a069aa`); id комнат/документов/событий и тексты не выдумываются — источник `docs/FULL-DESIGN.md` (F0); `public/content/manifest.json` остаётся `mode: "prototype"` до задач F1/F4.

---

## 7. Рассмотренные альтернативы

| Альтернатива | Почему отклонена |
|---|---|
| Два активных пака в `public/` (прототип и полная версия рядом), переключение по `manifest.mode` в коде | Дублирование контента и ветвление правил (`EventRunner`/`Session`) по режиму; риск расхождения id и текстов; усложнение загрузчика. Принято: один активный пак `public/content/` = полная версия, снимок прототипа — только для регрессии в `content-src/prototype/` |
| Оставить `public/content/` = прототип, полную версию собирать отдельным каталогом/сборкой | Противоречит цели «один репозиторий, один активный пак»; `BootScene` и тесты ориентированы на `public/`; сборка/публикация Pages усложняется |
| Обратимо совместимое расширение `schemaVersion: 2` (только новые необязательные поля состояния, без бампа) | Принято решение 20.12.2026: явная миграция `2 → 3` даёт чистую типизацию `finalChoice`/`repaint`/`timers` и контроль версии; обратимое расширение v2 отложено как отклонённое. `ManifestSchema` при этом отвязан (`CONTENT_SCHEMA_VERSION = 2`), чтобы бамп состояния не задевал контент |
| Бампать `ManifestSchema.schemaVersion` до 3 вместе с состоянием | Сломало бы снимок прототипа и его валидацию (оба манифеста — `schemaVersion: 2`) без выгоды: формат контент-пака не меняется, различие режимов — в `mode` |
| Переименовать ключи на `game.save.v3.*` сразу | Не обязательно: версия живёт в `state.schemaVersion`; переименование потребовало бы одноразового переноса v2-ключей. Оставлено опцией F1 (по образцу `poslednyaya-freska:v1`) |
| Поддерживать даунгрейд v3 → v2 | Не требуется: старый прототипный билд отклоняет v3-сейв существующим `SaveError`; обратная миграция усложняет код без сценария использования |
| Полная предзагрузка всех ассетов (без ленивой загрузки) на старте | Допустима **только если** замеры #64 покажут запас по памяти и времени старта (< 5 с); по умолчанию закладывается загрузка по зонам (решение 4) |

---

## 8. Риски и меры

| Риск | Влияние | Мера |
|---|---|---|
| Миграция v2 → v3 теряет прогресс прототипа или ломает strict-схему | Потеря сейвов у игроков/тестировщиков | Явная `MIGRATIONS[2→3]` в цикле `migrate`; дефолты `finalChoice: null`, `repaint: {}`, `timers: []` без потери данных; тест-фикстура сейва прототипа v2 → v3 (слот/авто/экспорт-импорт, #88); тест F10 в полной сборке |
| v3-сейв в старом прототипном билде | Нечитаемый сейв без понятной ошибки | Даунгрейд не поддерживается; существующий `SaveError` (`SAVE_REJECTED_MESSAGE`) и код `save.schema:3` — понятное сообщение в UI |
| Снимок прототипа расходится с активным контентом или ломается от v3 | Регрессии прототипа незаметны | Снимок в `content-src/prototype/` не редактируется; `CONTENT_SCHEMA_VERSION = 2`; расширение контентных схем только необязательными полями; в снимке нет `GameState`-сейвов; прогон `validate-content --mode prototype --root content-src/prototype` + `PrototypeSpec`/`PrototypeValidator` |
| `--root`/`--mode` CLI и пути ассетов в снимке | Валидатор не находит файлы снимка | CLI уже принимает `--root` (`tools/validate-content.ts`); в F1 (#89) снимок копируется целиком вместе с `maps/*.tmj`/`i18n/ru.json`, тест на зелёный прогон |
| Ключи `game.save.v2.*` путают с версией схемы | Неверные ожидания при ревью/миграции | В документации и комментариях: ключ — имя хранилища, версия — `state.schemaVersion`; опция перехода на `game.save.v3.*` описана явно |
| Рост видеопамяти и времени старта при 22 картах и арте | Метрика < 5 с и мобильная память | Ленивая загрузка по зонам (решение 4), прогресс-бар, замеры #64/F10; полная предзагрузка — только при запасе по замерам |
| Пересечение с F0-каноном (`docs/FULL-DESIGN.md`) | Противоречия в id/текстах/полях | ADR не выдумывает id и тексты; точные имена полей `repaint`/`timers`/условий — в `docs/FULL-DESIGN.md` и #86; при расхождении приоритет у 01–03 и `docs/FULL-DESIGN.md` |
| Магические литералы в новых конфигах/константах | Нарушение `PLAN.md` §1.1 п. 8 | Все новые значения — в именованных конфигах (`constants.ts`, `bootConfig.ts`, `*Config.ts`) с комментарием о происхождении |

---

## 9. Согласование и критерии приёмки ADR

- Не противоречит F0-канону: id комнат/событий/флагов/предметов/героев Z1–Z3 и новых сущностей — из `01` §0 и `docs/FULL-DESIGN.md` (после создания); в этом документе они не изобретаются.
- Код, схемы, контент и тесты не изменены; файлы не перенесены — только документация.
- `docs/ARCHITECTURE.md` (раздел «ADR: режим `full` и контент-пак») и `PLAN.md` §10 согласованы со ссылками на этот файл и на `docs/PLAN-NEXT.md` §2.2/§3.1/§9.1 п. 3–4.
- Проверки без изменений кода: `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run validate-content` — зелёные.
