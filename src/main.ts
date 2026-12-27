import '@fontsource/pt-sans/cyrillic-400.css';
import '@fontsource/pt-sans/cyrillic-700.css';
import '@fontsource/pt-sans/latin-400.css';
import '@fontsource/pt-sans/latin-700.css';
import Phaser from 'phaser';
import { SCREEN_H, SCREEN_W } from './core/constants';
import { RENDER_CONFIG } from './renderConfig';
import { AudioBus } from './ui/audio';
import { mountDebug } from './ui/debugPanel';
import { InputAdapter } from './ui/InputAdapter';
import { mountOrientation } from './ui/orientation';
import { installErrorReporting } from './ui/reportError';
import { mountTouch } from './ui/touchControls';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { DocumentScene } from './scenes/DocumentScene';
import { EndingScene } from './scenes/EndingScene';
import { FinalChoiceScene } from './scenes/FinalChoiceScene';
import { RhythmScene } from './scenes/RhythmScene';
import { ExploreScene } from './scenes/ExploreScene';
import { GroupScene } from './scenes/GroupScene';
import { InventoryScene } from './scenes/InventoryScene';
import { JournalScene } from './scenes/JournalScene';
import { MapScene } from './scenes/MapScene';
import { PauseScene } from './scenes/PauseScene';
import { PrototypeEndScene } from './scenes/PrototypeEndScene';
import { QTEScene } from './scenes/QTEScene';
import { SaveScene } from './scenes/SaveScene';
import { SettingsScene } from './scenes/SettingsScene';
import { TitleScene } from './scenes/TitleScene';
import { UIScene } from './scenes/UIScene';
import { WarningScene } from './scenes/WarningScene';
import './styles.css';

installErrorReporting();

const input = new InputAdapter();
const audio = new AudioBus();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: SCREEN_W,
  height: SCREEN_H,
  backgroundColor: RENDER_CONFIG.backgroundColor,
  pixelArt: RENDER_CONFIG.pixelArt,
  roundPixels: true,
  banner: false,
  render: {
    preserveDrawingBuffer: RENDER_CONFIG.preserveDrawingBuffer,
    antialias: RENDER_CONFIG.antialias,
  },
  audio: { noAudio: true },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    BootScene,
    WarningScene,
    TitleScene,
    ExploreScene,
    UIScene,
    BattleScene,
    QTEScene,
    DocumentScene,
    MapScene,
    JournalScene,
    GroupScene,
    InventoryScene,
    SaveScene,
    PauseScene,
    SettingsScene,
    PrototypeEndScene,
    EndingScene,
    FinalChoiceScene,
    RhythmScene,
  ],
  callbacks: {
    preBoot: (booting) => {
      booting.registry.set('input', input);
      booting.registry.set('audio', audio);
    },
  },
});

mountTouch(input, () => audio.unlock(), game);
mountDebug(game);
mountOrientation(game, input);

game.events.once('ready', () => {
  game.canvas.tabIndex = 0;
  game.canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    game.canvas.focus();
  });
  game.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
});
