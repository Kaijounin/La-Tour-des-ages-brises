// Ambiance de fond, derrière le plateau : ciel en dégradé, brume qui dérive, particules (lucioles, spores, éclats)
// et un assombrissement des bords. Tout est en HTML/CSS sous le canvas, qui est transparent.
import type { DungeonTheme } from '../data/types';
import { settings } from './save';

export type AmbKind = 'titre' | 'foret' | 'marais' | 'neon';

let current = '';

function layer(id: string, before: HTMLElement | null) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.setAttribute('aria-hidden', 'true');
    document.getElementById('app')!.insertBefore(el, before);
  }
  return el;
}

/** Choisit le genre d'ambiance d'un thème de donjon. */
export function kindOf(th: DungeonTheme): AmbKind {
  return th.tree === 'neon' ? 'neon' : th.tree === 'dead' || th.tree === 'cave' ? 'marais' : 'foret';
}

/** Installe l'ambiance d'un lieu. Les couleurs viennent du thème (ciel en 3 tons et couleur des particules). */
export function setAmbiance(kind: AmbKind, th?: DungeonTheme) {
  const bg = th?.bg ?? ['#2a1d3a', '#110c1e', '#040308'];
  const fly = th?.fly ?? '255,190,120';
  const key = `${kind}|${bg.join()}|${fly}`;
  const game = document.getElementById('game-container');
  const amb = layer('amb', game);
  layer('vig', document.getElementById('hud'));
  if (key === current) return;
  current = key;
  const st = amb.style;
  st.setProperty('--bg0', bg[0]); st.setProperty('--bg1', bg[1]); st.setProperty('--bg2', bg[2]); st.setProperty('--fly', fly);
  amb.className = `amb-${kind}`;
  document.body.dataset.amb = kind;
  // particules : positions et rythmes tirés au hasard, animées en CSS
  const phone = window.matchMedia('(pointer: coarse)').matches;
  const n = Math.round((kind === 'titre' ? 26 : kind === 'neon' ? 30 : 24) * (phone ? 0.6 : 1));
  let parts = '';
  for (let i = 0; i < n; i++) {
    const r = (a: number, b: number) => (a + Math.random() * (b - a)).toFixed(2);
    parts += `<i style="left:${r(0, 100)}%;top:${r(kind === 'titre' ? 30 : 0, 100)}%;--s:${r(2, kind === 'neon' ? 5 : 4.5)}px;--d:${r(7, 16)}s;--w:${r(2.5, 6)}s;--dl:-${r(0, 16)}s;--dx:${r(-40, 40)}px"></i>`;
  }
  watchFps();
  amb.innerHTML = `<div class="sky"></div>${kind === 'titre' ? '<div class="halo"></div><div class="moon"></div>' + TOWER : ''}<div class="fog f1"></div><div class="fog f2"></div><div class="parts">${parts}</div>`;
}

/** Silhouette de la tour brisée pour l'accueil (dessin original, en SVG). */
const TOWER = `<svg class="tower" viewBox="0 0 200 400" preserveAspectRatio="xMidYMax meet">
  <defs><linearGradient id="tw" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4a3566"/><stop offset=".6" stop-color="#1e1430"/><stop offset="1" stop-color="#08050e"/></linearGradient></defs>
  <g fill="url(#tw)">
    <path d="M62 400 L70 170 L64 160 L76 150 L82 168 L90 140 L96 158 L104 128 L112 150 L118 138 L126 162 L132 150 L138 172 L146 400 Z"/>
    <rect x="58" y="300" width="94" height="10" rx="2"/><rect x="62" y="230" width="84" height="8" rx="2"/>
    <path d="M86 96 L100 84 L114 98 L108 112 L92 110 Z" class="frag a"/>
    <path d="M120 60 L132 56 L136 70 L124 74 Z" class="frag b"/>
    <path d="M70 52 L80 46 L84 58 L74 62 Z" class="frag c"/>
    <path d="M100 24 L108 20 L111 30 L102 33 Z" class="frag d"/>
  </g>
  <g fill="#ffcf7a"><rect x="98" y="196" width="6" height="11" rx="3" class="win"/><rect x="88" y="262" width="5" height="9" rx="2.5" class="win w2"/><rect x="114" y="320" width="5" height="9" rx="2.5" class="win"/></g>
</svg>`;

// ---------- appareils lents : on coupe les animations d'ambiance ----------
let slow = false;

/** Applique le réglage « Effets d'ambiance » (Oui / Non / Auto selon la fluidité mesurée). */
export function applyFx() {
  const off = settings.fx === 'off' || (settings.fx === 'auto' && slow);
  document.body.classList.toggle('lowfx', off);
}

/** Mesure la fluidité quelques secondes après chaque changement de lieu ; si elle est mauvaise, mode léger. */
export function watchFps() {
  if (settings.fx !== 'auto' || slow) return applyFx();
  let n = 0, t0 = 0, bad = 0;
  const step = (t: number) => {
    if (!t0) t0 = t;
    n++;
    if (t - t0 >= 1500) {
      const fps = (n * 1000) / (t - t0);
      if (fps < 40) bad++;
      if (bad >= 2) { slow = true; applyFx(); return; }
      if (fps >= 50) return;            // assez fluide : on arrête de mesurer
      n = 0; t0 = t;
    }
    if (document.visibilityState === 'visible') requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  applyFx();
}
