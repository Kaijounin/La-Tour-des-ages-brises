// Version de l'application : commit publié et date de construction, et détection d'une version plus récente en ligne.
declare const __BUILD__: string;
declare const __BUILD_DATE__: string;

export const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';
export const BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';

/** « 20 déc. 2026, 13 h 05 » (heure locale du joueur). */
export function dateLabel(iso = BUILD_DATE) {
  if (!iso) return 'développement';
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')}`;
}

/** État connu : null tant que la vérification n'a pas répondu. */
export let latest: { build: string; date: string } | null = null;
export const upToDate = () => !latest || latest.build === BUILD;

/** Texte court pour l'accueil et les paramètres. */
export function versionLine() {
  const st = BUILD === 'dev' ? '' : !latest ? '' : upToDate() ? ' · ✅ à jour' : ' · ⚠️ une version plus récente existe';
  return `Version du ${dateLabel()} (${BUILD})${st}`;
}

const listeners: (() => void)[] = [];
export function onVersionChange(fn: () => void) { listeners.push(fn); }

/** Recharge la page en contournant le cache (le fichier d'accueil peut rester en cache quelques minutes). */
export function updateNow() {
  const u = new URL(location.href);
  u.searchParams.set('v', latest?.build ?? String(Date.now()));
  location.replace(u.toString());
}

/** Demande au site la version publiée (fichier version.json créé à chaque publication). */
export async function checkVersion() {
  if (BUILD === 'dev') return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json() as { build: string; date: string };
    const changed = latest?.build !== j.build;
    latest = j;
    if (changed) { listeners.forEach(f => f()); showBanner(); }
  } catch { /* hors ligne : on réessaiera */ }
}

function showBanner() {
  document.getElementById('updBanner')?.remove();
  if (upToDate()) return;
  const b = document.createElement('div');
  b.id = 'updBanner';
  b.innerHTML = `<span>🔄 Nouvelle version disponible</span><button data-u>Mettre à jour</button><button data-x aria-label="Plus tard">✕</button>`;
  b.querySelector('[data-u]')!.addEventListener('click', updateNow);
  b.querySelector('[data-x]')!.addEventListener('click', () => b.remove());
  document.body.appendChild(b);
}

/** Vérifie au démarrage, toutes les 5 minutes et à chaque retour sur l'onglet. */
export function initVersionCheck() {
  checkVersion();
  setInterval(checkVersion, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });
}
