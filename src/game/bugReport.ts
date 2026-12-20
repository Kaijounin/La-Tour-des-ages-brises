// Rapports de bug des testeurs.
// On collecte automatiquement : erreurs JavaScript, derniers événements (fil d'Ariane), appareil,
// version du jeu, et l'état de la partie fourni par la scène en cours (graine + actions jouées,
// ce qui permet de rejouer exactement la partie pour reproduire le bug).
import { esc, hideScreen, showScreen } from './ui';

declare const __BUILD__: string;
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';
const REPO = 'Kaijounin/La-Tour-des-ages-brises';

const errors: string[] = [];
const crumbs: string[] = [];
let contextProvider: (() => unknown) | null = null;
let backHandler: () => void = () => hideScreen();
const t0 = Date.now();
const stamp = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const push = (arr: string[], s: string, max: number) => { arr.push(s); if (arr.length > max) arr.shift(); };

/** Note un événement dans le fil d'Ariane (écran ouvert, action jouée…). */
export function crumb(s: string) { push(crumbs, `${stamp()} ${s}`, 80); }

/** La scène en cours indique ce qui décrit la partie (null : rien). */
export function setReportContext(fn: (() => unknown) | null, back?: () => void) { contextProvider = fn; backHandler = back ?? (() => hideScreen()); }

/** Bouton 🐞 toujours visible en haut à droite. */
export function initBugButton() {
  const b = document.createElement('button');
  b.id = 'bugBtn'; b.title = 'Signaler un problème'; b.textContent = '🐞';
  b.addEventListener('click', () => { crumb('ouverture du rapport'); openBugReport(() => backHandler()); });
  document.body.appendChild(b);
}

/** À appeler une fois au démarrage : capture les erreurs. */
export function initBugCapture() {
  window.addEventListener('error', e => push(errors, `${stamp()} ${e.message} @ ${e.filename?.split('/').pop()}:${e.lineno}:${e.colno}`, 30));
  window.addEventListener('unhandledrejection', e => push(errors, `${stamp()} promesse : ${String((e.reason as Error)?.stack ?? e.reason).slice(0, 500)}`, 30));
  const orig = console.error.bind(console);
  console.error = (...a: unknown[]) => { push(errors, `${stamp()} console : ${a.map(x => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ').slice(0, 500)}`, 30); orig(...a); };
}

export interface BugReport {
  v: 1; date: string; build: string; category: string; text: string;
  device: { ua: string; screen: string; viewport: string; dpr: number; touch: boolean; lang: string };
  errors: string[]; crumbs: string[]; game?: unknown;
}

function buildReport(category: string, text: string, withGame: boolean): BugReport {
  let game: unknown;
  if (withGame && contextProvider) { try { game = contextProvider(); } catch (e) { game = { erreur: String(e) }; } }
  return {
    v: 1, date: new Date().toISOString(), build: BUILD, category, text,
    device: {
      ua: navigator.userAgent, screen: `${screen.width}x${screen.height}`, viewport: `${innerWidth}x${innerHeight}`,
      dpr: devicePixelRatio, touch: matchMedia('(pointer: coarse)').matches, lang: navigator.language
    },
    errors: errors.slice(), crumbs: crumbs.slice(), game
  };
}

const CATS: [string, string][] = [['bug', '🐞 Bug'], ['affichage', '🖼️ Affichage'], ['equilibrage', '⚖️ Équilibrage'], ['idee', '💡 Idée']];

/** Texte lisible du rapport, avec les données complètes à la fin (pour l'analyse). */
export function reportText(r: BugReport) {
  const cat = CATS.find(c => c[0] === r.category)?.[1] ?? r.category;
  return `## ${cat}\n\n${r.text || '(pas de description)'}\n\n- Version : ${r.build}\n- Appareil : ${r.device.viewport} (écran ${r.device.screen}, ${r.device.touch ? 'tactile' : 'souris'})\n- Erreurs : ${r.errors.length}\n\n<details><summary>Données techniques</summary>\n\n\`\`\`json\n${JSON.stringify(r)}\n\`\`\`\n</details>\n`;
}

