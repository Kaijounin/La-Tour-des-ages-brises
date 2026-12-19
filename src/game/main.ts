import { BattleScene } from './scenes/Battle';
import { AUTO, Game, Scale, type Types } from 'phaser';

const config: Types.Core.GameConfig = {
  type: AUTO,
  width: 1024,
  height: 768,
  parent: 'game-container',
  backgroundColor: '#0b1418',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
  scene: [BattleScene]
};

const StartGame = (parent: string) => new Game({ ...config, parent });

export default StartGame;
