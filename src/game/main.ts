import { ExpeditionScene } from './scenes/Expedition';
import { TitleScene } from './scenes/Title';
import { WorldScene } from './scenes/World';
import { AscentScene } from './scenes/Ascent';
import { AUTO, Game, Scale, type Types } from 'phaser';

const config: Types.Core.GameConfig = {
  type: AUTO,
  width: 1024,
  height: 768,
  parent: 'game-container',
  backgroundColor: '#0b1418',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
  scene: [TitleScene, WorldScene, ExpeditionScene, AscentScene]
};

const StartGame = (parent: string) => new Game({ ...config, parent });

export default StartGame;
