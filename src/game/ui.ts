// Petite couche d'interface HTML au-dessus du canvas Phaser (écrans entre les combats).
// Le contenu reçu est toujours du texte du jeu ou échappé : aucune donnée extérieure.

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const root = () => document.getElementById('ui')!;

/** Affiche un écran ; `bind` reçoit l'élément pour brancher les clics (data-act). */
export function showScreen(html: string, onAct: (act: string, el: HTMLElement) => void) {
  const r = root();
  // un ✕ toujours accessible en haut à droite, qui fait la même chose que le bouton de sortie du bas
  const close = /data-back/.test(html) ? '<button class="xclose" data-x aria-label="Fermer" title="Fermer (Échap)">✕</button>' : '';
  // même écran redessiné (un interrupteur des paramètres, un onglet…) : on garde la position de défilement
  const old = r.querySelector<HTMLElement>('.screen'), oldTitle = r.querySelector('h1')?.textContent ?? null;
  const keep = old ? old.scrollTop : 0;
  r.innerHTML = `<div class="screen">${close}<div class="panel">${html}</div></div>`;
  if (keep && oldTitle !== null && r.querySelector('h1')?.textContent === oldTitle) r.querySelector<HTMLElement>('.screen')!.scrollTop = keep;
  r.querySelector<HTMLElement>('[data-x]')?.addEventListener('click', ev => { ev.stopPropagation(); r.querySelector<HTMLElement>('.panel [data-back]')?.click(); });
  onScreen?.(r.querySelector('h1')?.textContent ?? '');
  r.querySelectorAll<HTMLElement>('[data-act]').forEach(el => el.addEventListener('click', ev => {
    ev.stopPropagation();
    if ((el as HTMLButtonElement).disabled) return;
    onAct(el.dataset.act!, el);
  }));
}

/** Écouteur des écrans ouverts (fil d'Ariane des rapports de bug). */
let onScreen: ((title: string) => void) | null = null;
export function setScreenListener(fn: (title: string) => void) { onScreen = fn; }

export function hideScreen() { root().innerHTML = ''; }
export const screenOpen = () => !!root().firstElementChild;

/**
 * La voix : texte ligne par ligne (clic ou Entrée pour avancer, « passer » pour tout sauter).
 * `glitchAt` : à partir de cette ligne, l'écran se brouille (changement brutal d'époque).
 */
export function playVoice(lines: string[], done: () => void, opts: { glitchAt?: number } = {}) {
  let i = 0;
  const show = () => {
    if (i >= lines.length) { root().classList.remove('glitch'); done(); return; }
    const shown = lines.slice(Math.max(0, i - 2), i + 1);
    const gl = opts.glitchAt != null && i >= opts.glitchAt;
    showScreen(`<div class="voice${gl ? ' gl' : ''}" data-act="next" data-default>${shown.map((l, j) => `<p class="${j < shown.length - 1 ? 'old' : ''}">${esc(l)}</p>`).join('')}</div><p class="sub">Cliquez pour continuer · <span data-act="skip" style="text-decoration:underline;cursor:pointer">passer</span></p>`,
      act => { if (act === 'skip') i = lines.length; else i++; show(); });
    if (opts.glitchAt != null && i === opts.glitchAt) { root().classList.add('glitch'); setTimeout(() => root().classList.remove('glitch'), 1400); }
  };
  show();
}

/** Bouton plein écran (si le navigateur le permet) ; sur téléphone, passe aussi à l'horizontale. */
export function initFullscreenButton() {
  const d = document as Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element };
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  if (!(d.fullscreenEnabled || d.webkitFullscreenEnabled)) return;
  const b = document.createElement('button');
  b.id = 'fsBtn'; b.title = 'Plein écran'; b.textContent = '⛶';
  b.addEventListener('click', async () => {
    try {
      if (d.fullscreenElement || d.webkitFullscreenElement) { await document.exitFullscreen(); return; }
      await (el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.());
      // pas de verrouillage d'orientation : le jeu se joue en portrait comme en paysage
    } catch { /* refusé par le navigateur */ }
  });
  document.body.appendChild(b);
}

/** Bouton de menu en haut à droite (⏸ en combat, ☰ dans le monde) ; null le retire. */
export function setMenuButton(label: string | null, title = '', onClick?: () => void) {
  let b = document.getElementById('menuBtn') as HTMLButtonElement | null;
  if (!label) { b?.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'menuBtn'; document.body.appendChild(b); }
  b.textContent = label; b.title = title;
  b.onclick = () => onClick?.();
}
