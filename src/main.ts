import Phaser from 'phaser';
import { ColonyScene, H, W } from './scenes/ColonyScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#1d1a16',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [ColonyScene],
});

if (import.meta.env.DEV) Object.assign(window, { game }); // console handle for manual testing
