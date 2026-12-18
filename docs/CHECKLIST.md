# Финальный чек-лист прототипа Z1–Z3 (#40)

Дата: 16.12.2026. Ветка `feat/issue-40`, база `main` @ `63ed0f2`.
Контракты: PLAN §7 W7/§9, `01 — Прототип Z1–Z3...` §8, `03 — Обучение и UI-экраны прототипа` §9.1/§9.2.

## 1. Финальный прогон команд

| Команда | Результат |
|---|---|
| `npm.cmd run build:maps` | ✅ `maps written: 10`, рабочее дерево без изменений (генерация детерминирована) |
| `npm.cmd run gen:assets` | ✅ `assets written`, рабочее дерево без изменений (генерация детерминирована) |
| `npm.cmd run build` | ✅ `tsc --noEmit && vite build`, `dist/` собран |
| `npm.cmd run lint` | ✅ `eslint .` без замечаний |
| `npm.cmd test` | ✅ 59 файлов, 410 тестов passed |
| `npm.cmd run validate-content` | ✅ `content ok: 10 rooms, 43 events, 1 endings, 5 heroes, 12 items, 4 monsters, 7 encounter tables, 5 notes, 1 test saves, (mode prototype)` (включая BFS 31 подмножества) |

## 2. Критерии 01 §8

