import '@fontsource/pt-sans/cyrillic-400.css';
import '@fontsource/pt-sans/cyrillic-700.css';
import '@fontsource/pt-sans/latin-400.css';
import '@fontsource/pt-sans/latin-700.css';
import Phaser from 'phaser';
import { AudioBus } from './ui/audio';
import { mountDebug } from './ui/debugPanel';
import { InputAdapter } from './ui/InputAdapter';
import { mountTouch } from './ui/touchControls';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { DocumentScene } from './scenes/DocumentScene';
import { EndingScene } from './scenes/EndingScene';
import { ExploreScene } from './scenes/ExploreScene';
import { QTEScene } from './scenes/QTEScene';
import { TitleScene } from './scenes/TitleScene';
import { UIScene } from './scenes/UIScene';
import './styles.css';

const input = new InputAdapter();
const audio = new AudioBus();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: 480,
  height: 320,
  backgroundColor: '#100c0a',
  pixelArt: true,
  banner: false,
  render: { preserveDrawingBuffer: true, antialias: false },
  audio: { noAudio: true },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, TitleScene, ExploreScene, UIScene, BattleScene, QTEScene, DocumentScene, EndingScene],
  callbacks: {
    preBoot: (booting) => {
      booting.registry.set('input', input);
      booting.registry.set('audio', audio);
    },
  },
});

mountTouch(input, () => audio.unlock(), game);
mountDebug(game);

game.events.once('ready', () => {
  game.canvas.tabIndex = 0;
  game.canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    game.canvas.focus();
  });
});
