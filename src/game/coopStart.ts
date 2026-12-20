// Lancement d'une partie en coopération depuis l'accueil, le Pigeonnier ou un portail.
import type { Scene } from 'phaser';
import * as C from '../core';
import { localCoop, onlineCoop, type CoopStart } from './coopScreens';
import { net } from './net';
import { profile, saveProfile } from './save';
import { hideScreen } from './ui';

/**
 * Ouvre la préparation (locale ou en ligne). Avec une aventure en cours, chacun emporte
 * jusqu'à 3 de chaque consommable de son coffre ; sinon, une potion offerte.
 */
export function startCoop(scene: Scene, online: boolean, back: () => void, dungeon?: string) {
  const p = profile(), bag = p.started ? C.defaultBag(p) : { potion: 1 };
  const go = (d: CoopStart) => {
    // on retire du coffre ce que l'on emporte
    const mine = d.coop.bags[online ? net.localPid : 0];
    if (p.started && mine) { C.packBag(p, mine); saveProfile(p); }
    hideScreen();
    scene.scene.start('Expedition', { dungeon: d.dungeon, coop: d.coop });
  };
  (online ? onlineCoop : localCoop)({ dungeon, bag, back, go });
}
