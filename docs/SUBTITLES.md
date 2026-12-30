# SUBTITLES.md — субтитры звука (T6 / #132, дизайн #142)

**Статус:** дизайн-спека к реализации `ui/a11y: субтитры звука` (#132). Код не меняется.
**Канон:** [DESIGN.md](../DESIGN.md) §1 (токены), §2.2 (состояния), §3.1–3.3 (a11y/настройки), §3.5; `PLAN-NEXT.md` §7.1 (T6).
**Правило:** значения — в именованных константах (`src/ui/subtitleConfig.ts`, `src/ui/hudLayout.ts`, `src/ui/theme.ts`, `public/i18n/ru.json`); без магических литералов (`PLAN.md` §1.1 п.8, §1.3).

## 1. Перечень звуков (инвентаризация `AUDIO_NAMES`, `src/ui/audio.ts`)

Принцип: субтитрируется **смысловой звук**, у которого нет одновременного видимого текстового дубля. Постоянные петли и UI-отклик не субтитрируются.

| Звук | Точка запуска | Видимый дубль | Субтитр |
|---|---|---|---|
| `amb_z1..z8`, `battle`, `explore`, `ui` | `Session.syncAmbience`, `playBattle` | — (фон) | ❌ постоянно звучит |
| `sfx_ui_move/confirm/deny` | все сцены (меню) | фокус/маркер/подтверждение | ❌ шум на каждое нажатие |
| `sfx_hit`, `sfx_heal` | `BattleScene` (лог), `Session.useItem` (тост) | лог боя / тост лечения | ❌ дубль текста |
| `sfx_fog`, `sfx_summon` | `Session.playBattle` | метки `battle.fullHud` «Туман» / «Призванная тень», подсказки | ❌ дубль текста |
| `sfx_death`, `sfx_truth` | `Session.adopt` + тост | `save.death` / `ui.truth_toast` | ❌ дубль текста |
| `sfx_glass`, `sfx_beam` | `Session.qte` | титул QTE (`qte.glass_title`/`beam_title`), инструкция | ❌ дубль текста |
| `sfx_qte_start/tick/success/fail` | `QTEScene` | — (только звук) | ✅ `qte.caption.start/tick/success/fail` (существуют, #84) |
| `sfx_camera` | `Session` `fx: flash` (`1295`) | — | ✅ **новый** `sub.caption.camera` |
| `sfx_cassette` | `Session` `playCassette` (`1292`), `listenJournalCassette` (`952`) | только в журнале (плеер/расшифровка) | ✅ **новый** `sub.caption.cassette` (только вне модалок; в журнале — нет) |

**Новые ключи i18n** (`public/i18n/ru.json`, раздел `sub.caption.*`; тексты — проект, подтвердить в #132):

| Ключ | Текст | Звук | Длительность |
|---|---|---|---|
| `sub.caption.camera` | `Звук: щелчок фотоаппарата` | `sfx_camera` | 2400 мс |
| `sub.caption.cassette` | `Звук: шуршание плёнки` | `sfx_cassette` | 2400 мс |

Существующие `qte.caption.*` **не переименовываются**. `qte.caption.paused` — сообщение о состоянии, не звук: показывается всегда, настройкой не скрывается.

`SUBTITLE_MAP` (`src/ui/subtitleConfig.ts`): `Record<AudioClip, string>` только для whitelisted клипов → ключ i18n.

## 2. Виджет

- **Тип:** неинтерактивная плашка (не тост, без `Zone`, без hover/focus), одна строка; при переполнении — обрезка по `maxWidth` (не перенос), текст всегда с префиксом «Звук:».
- **Где рисуется:** `UIScene` (слой поверх HUD), только при `mode === 'explore'`. В `longAction` (слот 824..888 занят `longAction.hint`), `qte`, `battle`, `doc`, модалках — подавляется; при смене режима субтитр сбрасывается (не очередь).
- **QTE:** подписи остаются на прежнем месте внутри панели QTE (`QTE_LAYOUT.caption`, y=480, 32px); виджет их не дублирует. Настройка `showSubtitles = off` скрывает `captionText` (кроме `paused`).

### 2.1 Токены и геометрия (слой экрана ×4; база 480×270 в комментариях)

| Константа (`SUBTITLE_LAYOUT`) | Значение | База | Назначение |
|---|---|---|---|
| `height` | 56 | 14 | высота плашки |
| `bottomGap` | 16 | 4 | зазор до `HUD_Y = 896` |
| `y` | `HUD_Y − bottomGap − height = 824` | — | верх плашки; диапазон 824..880 |
| `maxWidth` | 960 | 240 | макс. ширина, центрируется по `x = (SCREEN_W − w)/2` |
| `padX` | 16 | 4 | внутренний отступ текста |
| `accentW` | 4 | 1 | линия-акцент слева (`GOLD_LINE_FILL`) |
| `size` | 32 | 8 | кегль (`INK`, PT Sans 400) |
| `alpha` | 0.92 | — | прозрачность заливки `HINT_FILL` |

Новых цветов нет: `HINT_FILL` (заливка), `INK` (текст), `GOLD_LINE_FILL` (акцентная линия) — контраст `INK` на `HINT_FILL` ≈ 14:1 ✅. Радиус 0 (канвас, §1.3).

| Константа (`SUBTITLE_TIMING`) | Значение | Назначение |
|---|---|---|
| `holdMs` | 2400 | показ (≈ 30–40 знаков при 15–18 зн./с) |
| `fadeMs` | 120 | появление/скрытие (α); при `reduceAnimations` → 0 |
| `dedupeMs` | 600 | повтор того же ключа игнорируется |

`textSpeed` не влияет (это скорость реплик, не чтения субтитров); `reduceFlashes` не влияет.

## 3. Состояния

| Состояние | Поведение |
|---|---|
| `default` (показ) | плашка `HINT_FILL` α0.92 + линия `GOLD_LINE_FILL` 4px + текст `INK` 32px |
| `empty` | ничего не рисуется (нет заглушки/счётчика) |
| `loading` | нет (синхронный показ по событию) |
| `hover` / `focus` / `disabled` | не применимо: элемент неинтерактивен, фокус не перехватывает, клавиши не меняет |
| `error` | нет |
| новый субтитр | заменяет текущий, таймер перезапускается |
| `reduceAnimations` | без fade (мгновенно), длительность та же |
| `showSubtitles = off` | виджет и `qte.caption.*` не рисуются (кроме `paused`) |

## 4. Настройка

| Поле | Значение |
|---|---|
| ключ | `SettingsData.showSubtitles: boolean` (`src/ui/settings.ts`) |
| дефолт | `true` (сохраняет текущее поведение подписей QTE #84; пользователь может выключить) |
| хранение | `freska.settings.v1`; отсутствующий/неизвестный ключ → `true` (обратная совместимость `normalizeSettings`) |
| сброс | `resetSettings` → `true` |
| мьют/громкость | не влияют: субтитры — визуальный канал (в т. ч. при `muted` и 0%) |
| строка | 17-я в `SETTINGS_LAYOUT` (`SettingsScene.rows()`), после `contrastFocus`, тип `toggle` |
| подпись | `settings.subtitles` = «Субтитры звука»; значение `settings.on` / `settings.off` |
| геометрия | без изменений: `startY 128`, `stepY 48`; 17 строк до ~934, хинт `y=1016` |

## 5. A11y

- Не только цвет: текстовый префикс «Звук:» + формулировка события; `contrastFocus` на виджет не влияет (он и так `INK` на тёмном).
- Виджет не входит в порядок фокуса, не перехватывает `Enter/Space/Esc/стрелки/колесо`, не имеет `Zone`.
- Не перекрывает HUD (896+), диалог, `longAction.hint`, панель/таймер QTE (312..776), тосты (`HUD_LAYOUT.toast` y=136) и верхнюю полосу.
- Тексты — только через `ru.json` (`sub.caption.*`), ключи добавляются в проверки i18n (`tests/content/i18n.test.ts`).
- При `showSubtitles = off` субтитры полностью скрыты — визуальный шум не остаётся.

## 6. Открытые пункты к подтверждению пользователем (до реализации #132)

1. **Перечень:** whitelisted — QTE (существующие) + `sfx_camera` + `sfx_cassette`; остальные — есть видимый текст/фон. Расширение (например, `sfx_fog`/`sfx_summon` как атмосферные) — отдельным решением.
2. **Вид и место:** плашка 56 px над HUD по центру (y 824..880), только `explore`; QTE — без изменений.
3. **Длительность:** 2400 мс, fade 120 мс, dedupe 600 мс.
4. **Настройка:** `showSubtitles`, default `on`, 17-я строка после `contrastFocus`.

## 7. Файлы реализации (для #132; дизайн их не меняет)

`src/ui/subtitleConfig.ts` (новый: `SUBTITLE_LAYOUT`, `SUBTITLE_TIMING`, `SUBTITLE_MAP`), `src/ui/hudLayout.ts` или `subtitleConfig.ts`, `src/ui/settings.ts` (`showSubtitles`, `DEFAULT_SETTINGS`, `normalizeSettings`), `src/scenes/SettingsScene.ts` (строка 17), `src/scenes/UIScene.ts` (рендер в `explore`), `src/scenes/QTEScene.ts` (гейт `captionText`), `public/i18n/ru.json` (`sub.caption.*`, `settings.subtitles`), тесты `tests/ui/settings.test.ts`, `tests/content/i18n.test.ts`.
