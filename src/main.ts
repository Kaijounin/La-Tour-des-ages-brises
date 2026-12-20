import StartGame from './game/main';
import { initFullscreenButton } from './game/ui';

document.addEventListener('DOMContentLoaded', () => {

    StartGame('game-container');
    initFullscreenButton();

});