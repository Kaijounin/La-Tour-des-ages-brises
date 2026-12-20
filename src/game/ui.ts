// Petite couche d'interface HTML au-dessus du canvas Phaser (écrans entre les combats).
// Le contenu reçu est toujours du texte du jeu ou échappé : aucune donnée extérieure.

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const root = () => document.getElementById('ui')!;

/** Affiche un écran ; `bind` reçoit l'élément pour brancher les clics (data-act). */
export function showScreen(html: string, onAct: (act: string, el: HTMLElement) => void) {
  const r = root();
  r.innerHTML = `<div class="screen"><div class="panel">${html}</div></div>`;
  r.querySelectorAll<HTMLElement>('[data-act]').forEach(el => el.addEventListener('click', ev => {
    ev.stopPropagation();
    if ((el as HTMLButtonElement).disabled) return;
    onAct(el.dataset.act!, el);
  }));
}

export function hideScreen() { root().innerHTML = ''; }
export const screenOpen = () => !!root().firstElementChild;
