import StartGame from './game/main';
import { initFullscreenButton, setScreenListener } from './game/ui';
import { crumb, initBugButton, initBugCapture } from './game/bugReport';

document.addEventListener('DOMContentLoaded', () => {

    initBugCapture();
    setScreenListener(t => crumb(`écran : ${t}`));
    StartGame('game-container');
    initFullscreenButton();
    initBugButton();

});