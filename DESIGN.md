# DESIGN.md — базовая дизайн-система «Последней фрески»

**Статус:** описывает фактическое состояние полной версии (сцены ×4, включая `FinalChoiceScene` и `RhythmScene`) и сохраняет токены прототипа.
**Источник истины в коде:** `src/ui/theme.ts` (цвета, шрифты), `src/core/constants.ts` (геометрия),
`src/ui/*Layout.ts` (раскладки), `src/renderConfig.ts` (фильтрация), `src/ui/settings.ts`, `src/ui/tutorial.ts`,
`src/core/voiceConfig.ts` (контракт голосов ролей, #139).
**Область:** дизайн-канон для прототипа. Канон 01–03 и арт-библии выше этого файла по приоритету.
**Правило:** значения не дублировать — импортировать из `theme.ts` / `constants.ts` / `*Layout.ts` (PLAN §1.3).

## 1. Токены

### 1.1 Цвета (`src/ui/theme.ts`)

| Токен | HEX | Назначение | Контраст на `#0e1116` |
|---|---|---|---|
| `INK` | `#f3e6d0` | основной текст | ~15:1 ✅ |
| `GOLD` | `#e2b14a` | заголовки, акцент, тост, чипы | ~9.6:1 ✅ |
| `MUTED` | `#b3a394` | вторичный текст, неактивные вкладки | ~7.7:1 ✅ |
| `DANGER` | `#e07060` | предупреждения, иконка `!` | ~6.0:1 ✅ |
| `TEAL` | `#2a8f86` | точечный акцент | ~4.8:1 ✅ |
| `GOOD` | `#7dba6a` | лечение/позитив | ~7:1 ✅ |
| `PANEL` | `#1c1412` | заливка панелей (`panel()`) | — |
| `BACKDROP` | `#100c0a` | подложка модалок, DOM | — |
| `SCREEN_BG` / `STRIP_FILL` | `#0e1116` | фон сцены, верхняя полоса, HUD, диалог | — |
| `HINT_FILL` | `#1c232b` | полоса подсказки над HUD, панель Warning | — |
| `SELECTED_FILL` | `#2a3540` | фокус-строка/карточка, посещённая комната | — |
| `LINE_FILL` | `#9aa394` | разделители, линии связей | — |
| `GOLD_LINE_FILL` | `#d9b36a` | текущая комната, фокус-рамка | — |
| `ROOM_LINE_FILL` | `#cfcbb8` | посещённая комната, неактивный маркер | — |
| `UNKNOWN_LINE_FILL` | `#56605c` | туман/неизвестная комната | — |
| `HP_FILL` | `#9aa394` | HP ≥ 30% | — |
| `HP_LOW_FILL` | `#d9433a` | HP < 30% (+ иконка `!`, не только цвет) | ~4.3:1 — графика/бары |
| `HOVER_FILL` | `#24303a` | hover строки/кнопки (#83) | — |
| `VOICE_HERO_COLOR` | `#e2b14a` (= `GOLD`) | имя реплики героя/`$active` (#139) | ~9.6:1 ✅ |
| `VOICE_NPC_COLOR` | `#2a8f86` (= `TEAL`) | имя реплики `npc:*` (#139) | ~4.8:1 ✅ |
| `VOICE_MONSTER_COLOR` | `#e07060` (= `DANGER`) | имя реплики `monster:*` (#139) | ~6.0:1 ✅ |
| локальные литералы | `#c4a15a` рамка панели, `#2a211c` фон бара, `#3a1414`/`#0c0908` DOM | `widgets.ts`, `styles.css` | — |

Палитра арт-библии «16 + 3 цвета крови» и «цвет 13» **не внедрены** (#31 not planned) — см. §4.

```css
/* Справочные CSS-переменные для DOM-слоя (styles.css); в канвасе источник — theme.ts */
:root {
  --ink:#f3e6d0; --gold:#e2b14a; --muted:#b3a394; --danger:#e07060; --teal:#2a8f86; --good:#7dba6a;
  --panel:#1c1412; --backdrop:#100c0a; --strip:#0e1116; --hint:#1c232b; --selected:#2a3540;
  --line:#9aa394; --gold-line:#d9b36a; --room-line:#cfcbb8; --unknown-line:#56605c;
  --hp:#9aa394; --hp-low:#d9433a; --panel-border:#c4a15a; --bar-track:#2a211c;
  --font-ui:"PT Sans",sans-serif;
  --fs-body:32px; --fs-small:36px; --fs-row:40px; --fs-emph:44px; --fs-section:48px; --fs-title:56px;
  --space-1:32px; --space-2:40px; --space-3:48px; --space-4:64px; --space-5:80px; --space-6:96px;
  --line-1:4px; --line-2:8px; --radius-canvas:0; --radius-dom:8px;
}
```

### 1.2 Типографика

| Токен | Значение | Использование |
|---|---|---|
| `FONT` | `"PT Sans", sans-serif` (400/700, cyrillic+latin) | **все** тексты; единственный загруженный шрифт (`@fontsource/pt-sans`, `main.ts`) |
| `DISPLAY_FONT` / `MONO_FONT` / `SERIF_FONT` | Pixelify Sans / Press Start 2P / PT Serif | объявлены, **не используются** (#41 not planned) |

Кегли — базовые 480×270 × `SCREEN_SCALE = 4`:

| База | ×4 | Роль |
|---|---|---|
| 8 | 32 | подписи, легенда, футер, подсказки |
| 9 | 36 | строки списков, метки |
| 10 | 40 | строки/значения по умолчанию, текст документа |
| 11 | 44 | главные строки меню паузы |
| 12 | 48 | заголовок настроек, прогресс загрузки |
| 14 | 56 | заголовки экранов (`title.size` в `*Layout.ts`) |

Межстрочный интервал отдельным токеном не задан: перенос по `wordWrap.width` из `*Layout.ts`.

### 1.3 Отступы, линии, радиусы

| Токен | Значение (база → ×4) | Пример |
|---|---|---|
| внутренние инсеты панелей | 8/10/12 → 32/40/48 | `*.panel.x/y` |
| внешние инсеты | 16/20/24/30/60 → 64/80/96/120/240 | `Map`, `Save`, `Settings` |
| шаг строк | 12/13/16/22/30 → 48/52/64/88/120 | `rows.stepY`, `list.stepY` |
| толщина линии | 1 → 4; акцент 2 → 8 | рамка панели, фокус |
| радиус | `0` (канвас: `fillRect` + `strokeRect`, 9-slice нет); `8px` (DOM-кнопки тача) | `panel()`, `styles.css` |

### 1.4 Масштабирование и брейкпоинты

| Параметр | Значение |
|---|---|
| Холст | `SCREEN_W × SCREEN_H` = **1920×1080** (`480×270` × `SCREEN_SCALE = 4`) |
| Мир | `WORLD_SCALE = 16`: `TILE = 16` логический, `WORLD_TILE = 256` мировой; карта 30×14 |
| Полосы | `TOP_BAR_H = 120`, `HUD_H = 184`, `HUD_Y = 896` |
| Камера | запас `CAMERA_MARGIN_TOP/BOTTOM/SIDE` = 412/476/832, lerp 0.15, мёртвая зона 64; базовый зум `CAMERA_ZOOM_BASE` = 0.6 (#79), колесо мыши `CAMERA_ZOOM_STEP` = 0.1 до `CAMERA_ZOOM_MAX` = 2 только в `explore`, сглаживание `CAMERA_ZOOM_LERP` = 0.2, вертикальный followOffset при `zoom > ~1.09` |
| Режим | `Phaser.Scale.FIT` + `CENTER_BOTH`; **целочисленного масштаба нет** (#41 not planned) |
| Фильтрация | `pixelArt: false`, `antialias: true`, `LINEAR` (WebP-арт), `roundPixels: true` |
| Брейкпоинты | нет media-queries: масштаб FIT; тач-полоса `156px` (`body.show-touch`), портретная заглушка `#portrait` |

## 2. Экраны и состояния

### 2.1 Экраны (19 сцен + DOM-заглушки)

| Сцена | `Session.mode` | Раскладка | Ключевое содержимое |
|---|---|---|---|
| `BootScene` | — | `bootConfig.ts` | прогресс-бар 960×32, «Загрузка N%», экран ошибки |
| `WarningScene` | — | `warningLayout.ts` | 18+ и фоточувствительность, «Продолжить»/«Доступность» |
| `TitleScene` | — | `titleLayout.ts` | 3 слота (дата, `мм:сс`, состав), «Продолжить» при автосейве, загрузка/удаление, экспорт/импорт JSON |
| `ExploreScene` | `explore` | `exploreLayout.ts` | мир ×16, камера за активной связкой (базовый зум 0.6, колесо мыши до ×2), имена героев |
| `UIScene` | `dialog`/`longAction` | `hud.ts` | верхняя полоса, HUD (связка, HP, `Tab · B`), диалог с портретом 128×160 и «Далее», тосты, полоса `longAction`, подсказки |
| `DocumentScene` | `doc` | `documentConfig.ts` | записка 640×800, фреска 1280×720, тост «Правда +1» |
| `BattleScene` | `battle` | `battleLayout.ts` | порядок хода, команды/цели/предметы, лог, статусы, туман/фазы/призыв, скрытие «Бегства» при `noFlee` |
| `QTEScene` | `qte` | `qteLayout.ts` | прототип 1500/1200 мс; полная версия также `qte_glass` 1500/12 и `qte_beam` 1200/14 (+50% по настройке) |
| `MapScene` | `map` | `modalLayout.MAP_LAYOUT` | 22 комнаты полной версии без тумана; снимок прототипа сохраняет туман Z4+ |
| `JournalScene` | `journal` | `JOURNAL_LAYOUT` | вкладки «Записки», «Фрески», «Кассеты», «Правда X / 11», плеер кассет |
| `GroupScene` | `groups` | `GROUP_LAYOUT` | карточки связок, ряды героев, потери, передача/разделение/слияние |
| `InventoryScene` | `inventory` | `INVENTORY_LAYOUT` | вкладки «Герои»/«Мешок», 2 слота + уникальный, иконки 64×64, применение |
| `SaveScene` | `save` | `SAVE_LAYOUT` | 3 слота, подтверждение перезаписи, статус/ошибки |
| `PauseScene` | `pause` | `PAUSE_LAYOUT` | меню, справка по управлению, подтверждение выхода |
| `SettingsScene` | `settings` | `SETTINGS_LAYOUT` | 17 строк: звук, скорость текста, доступность (в т. ч. «Субтитры звука», T6) |
| `PrototypeEndScene` | `prototypeEnd` | `prototypeEndLayout.ts` | статистика (время, правда, записки, живые), «В меню»/«Загрузить» |
| `EndingScene` | `ending` | `endingLayout.ts` | `ending_0..ending_5` и три ветви `ending_3`, загрузка сохранения |
| `FinalChoiceScene` | `finalChoice` | `finalChoiceLayout.ts` | «закончить фреску» / «уйти» после Северского при `truth_count >= 5` |
| `RhythmScene` | `rhythm` | `rhythmLayout.ts` | ритм-загадка насоса Z5, ручной ввод и запись диктофона |
| DOM | — | `styles.css` | тач-панель 156 px, портретная заглушка, `#error-overlay` |

### 2.2 Обязательные состояния

| Состояние | Статус | Где реализовано |
|---|---|---|
| `default` | ✅ | все сцены: `panel()` + текст `INK`/`MUTED` |
| `hover` | ✅ | заливка `HOVER_FILL`, золотое подчёркивание `HOVER_LINE` и маркер `· ` при `contrastFocus` (`src/ui/hover.ts`); не только цвет; клавиатурный фокус не сбрасывается |
| `focus` | ✅ | рамка `GOLD_LINE_FILL`, заливка `SELECTED_FILL`, маркер `› ` при `contrastFocus` |
| `disabled` | ✅ частично | `disabledAlpha 0.5` (ряды групп); скрытая «Бегство»; отказы текстом («Нет свободного слота…», «Здоровье уже полное»); вкладка «Кассеты» в полной версии активна |
| `loading` | ✅ | `BootScene` (бар + %), полоса `longAction`, таймер QTE |
| `empty` | ✅ | журнал без записей, пустой мешок, нет потерь, туман карты |
| `error` | ✅ | `#error-overlay` (`role="alert"`), экран ошибки `BootScene`, `QuotaExceededError` в сохранении, коды импорта `save.import.*` |

## 3. A11y

### 3.1 Семантика

- Канвас Phaser не даёт DOM-семантики: весь UI — `Graphics` + `Text`, интерактив — `Zone` (клик/тап).
- DOM: `<html lang="ru">`, `#portrait aria-live="polite"`, `#error-overlay role="alert"`, `canvas:focus { outline:none }`, `contextmenu` отключён, `touch-action:none`.
- Информация не передаётся только цветом: низкое HP = цвет **и** иконка `!`; состояние связки — текст `Tab · A/B`; легенда карты — текст.
- Все читаемые строки — в `public/i18n/ru.json` (никаких текстов в сценах).
- Подача реплик ролей (голоса, #139): имя спикера окрашено по роли — `npc:*` — `VOICE_NPC_COLOR`, `monster:*` — `VOICE_MONSTER_COLOR`, герои и `$active` — `VOICE_HERO_COLOR` (`theme.ts`); роль не передаётся только цветом — имя остаётся видимым текстом. Формат «гибрид»: при наличии клипа `voice_<speaker>_<key>.wav` строка озвучивается через `AudioBus` (канал `ui`, §3.3), иначе подаётся текстом без ошибки.

### 3.2 Клавиатура (сверено с `widgets.ts`, `Session.ts`, `MapScene`/`GroupScene`/…)

| Клавиши | Действие |
|---|---|
| `Enter`, `Space`, `NumpadEnter`, `Z`, `E` | подтверждение/взаимодействие (в QTE `E` и прочие не-QTE клавиши = провал, #65) |
| `Esc`, `X` | отмена/назад; на `WarningScene` не закрывает |
| `↑↓←→`, `WASD` | движение и курсор меню (`menuDir`) |
| `Tab` | переключение связки (при 2 живых и `intro_vestibule_seen`) |
| `I` / `J` / `M` / `G` | инвентарь / журнал / карта / группы; повторное нажатие и `Esc`/`X` закрывают |
| Внутри `GroupScene` | `I`/`J`/`M`/`Tab` **не работают** (модальность) |
| `Space`/`Tab` | `preventDefault` в `InputAdapter` (не скроллят страницу) |
| Колесо мыши | только в режиме `explore` — зум камеры 0.6..2.0 (шаг 0.1, сглаживание 0.2), `preventDefault` (не скроллит страницу); в диалоге/бою/документах/модалках не действует |

Фокус всегда один на экран (курсор сцены), порядок обхода — порядок строк раскладки; клик по `Zone` ставит курсор на ту же строку.

### 3.3 Настройки доступности (`src/ui/settings.ts`, `freska.settings.v1`)

| Настройка | Эффект |
|---|---|
| `master/music/sfx/ambientVolume` 0–100 | `effectiveGain`, `ui` использует SFX |
| `textSpeed` slow/normal/fast/instant | 25/40/80/0 симв./с (`revealText`) |
| `showHints` | подсказки каталога; `critical` показываются всегда |
| `qteWindowPlus` | окно QTE ×1.5 (2250/1800 мс) |
| `reduceFlashes` | вспышка → один приглушённый кадр (α 0.25, 50 мс) |
| `reduceAnimations` | фейды ≤ 80 мс, тряска выключена (`effectiveShake`) |
| `screenShake` | тряска камеры |
| `contrastFocus` | маркер `› ` у активной строки |
| `showSubtitles` (T6, default `on`) | виджет субтитров звука (`HUD`, режим `explore`) и подписи QTE (`qte.caption.*`); не зависит от мьюта и громкости; `qte.caption.paused` показывается всегда |
| `showWarning` | 18+ при каждой загрузке; при выключении — один раз на вкладку (`sessionStorage`) |
| `language` | `ru` (единственный) |

Настройки не входят в `GameState`, не сериализуются в сейвы; «сброс» не трогает сейвы и `ui_tut_*`.

Голоса ролей (#139) играют на канале `ui` (§3.3, слайдер SFX): отдельной настройки громкости голосов нет, мьют и слайдеры учитываются через `AudioBus`.

### 3.4 18+ и чувствительность

`WarningScene` показывается до титула и объясняет: 18+, кровь/гибель, вспышки и тряска, ссылку на настройки доступности. Порог низкого HP — 30%. Тайминг QTE и `longAction` **не** сокращаются настройками анимаций (геймплей не меняется).

### 3.5 Субтитры звука (T6 / #132; дизайн #142)

Спека: [`docs/SUBTITLES.md`](docs/SUBTITLES.md). Кратко:

- **Субтитрируются только смысловые звуки без видимого текстового дубля:** `sfx_camera`, `sfx_cassette` (новые ключи `sub.caption.camera` и `sub.caption.cassette`) и существующие подписи QTE `qte.caption.*` (start/tick/success/fail). Не субтитрируются: `amb_*`, `battle`/`explore`/`ui`, `sfx_ui_*`, `sfx_hit`/`sfx_heal` (лог боя/тост), `sfx_fog`/`sfx_summon` (метки `fullHud`), `sfx_death`/`sfx_truth` (тосты), `sfx_glass`/`sfx_beam` (титул QTE).
- **Виджет:** неинтерактивная плашка `HINT_FILL` α0.92, текст `INK` 32px (база 8), префикс «Звук:» (не только цвет), акцентная линия `GOLD_LINE_FILL` 4px слева, 1 строка. Позиция — по центру над HUD: `y = HUD_Y − 16 − 56 = 824` (не перекрывает HUD 896+, диалог, панель QTE 312..776). Показывается только в `mode === 'explore'`; в `longAction`/QTE/бою/модалках подавляется (слот занят).
- **Тайминг:** 2400 мс, смена 120 мс (0 при `reduceAnimations`), повтор того же ключа < 600 мс игнорируется; новый субтитр заменяет текущий; `textSpeed` не влияет.
- **Константы:** `SUBTITLE_LAYOUT` / `SUBTITLE_TIMING` / `SUBTITLE_MAP` в `src/ui/subtitleConfig.ts` (значения ×4, база в комментариях; `PLAN.md` §1.1 п.8, §1.3). Новых цветов нет.
- **Настройка:** `showSubtitles: boolean` в `SettingsData` (`freska.settings.v1`, default `true`; отсутствующий ключ → default). Строка 17 в `SETTINGS_LAYOUT` — после `contrastFocus`, тип `toggle`, подпись `settings.subtitles` («Субтитры звука»), значение `settings.on/off`; геометрия строк не меняется (17×48 от y 128 до ~934, хинт 1016).

## 4. Известные расхождения (not planned)

| # | Что | Факт |
|---|---|---|
| #31 | Палитра арт-библии «16 + 3 цвета крови», «цвет 13» | не внедрена; действует палитра `theme.ts` (§1.1) |
| #33 | Портреты 48×48 с тремя выражениями (5 героев × 3) | 48×48 не внедрены; три выражения есть — лист `portraits.webp` 960×576 (5×3 кадров 192×192, #61): `normal`/`scared`/`hurt`; `hurt` при HP < 30% приоритетнее `scared`, `scared` — в `dialog`/`qte`/`battle` |
| #41 | Второй шрифт (Pixelify Sans / Press Start 2P / PT Serif), 9-slice панелей, целочисленный масштаб ×2/×3/×4, зоны чипов ≥44 CSS px | нет: один PT Sans, панель = `fillRect` + `strokeRect`, `Phaser.Scale.FIT` |

`#35` (`PlanSchema`/загрузка `plan.json`) закрыт и в список not planned не входит: `MapScene` использует `content.plan` из `content/plan.json`, заглушка `ui/views.ts` — только fallback для синтетического контента без плана.

`#32` (анимация гибели 5–6 кадров, трупы героев, декали крови) реализован и в список not planned не входит: `src/core/deathConfig.ts` и `src/systems/DeathSystem.ts` задают 6 кадров по 90 мс и детерминированный выбор декали 0..2 (`Rng`, без изменения `rngState`); `state.deaths` хранит записи о гибели; `ExploreScene` рисует декали 256×256 и трупы `hero_<id>_corpse` 384×256 с 6-кадровой анимацией по событию `death`; `BattleScene` показывает портрет павшего героя серым с трещиной. Живописные файлы `public/art/world/hero_*_corpse.webp` и `blood_decal_*.webp` (#58) загружаются в `BootScene`.
