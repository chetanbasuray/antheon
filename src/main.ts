import Phaser from 'phaser';
import { initFirebase } from './ai/firebase';
import { startGame } from './game';
import { ColonyScene, H, W } from './scenes/ColonyScene';
import { Sound } from './sound';
import { Hud } from './ui/hud';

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

const TEXT_EN = [{ type: 'text', languages: ['en'] }];
const INPUTS = [...TEXT_EN, { type: 'image' }];
const hud = new Hud(document.body);
const sound = new Sound();
hud.setMuted(sound.muted);
hud.onMute(() => { sound.toggle(); hud.setMuted(sound.muted); });

async function checkDevice(): Promise<void> {
  const lm = (globalThis as { LanguageModel?: { availability(o: object): Promise<string> } }).LanguageModel;
  const a = lm ? await lm.availability({ expectedInputs: INPUTS, expectedOutputs: TEXT_EN }).catch(() => 'unavailable') : 'unavailable';
  hud.setChip(a === 'available' ? 'ready' : a === 'downloadable' ? 'downloadable' : a === 'downloading' ? 'downloading' : 'unavailable');
}
void checkDevice();

hud.onStart(() => {
  sound.start();
  const models = initFirebase();
  // must start inside the click (user gesture); the game doesn't wait: until it's ready the priest answers from the cloud
  models.priestModel.initializeDeviceModel(p => hud.setChip('downloading', p))
    .then(checkDevice, () => hud.setChip('unavailable'));
  startGame(game.scene.getScene('colony') as ColonyScene, models, hud, sound);
});
