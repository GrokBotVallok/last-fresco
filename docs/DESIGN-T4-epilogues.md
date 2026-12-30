# DESIGN-T4-epilogues.md — эпилоги пятерых (T4, issue #141 → родитель #130)

**Статус:** **approved user 30.12.2026** (комментарий «USER DECISION» в issue #141). Спека фиксирует выбранные
варианты Q1–Q4 и достаточна для реализации #130. Код игры в этой задаче не меняется.
**База:** `feat/issue-141` от `main`. **Опирается на:** `DESIGN.md` §1–§3, §5, `docs/FULL-DESIGN.md` §4.2–4.5, §6.1;
`PLAN-NEXT.md` §7.1 (T4), §9.3.

## 0. Факты кода (инвентаризация, без изменений)

| Что | Факт |
|---|---|
| Экран | `EndingScene` — одна панель, страницы `root` / `load` / `confirm`; текст, статистика, кнопки «В меню»/«Загрузить» |
| Тексты | `endings.json`: `titleKey` + `bodyKeys` (`ending.zero.p1/p2`, `ending.e1..e5.p1/p2`); варианты — `ending.e3.finished/left/left_fallen/unfinished`, `ending.e1/e2.finish` |
| Выбор концовки | `EndingSystem.resolveEnding` (порядок `endings.json`), `resolveEndingText` (ветви `ending_3`, деталь «лицо» для `ending_1/2`) |
| Модель | `endingView.endingViewModel(state, endings)` → `{ endingId, titleKey, bodyKeys, extraKeys, fallback }` |
| Портреты | `portraits.webp` 960×576: 5 кадров × 3 выражения, кадр **192×192** (`portraits.ts`: `PORTRAIT_EXPR_NORMAL/SCARED/HURT`, `PORTRAIT_COLUMNS`, `portraitFrame`) |
| Герои | `content.heroes` порядок: `gleb, lera, timur, sonya, mark`; имена/роли — `hero.<id>.name|role|blurb` |
| Существующие ключи-заготовки | `ending.living` «Вышли», `ending.fallen` «Не вышли», `ending.stats.survived|died|nobody` |
| Ключей эпилогов в `ru.json` не было | до этой спеки (`ending.*` = `0/zero`, `e1..e5`, `stats`, `buttons`, `fallback`) |

## 1. Решения пользователя (approved 30.12.2026)

| № | Вопрос | Решение |
|---|---|---|
| Q1 | Момент | **шаг 2 того же экрана** концовки (§2) |
| Q2 | Состав | **стена 3+2 с портретами 192×192** (§1, §4) |
| Q3 | Тексты | **вариант A** — ключи `ending.epilogue.<heroId>.<state>.pN` (§3) |
| Q4 | `ending_0` | **стену показывать и при `ending_0`** (все `dead`, §1.2) |
| Q5 (по умолчанию) | «Загрузить» | доступно и на шаге эпилога |
| Q6 (по умолчанию) | Состав текстов | тексты пишутся в #130 по этой схеме ключей |

Отклонённые альтернативы (не реализуются): страница эпилога с третьей кнопкой; 5 экранов по одному герою;
схемы ключей B (`ending.<endingId>.epilogue.*`), C (только существующие ключи), D (`ending.<id>.pN` в тело).

## 1.1 Состав (что показывается)

**Стена пятерых**: пять карточек в каноническом порядке `content.heroes` (не по алфавиту, не по выживанию).

| Поле карточки | Источник | Условие |
|---|---|---|
| портрет 192×192 | `portraits.webp`; выражение `normal` у выжившего, `hurt` у погибшего (`portraitFrame(hero.spriteRow, expr)`) | всегда |
| имя | `hero.<id>.name` | всегда |
| текст судьбы 1–2 строки | `ending.epilogue.<heroId>.<state>.p1` (и `.p2`) (§3) | всегда |
| приглушение погибшего | имя цветом `MUTED`; портрет `hurt` (сигнал не только цветом, `DESIGN.md` §3.1) | погибший |

Текст судьбы зависит только от `state.heroes[].alive` героя, а не от id концовки (вариант A): один и тот же
`alive`-текст показывается во всех концовках, `dead`-текст — во всех, где герой погиб.

## 1.2 Поведение при `ending_0` (Q4)

- Стена показывается как и в остальных концовках: пять карточек, у всех состояние `dead` (портрет `hurt`,
  имя `MUTED`, тексты `ending.epilogue.<heroId>.dead.p1|p2`).
- `lead`-строка берётся из `ending.epilogue.lead.zero` (напр. «Все погибли. Дом не отпустил никого.»).
- Заголовок (`ending.zero.title`), ссылка `ending.zero.p1/p2` и статистика остаются на шаге 1 без изменений.
- Кнопки и клавиатура — как в §2: `Esc/X` с шага 2 → шаг 1 (экран не закрывается), «В меню»/«Загрузить» доступны.
- Отсутствие концовки в контенте (`endingViewModel.fallback`) поведение не меняет: стена строится по состоянию.

## 2. Момент (Q1): шаг 2 страницы `root` того же экрана

| Шаг | Содержимое | Переход |
|---|---|---|
| `root/text` (как сейчас) | заголовок, подзаголовок, абзацы `bodyKeys`/`extraKeys`, статистика, кнопки, подсказка `ending.epilogue.more` внизу слева | `Enter/Space/E/Z` → `root/epilogue` |
| `root/epilogue` (новый) | заголовок `root.title` остаётся; вместо подзаголовка — `lead`; вместо текста и статистики — стена пятерых; кнопки «В меню»/«Загрузить» остаются на месте | `Esc/X` → `root/text`; «Загрузить» → существующий `load` |

Загрузка сохранения доступна с обоих шагов; после загрузки эпилог повторно не показывается. Третьей кнопки нет —
геометрия `root.buttons` не меняется. `Esc` на шаге 1 ведёт себя как сейчас (ничего не делает).

## 3. Тексты (Q3): схема ключей и карта для #130

Схема: `ending.epilogue.<heroId>.<state>.pN`, `heroId` ∈ `gleb|lera|timur|sonya|mark` (совпадает с `hero.<id>.*`),
`state` ∈ `alive|dead`, `pN` = `p1..p2`. Плейсхолдеров нет (имя — из `hero.<id>.name`). Все тексты — только в
`public/i18n/ru.json` (в сценах текстов нет).

**Карта ключей (27 ключей, для #130):**

| Ключ | Содержимое |
|---|---|
| `ending.epilogue.gleb.alive.p1` / `.p2` | Глеб, выжил |
| `ending.epilogue.gleb.dead.p1` / `.p2` | Глеб, погиб |
| `ending.epilogue.lera.alive.p1` / `.p2` | Лера, выжила |
| `ending.epilogue.lera.dead.p1` / `.p2` | Лера, погибла |
| `ending.epilogue.timur.alive.p1` / `.p2` | Тимур, выжил |
| `ending.epilogue.timur.dead.p1` / `.p2` | Тимур, погиб |
| `ending.epilogue.sonya.alive.p1` / `.p2` | Соня, выжила |
| `ending.epilogue.sonya.dead.p1` / `.p2` | Соня, погибла |
| `ending.epilogue.mark.alive.p1` / `.p2` | Марк, выжил |
| `ending.epilogue.mark.dead.p1` / `.p2` | Марк, погиб |
| `ending.epilogue.lead.zero` | итог для `ending_0` (все погибли) |
| `ending.epilogue.lead.e1` … `ending.epilogue.lead.e5` | итог для соответствующей концовки (5 ключей) |
| `ending.epilogue.more` | подсказка шага 1: «E/Enter — пятеро» |

Сегмент id концовки задаётся именованной константой-мапой (без литералов в сцене):
`{ ending_0: 'zero', ending_1: 'e1', ending_2: 'e2', ending_3: 'e3', ending_4: 'e4', ending_5: 'e5' }` — совпадает
с существующим стилем `ending.zero.*` / `ending.e5.*`. `p2` необязателен: если абзац не нужен — ключ не создаётся,
карточка резервирует место под `p1`.

## 4. Макет (×4, 1920×1080, `src/ui/endingLayout.ts`)

Все значения — `px(base) = base × SCREEN_SCALE` (4). Секция `ENDING_LAYOUT.epilogue` (новая).

### 4.1 Строки страницы

| Константа | База → ×4 | Назначение |
|---|---|---|
| `epilogue.lead` | `x px(28)`→112, `y px(34)`→136, `size px(9)`→36, `width CONTENT_W`, `color GOLD` | итог: «Из пятерых вышли трое» (`ending.epilogue.lead.*`) |
| `epilogue.hint` | `x px(28)`→112, `y SCREEN_H − px(24)`→984, `size px(8)`→32, `color MUTED` | подсказка перехода (`ending.epilogue.more`), только на шаге 1 слева (центр занят `note` при ошибке сохранения) |

Заголовок шага 2 — существующий `root.title`.

### 4.2 Сетка 3 + 2

| Константа | База → ×4 | Значение / проверка |
|---|---|---|
| `grid.cols` / `grid.rows` | — | `3` / `2` |
| `grid.cardW` | `px(132)`→**528** | `3×528 + 2×56 = 1696 = CONTENT_W` (точно) |
| `grid.cardH` | `px(90)`→**360** | `2×360 + 20 = 740` |
| `grid.gapX` / `grid.gapY` | `px(14)`→56 / `px(5)`→20 | — |
| `grid.firstX` / `grid.firstY` | `px(28)`→112 / `px(44)`→176 | низ ряда 2 = **916** < кнопки (928) ✅ |
| `grid.row2OffsetX` | `px(73)`→292 | центрирование ряда из 2 карточек: `112 + (1696 − (2×528+56))/2` |

### 4.3 Карточка (внутренние смещения)

| Константа | База → ×4 | Назначение |
|---|---|---|
| `card.portrait` | `offsetX px(42)`→168, `w/h px(48)`→**192×192** | центрирование в 528: `(528−192)/2 = 168` |
| `card.name` | `y = cardY + px(52)`→+208, `size px(10)`→40, `width px(124)`→496, `align center` | имя, `INK` (живой) / `MUTED` (погибший) |
| `card.text` | `y = cardY + px(64)`→+256, `size px(8)`→32, `lineH px(10)`→40, `gapY px(2)`→8, `width px(124)`→496, `maxLines 2` | низ текста `cardY+336` ≤ `cardH 360` (запас 24) |

**Бюджет контента (жёсткое требование к #130):** ≤ 2 строки × ~29 символов ≈ **≤ 58 символов на абзац,
≤ 116 символов на героя** (496 px при кегле 32). Текст, не влезающий в бюджет, сокращается при написании в #130.

### 4.4 Состояния `DESIGN.md` §2.2

| Состояние | На шаге эпилога |
|---|---|
| `default` | статичные карточки; интерактивных элементов нет |
| `hover` / `focus` | только подвал «В меню»/«Загрузить» (существующие `HOVER_FILL`, `GOLD_LINE_FILL`, `hoverMarker`) |
| `disabled` | нет (карточки не кликабельны; пустой набор — см. `empty`) |
| `loading` | нет |
| `empty` | `content.heroes` пуст → шаг эпилога не открывается (`ending.fallback`) |
| `error` | нет листа `portraits` → карточки без портретов (имя + текст), шаг остаётся рабочим |

### 4.5 A11y (`DESIGN.md` §3)

| Правило | Реализация |
|---|---|
| Не только цветом | выражение портрета (`normal`/`hurt`) + `lead`-строка + имя цветом; одним цветом состояние не передаётся |
| Клавиатура | `Enter/Space/Z/E` — «далее» на шаге 1, активация подвала; `Esc/X` на шаге 2 → шаг 1, экран не закрывается; `↑↓←→` на статичной стене не действуют |
| Скорость текста | `lead` и абзацы карточек — через `revealText` + `textSpeedCps(settings)` (25/40/80/0); `instant` → сразу весь текст; подтверждение показывает строку целиком и не блокирует переход |
| Анимации | новых анимаций нет; фейды ≤ 80 мс при `reduceAnimations` |
| Читаемость | кегли только из набора §1.2 (8/10/12); контраст `INK`/`MUTED`/`GOLD` на панели — по §1.1 |

### 4.6 Кнопки

Изменений нет: `root.buttons` (две кнопки, «В меню»/«Загрузить») используется на обоих шагах как есть.

## 5. Токены и константы (список для #130)

| Тип | Элемент | Где |
|---|---|---|
| Новые | `ENDING_LAYOUT.epilogue` (`lead`, `hint`, `grid`, `card`) | `src/ui/endingLayout.ts` |
| Новые | `EPILOGUE_GRID_TWO_ROW = 2`, `EPILOGUE_MAX_LINES = 2` (бюджет контента) | `src/ui/endingLayout.ts` |
| Новые | `epilogueCards(state, content)` → `{ heroId, nameKey, alive, frame, textKeys }[]`; `epilogueLeadKey(endingId)` | `src/ui/endingView.ts` (чистые функции, тестируются) |
| Новые | `EPILOGUE_KEY_BASE = 'ending.epilogue'`, `ENDING_KEY_SEGMENT` (`ending_0→zero`, `ending_1..5→e1..e5`), `EPILOGUE_HINT_KEY`, `EPILOGUE_LEAD_BASE` | `src/ui/endingView.ts` |
| Новые | `MUTED_FILL = fill(MUTED)` (приглушение имени/портрета; по образцу `GOLD_FILL`) | `src/ui/theme.ts` |
| Переиспользуются | `PORTRAIT_EXPR_NORMAL/HURT`, `PORTRAIT_COLUMNS`, `portraitFrame` | `src/ui/portraits.ts` |
| Переиспользуются | `INK`, `MUTED`, `GOLD`, `HINT_FILL`, `STRIP_FILL`, `SCREEN_BG`, `CONTENT_W`, `root.title`, `root.buttons` | `theme.ts`, `endingLayout.ts` |
| Запрещено | новые цвета, кегли, «магические» числа в `EndingScene` | `PLAN.md` §1.1 п. 8 |

## 6. Файлы изменений #130 (для реализации, не в этой задаче)

| Файл | Изменение |
|---|---|
| `src/ui/endingLayout.ts` | секция `epilogue` (`lead`, `hint`, `grid`, `card`) + константы бюджета |
| `src/ui/endingView.ts` | `epilogueCards` / `epilogueLeadKey` + ключевые константы (чистые функции) |
| `src/scenes/EndingScene.ts` | шаг `root/epilogue`: отрисовка сетки, `lead`, `hint`, `revealText`, `Enter` → шаг 2, `Esc` → шаг 1 |
| `public/i18n/ru.json` | 27 ключей §3 (в т. ч. `lead.zero` для `ending_0`) |
| `public/content/endings.json` | без изменений (условия `when` не трогаются) |
| `src/ui/theme.ts` | `MUTED_FILL` |
| `tests/ui/endingView.test.ts`, `tests/ui/endingLayout.test.ts` | порядок карточек, `hurt`/`MUTED` у погибших, `lead` по id концовки, бюджет строк, влезание сетки и подвала в панель |

## 7. Критерии приёмки спеки

- Решения Q1–Q4 зафиксированы (issue #141, «USER DECISION») и отражены в §1–§3 ✅.
- Макет со схемой раскладки (таблицы §4) и списком токенов (§5) приложен ✅.
- `ending_0` покрыт (§1.2: стена из пяти `dead`-карточек + `lead.zero`) ✅.
- Состояния §2.2 (§4.4) и a11y §3 (§4.5) покрыты ✅.
- Код игры не изменён; правки — этот документ и ссылка в `DESIGN.md` §5 ✅.
- Спека достаточна для #130 (карта ключей §3, файлы §6, бюджет контента §4.3) ✅.