/** Envoi : réglé par `setReportSender` (sinon, copier / partager / télécharger seulement). */
let sender: ((r: BugReport) => Promise<boolean>) | null = null;
export function setReportSender(fn: typeof sender) { sender = fn; }

/** Ouvre le formulaire. `back` : que faire en le fermant. */
export function openBugReport(back: () => void) {
  let cat = 'bug', withGame = true, text = '';
  const draw = (msg = '') => {
    showScreen(`<h1>🐞 Signaler un problème</h1><p class="sub">Décrivez ce qui s'est passé et ce que vous attendiez. L'appareil, la version et l'état de la partie sont joints automatiquement.</p>
      <div class="tabs">${CATS.map(([k, n]) => `<button data-act="c:${k}" class="${cat === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <textarea id="bugText" class="name" rows="5" style="width:100%;max-width:560px;text-align:left;font-size:15px" placeholder="Ex. : en salle 4, après avoir lancé Séisme, le Bouftor est resté sur place et le jeu ne répondait plus.">${esc(text)}</textarea>
      <div class="toggle${withGame ? ' on' : ''}" data-act="g" style="max-width:560px;margin:10px auto"><span><b>Joindre l'état de la partie</b><br><small style="opacity:.75">Permet de rejouer exactement la partie pour reproduire le bug.</small></span><span class="sw"></span></div>
      ${msg ? `<p class="sub"><b>${msg}</b></p>` : ''}
      <div class="row">${sender ? '<button class="btn" data-default data-act="send">📨 Envoyer</button>' : ''}<button class="btn ${sender ? 'alt' : ''}" data-act="copy">📋 Copier</button>${'share' in navigator ? '<button class="btn alt" data-act="share">📤 Partager</button>' : ''}<button class="btn alt" data-act="dl">💾 Télécharger</button><button class="btn alt" data-act="gh">🐙 Ticket GitHub</button><button class="btn alt" data-back data-act="back">↩ Retour</button></div>`,
    async (act, el) => {
      const ta = document.getElementById('bugText') as HTMLTextAreaElement | null;
      if (ta) text = ta.value;
      if (act.startsWith('c:')) { cat = act.slice(2); draw(); return; }
      if (act === 'g') { withGame = !withGame; draw(); return; }
      if (act === 'back') { hideScreen(); back(); return; }
      const r = buildReport(cat, text.trim(), withGame), body = reportText(r);
      if (act === 'send' && sender) { el.textContent = '⏳ Envoi…'; const ok = await sender(r).catch(() => false); if (ok) { text = ''; draw('✅ Merci ! Le rapport est envoyé.'); } else draw('❌ Envoi impossible. Utilisez Copier ou Partager.'); return; }
      if (act === 'copy') { let ok = false; try { await navigator.clipboard.writeText(body); ok = true; } catch { /* refusé */ } draw(ok ? '✅ Copié : collez-le dans un message.' : '❌ Copie refusée : utilisez Télécharger.'); return; }
      if (act === 'share') { try { await navigator.share({ title: 'La Tour des Âges brisés : rapport de bug', text: body }); } catch { /* annulé */ } return; }
      if (act === 'gh') { window.open(githubIssueUrl(r), '_blank', 'noopener'); return; }
      if (act === 'dl') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' })); a.download = `rapport-${r.date.slice(0, 19).replace(/[:T]/g, '-')}.json`; document.body.appendChild(a); a.click(); a.remove(); }
    });
    const ta = document.getElementById('bugText') as HTMLTextAreaElement;
    ta.addEventListener('keydown', e => e.stopPropagation());
  };
  draw();
}

/** Lien de ticket GitHub prérempli (pour qui a un compte GitHub). */
export function githubIssueUrl(r: BugReport) {
  const body = reportText(r).slice(0, 6000);
  return `https://github.com/${REPO}/issues/new?labels=${encodeURIComponent('rapport testeur')}&title=${encodeURIComponent(`[${r.category}] ${r.text.slice(0, 60) || 'Rapport de testeur'}`)}&body=${encodeURIComponent(body)}`;
}