| Критерий | Статус | Проверка / примечание |
|---|---|---|
| 9 комнат + `z4_corridor`, карты, корректные выходы, достижимость | ✅ | `tests/content/maps.test.ts`, `tests/content/validate.test.ts`, `validate-content`; шкаф гардеробной — символ `C`, тайл 11 (#34), проходимость не менялась |
| `note_01` → бой-обучение → `z1_corridor_open`; без записки дверь закрыта | ✅ | `tests/content/playthrough.test.ts`, `validate` |
| Балка непроходима; восток только через кухню → кладовую → служебную дверь | ✅ | `maps.test.ts`, BFS-компоненты валидатора |
| `key_parlor` без предметов; `lock_parlor` ключом/отмычками/`lockpicks_spare` | ✅ | `playthrough.test.ts`, `eventRunnerV2.test.ts`, `validate` |
| `qte_plaster` один раз, 1500 мс, −6 HP лидеру, не блокирует при `GroupWipe` | ✅ | QTE-тесты (`session.test.ts`, `adaptiveBranches.test.ts`), `validate` |
| `fresco_02` только со вспышкой, необязательна | ✅ | `playthrough.test.ts` (без фотоаппарата), `eventRunner-тесты` |
| Верёвка: 600/900/4000 мс и приоритеты | ✅ | `eventRunnerV2.test.ts`, `playthrough.test.ts`, `validate` |
| `qte_chandelier` 1200 мс, −10 HP, босс всегда | ✅ | QTE-тесты, `adaptiveBranches.test.ts`, `validate` |
| `boss_butler`: `noFlee`, масштабирование, швы, галоши, дверь | ✅ | `tests/battle/*`, `playthrough.test.ts`, `validate` |
| `ev_service_window` (одиночка/вторая связка 4000/1200), `lock_east_open`, `z4_corridor` | ✅ | `playthrough.test.ts`, `eventRunnerV2.test.ts`, BFS |
| Первый вход в `z4_corridor` → экран конца прототипа, сохранение не ломается | ✅ | `playthrough.test.ts`, `ending.test.ts`, `adaptiveSave.test.ts` |
| Тексты записок/фресок/сцен по §6; 18+ в рамках; оригинальность | ✅ | `tests/content/i18n.test.ts`, `prototypeContent.test.ts`, `validate` (запрещённые строки) |
| Кровь/раны/гибель в палитре арт-библии, без фотореализма | ⚠️ заблокировано #31 (палитра) и #32 (анимация гибели/труп/декали) | механика гибели и `hero_<id>_dead` работают; визуал — открытые Issues грока |
| 31 подмножество живых героев проходимо | ✅ | `PrototypeValidator` BFS, `validate-content`, `maps.test.ts` |
| Нет `aliveCount >= 2` / `groupSize >= 2` на критическом пути | ✅ | `validate-content` (скан и BFS) |
| Замена предметов при гибели Глеба/Сони/Тимура/Леры | ✅ | `adaptiveBranches.test.ts`, `playthrough.test.ts`, `validate` |
| Предметы погибших падают на пол, `storyBag` не теряется | ✅ | `party.test.ts`, `inventory.test.ts`, `adaptiveBranches.test.ts` |
| Ни одна дверь/комната не недоступна навсегда | ✅ | BFS 31 подмножества, `adaptiveBranches.test.ts` |
| Id предметов/флагов/событий/врагов совпадают со схемами | ✅ | `validate-content`, `schema`-тесты |
| Все тексты вынесены в контентные JSON / i18n | ✅ | `i18n.test.ts`, `noEngine.test.ts` |
| Источники фонов/спрайтов по арт-библии | ✅ (контракт ассетов) | `PrototypeSpec.ASSETS`, `generators.test.ts`, `validate-content`; визуал портретов — #33 |
| Звук соответствует перечню прототипа | ✅ | `tests/ui/audio.test.ts`, `validate-content` |

## 3. Критерии 03 §9.1

| Критерий | Статус | Проверка / примечание |
|---|---|---|
| Титульный экран: название, 18+, слоты с датой/временем, временем игры `мм:сс` и составом активной связки, «Загрузить» с подтверждением/«Удалить», «Продолжить» только при автосейве, экспорт/импорт JSON, предупреждение о `localStorage`, без Sweet Home | ✅ (логика/раскладка) | `TitleController`/`titleLayout`/`TitleScene`/`SaveSystem`/`saveFiles.ts`; тесты `titleController.test.ts`, `titleLayout.test.ts`, `saveTransfer.test.ts`, `saveFiles.test.ts`; предупреждение 18+ — `WarningScene`/`BootScene`; строки Sweet Home отсутствуют. Браузерная визуальная проверка потоков титула — в §4 (ручная) |
| Размеры/шрифты по §2: 480×270, 30×14, HUD 46–48, пиксельные шрифты и PT Serif, 9-slice, палитра; без обрезки при ×2/×3/×4 | ⚠️ частично | геометрия 480×270/30×14/HUD 46 проверена `scenesContract.test.ts`; палитра — #31; шрифты/9-slice/целочисленный масштаб — новый #41; визуальная проверка ×2/×3/×4 — ручная (браузер) |
| HUD: активная связка, `Tab · B/A` при двух живых связках и `intro_vestibule_seen`, HP, низкое HP <30% цветом 13 + иконкой, контекстные подсказки, отказы §3.3 | ✅ | `UIScene.ts`/`ui/hud.ts`: при HP < 30% полоса цветом 13, число HP цветом текста, иконка `!` мигает не чаще раза в 1,2 с (при «Уменьшить анимации» — статично); тесты `hud.test.ts`, `session.test.ts`/`i18n.test.ts`; цвет 13 — с учётом #31 |
| Тост «Правда +1» после закрытия документа, без дублей; `truth_count = 3` | ✅ | `Session.adopt`/`completeDoc`, `playthrough.test.ts` (`truth_count = 3`), `documents`-логика в `session.test.ts`/`views.test.ts` |
| `DocumentScene`: тексты/заголовки по 01; размеры 320×180/160×200; повторное чтение без счётчиков; `fresco_02` без фотоаппарата; `fresco_02_revealed` | ✅ | `DocumentScene.ts`, `playthrough.test.ts`, `views.test.ts`, `validate-content`; шрифт PT Serif — в #41 |
| `JournalScreen`: вкладки, «Правда X / 3» и «в полной игре — X / 11», пустые состояния, открытие из журнала | ✅ | `JournalScene.ts`, `journalModel` в `views.test.ts` |
| `MapScreen`: `M` до `map_opened` — отказ; карта Z1–Z3, туман Z4+, маркеры, без быстрого перемещения | ⚠️ заблокировано #35 | отказ `M`, посещённые комнаты и маркеры связок реализованы (`session.test.ts`, `views.test.ts`, `MapScene.ts`), но раскладка `plan.json` и зона тумана Z4+ не загружаются без `PlanSchema`/`ContentLoader.plan` (#35) |
| `GroupScreen`: `G`, закрытие, `Esc/X`, `I/J/M`/`Tab` не работают внутри, передачи/разделение/слияние по 02 §3, тексты отказов, без встречи/шага | ✅ | `GroupScene.ts`, `groupModel`/`groupActionState` (`views.test.ts`), `party.test.ts`, `session.test.ts` |
| `InventoryScene`: вкладки «Герои»/«Сюжетный мешок», 2 слота + уникальный, аптечка +15, запрет при полном HP, пометка про бой, пустые слоты | ✅ | `InventoryScene.ts`, `inventoryModel` (`views.test.ts`), `inventory.test.ts` |
| `SaveScreen`: точки сохранения, 3 слота, подтверждение перезаписи, `QuotaExceededError`, автосейв после босса/гибели/перед концом, загрузка с титула/концовок, экспорт/импорт | ✅ | `SaveScene.ts`, `SaveSystem.ts`, `save.test.ts`, `saveTransfer.test.ts`, `adaptiveSave.test.ts`, `TitleScene`/`EndingScene`/`PrototypeEndScene` |
| `BattleScene`: порядок хода, команды, скрытие «Бегства» при `noFlee`, цели/предметы, лог/статусы/урон, победа/поражение/побег, босс | ✅ | `tests/battle/*`, `battleScene.test.ts`, `validate-content` |
| `QTEScene`: 1500/1200, урон 6/10, `Space`/`Enter`, одна попытка, свежее нажатие, неверная клавиша — провал, флаги до QTE, `GroupWipe` без повтора, +50% → 2250/1800 | ✅ | `session.test.ts`, `ui/settings.test.ts`, `adaptiveBranches.test.ts` |
| Гибель и `GroupWipe`: анимация 5–6 кадров, `hero_<id>_corpse.png`, предметы на пол, переключение связки, автосейв, босс по 02 §3.8, `ending_0` | ⚠️ частично | логика/тесты зелёные (`adaptiveBranches.test.ts`, `adaptiveBattle.test.ts`, `ending.test.ts`, `playthrough.test.ts`); анимация/труп/декали — #32 |
| Экран конца прототипа: заголовок, текст, статистика (время, правда X/3 и X/11, записки n/5, живые/погибшие, босс), «В меню»/«Загрузить», не при всех погибших | ✅ | `PrototypeEndScene.ts`, `prototypeEndModel` (`views.test.ts`), `ending.test.ts`, `playthrough.test.ts` |
| Сценарий обучения §6 без обязательных подсказок; подсказки §5 по триггерам, не блокируют/не дублируются/адаптируются; при выключенных подсказках критический маршрут проходим | ✅ | `tests/ui/tutorial.test.ts`, `tutorialSession.test.ts`, `tutorialBattle.test.ts`, `adaptiveFlow.test.ts`, `playthrough.test.ts` |
| Адаптивные ветки §7: гибель каждого из 5, `GroupWipe` на обучении/QTE/боссе, `ending_0`, без обмена, без тепловизора/фотоаппарата/набора, пропуск необязательных документов/галош | ✅ | `adaptiveBranches.test.ts`, `adaptiveFlow.test.ts`, `adaptiveBattle.test.ts`, `adaptiveSave.test.ts`, `playthrough.test.ts` |
| Тексты отказов и микрокопия из §3.3/§4/§5/01, без выдуманных механик/идентификаторов | ✅ | `tests/content/i18n.test.ts`, `tests/content/validate.test.ts`, `validate-content` |
| Доступность §8: клавиатура/мышь/тач, фокус, цвет+текст, вспышки, анимации, QTE +50%, 18+, портретная заглушка не ломает QTE | ⚠️ частично | логика/тесты: `settings.test.ts`, `touchControls.test.ts`, `inputAdapter.test.ts`, `orientation.test.ts`; в #40 добавлена портретная заглушка с паузой вне QTE и скрытием в QTE; клавиатура/мышь/тач в реальном браузере и контраст — ручная проверка, палитра — #31 |

## 4. Ручной чек-лист 03 §9.2 (браузер/устройство)

Эти пункты нельзя проверить без браузера/тач-устройства; в окружении финального прогона не выполнялись, вынесены для ручного прохода:

- [ ] Запуск с пустым `localStorage`: Warning 18+ → титул → «Новая игра» → крыльцо → вестибюль; подсказки движения/взаимодействия, невозврат на крыльцо, перенос обеих связок.
- [ ] Титул: карточки слотов (дата/время, время игры `мм:сс`, состав связки), «Загрузить» с подтверждением и отменой, «Удалить» с подтверждением, «Экспортировать» (скачивание JSON), «Импортировать» (выбор слота 1–3/файла, ошибки, отмена), «Новая игра» при наличии сейва, «Продолжить» только при автосейве, `Esc/X` на всех страницах; раскладка без перекрытия примечания/строк/нижней подсказки и без выхода строк за панель; тач-клики по строкам.
- [ ] Вестибюль: `Tab` туда-обратно, `G` (совет обмена, передача Сони → B, Тимура → A), `P` (карта), `F`/`N` (документы, правда 1, журнал), `I` (ящик/аптечка/инвентарь), `S` (сохранение в слот 1), бой-обучение (атака/молитва/предмет/попытка побега), дверь в коридор.
- [ ] Необязательная гардеробная: сцена 6–8 с/«Далее», зеркало, возможная встреча, возврат.
- [ ] Коридор: QTE провал (−6 HP, без повтора при перезаходе/загрузке), затем успех на новой загрузке; `note_02`; балка; кухня: тепловизор и отдельно простукивание 5 с с отменой и прерыванием встречей; кладовая: ключ, дверь; гостиная: сохранение, `note_03`, `fresco_02` со вспышкой и без фотоаппарата.
- [ ] Столовая: нож, верёвка (0,6 / 0,9 / 4 с по составам), QTE-люстра (успех/провал), бой с боссом (скрытая «Бегство», «Молитва» без эффекта, `seams_open`, лог), победа, галоши, автосейв.
- [ ] Восточный холл: окно 4 с без второй связки и 1,2 с с ней; переключение на вторую связку и её возврат; конец прототипа; статистика; «Загрузить сохранение».
- [ ] Отдельные прогоны: гибель Леры/Глеба/Тимура/Сони/Марка; `GroupWipe` в обучении/`qte_plaster`/`qte_chandelier`/на боссе; все пятеро погибли → `ending_0`; без обмена; без подсказок; тач-режим; +50% QTE, «Уменьшить вспышки/анимации»; портретная ориентация вне QTE и в QTE.
- [ ] Визуальная проверка ×2/×3/×4: нет обрезанных/растянутых панелей, зоны тач-кнопок и чипов ≥44 CSS px, контраст текста на панелях.

## 5. Исправлено в рамках #40

- `TitleScene`: логика вынесена в `TitleController` (`ui/titleController.ts`), раскладка — в `titleLayout` (`ui/titleLayout.ts`): слоты с датой/временем, временем игры `мм:сс` и составом активной связки; «Продолжить» только при автосейве; «Загрузить» с подтверждением `menu.confirm_load`; «Удалить» с подтверждением; экспорт/импорт JSON в слоты 1–3 с миграцией v1→v2; подтверждение новой игры; `Esc/X` и кнопка «Назад» на всех страницах; учёт высоты примечания/интро при раскладке строк в пределах панели.
- `SaveSystem`: `exportSaveText`, `importSaveText`, `deleteSaveSlot`, `saveKeyFor`; коды ошибок импорта `save.import.format/version/write`.
- `saveFiles.ts`: формат даты/времени слота, время игры, состав активной связки, имя файла экспорта, браузерные download/pick helpers.
- `orientation.ts` + `index.html`/`styles.css`/`main.ts`/`BootScene.ts`: портретная заглушка «Поверните устройство горизонтально» (i18n `ui.rotate`), пауза игрового цикла вне QTE, в QTE заглушка скрыта и таймер продолжает идти; `contextmenu` на canvas отключён, `touch-action: none`.
- `UIScene`/`ui/hud.ts`: при HP < 30% рядом с числом HP мигающая иконка `!` (не чаще раза в 1,2 с; при «Уменьшить анимации» статично), число HP остаётся цветом текста.
- Тесты: `tests/systems/saveTransfer.test.ts`, `tests/ui/saveFiles.test.ts`, `tests/ui/orientation.test.ts`, `tests/ui/titleController.test.ts`, `tests/ui/titleLayout.test.ts`, `tests/ui/hud.test.ts`.

## 6. Открытые Issues, влияющие на критерии

- **#28** — тест повторного входа в сцену (не критерий 01 §8 / 03 §9.1).
- **#31** — палитра UI/ассетов (03 §2.3/§9.1, 01 §8 «кровь/раны/гибель в палитре»).
- **#32** — анимация гибели 5–6 кадров, `hero_<id>_corpse.png`, декали крови (03 §9.1, 01 §8).
- **#33** — портреты 48×48 и три выражения (03 §2.4/§9.1).
- **#35** — `PlanSchema`/загрузка `plan.json` (03 §9.1 `MapScreen`: раскладка карты/туман).
- **#41** — шрифты Pixelify Sans/Press Start 2P/PT Serif, 9-slice панелей, целочисленный масштаб ×2/×3/×4, зоны чипов ≥44 CSS px (03 §2.1–§2.3/§8.2/§9.1).
