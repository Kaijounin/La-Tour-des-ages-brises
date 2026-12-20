import { ExpeditionScene } from './scenes/Expedition';
import { TitleScene } from './scenes/Title';
import { WorldScene } from './scenes/World';
import { AscentScene } from './scenes/Ascent';
import { AUTO, Game, Scale, type Types } from 'phaser';

const config: Types.Core.GameConfig = {
  type: AUTO,
  // le jeu occupe tout l'écran, quelle que soit sa taille (téléphone, tablette, ordinateur)
  width: window.innerWidth,
  height: window.innerHeight,
  parent: 'game-container',
  // canvas transparent : le fond d'ambiance (src/game/ambiance.ts) est dessiné dessous
  transparent: true,
  scale: { mode: Scale.RESIZE },
  scene: [TitleScene, WorldScene, ExpeditionScene, AscentScene]
};

const StartGame = (parent: string) => new Game({ ...config, parent });

export default StartGame;
