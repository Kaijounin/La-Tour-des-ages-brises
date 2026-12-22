// polices embarquées : Cinzel pour les titres, Alegreya Sans pour le texte
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-800.css';
import StartGame from './game/main';
import { initFullscreenButton, setScreenListener } from './game/ui';
import { crumb, initBugButton, initBugCapture, setReportSender } from './game/bugReport';
import { REPORT_URL } from './game/reportConfig';
import { initVersionCheck } from './game/version';
import { setProjection } from './game/iso';
import { loadPrivateManifest } from './game/sprites';
import { settings } from './game/save';
import { checkWorld, setWorldData, type WorldData } from './core';

/** Carte d'essai envoyée par l'éditeur (editeur.html), gardée dans ce navigateur seulement. */
function loadTestMap() {
    const q = new URLSearchParams(location.search);
    if (q.get('carte') === 'officielle') { localStorage.removeItem('tour_map1'); history.replaceState(null, '', location.pathname); return; }
    try {
        const raw = localStorage.getItem('tour_map1'); if (!raw) return;
        const d = JSON.parse(raw) as WorldData;
        if (!checkWorld(d).some(p => p.level === 'bloquant')) setWorldData(d);
    } catch { /* carte illisible : on garde l'officielle */ }
}

document.addEventListener('DOMContentLoaded', () => {

    initBugCapture();
    // envoi direct vers la feuille Google (réponse illisible depuis le navigateur : on considère l'envoi réussi s'il part)
    if (REPORT_URL) setReportSender(async r => { await fetch(REPORT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(r) }); return true; });
    setScreenListener(t => crumb(`écran : ${t}`));
    setProjection(settings.view);
    loadTestMap();
    // images privées éventuelles, puis lancement (sans attendre plus d'une seconde)
    Promise.race([loadPrivateManifest(), new Promise(r => setTimeout(r, 1000))]).then(() => StartGame('game-container'));
    initFullscreenButton();
    initBugButton();
    initVersionCheck();

});