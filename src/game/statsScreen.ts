// Écran des statistiques : moyennes, observations, sorts, dégâts subis, dernières parties.
import { analyze, kindName } from '../core';
import { DUNGEONS, ITEMS, SPELLS } from '../data';
import { STAT_CHOICES } from '../data/progression';
import { clearRecords, records } from './save';
import { esc, showScreen } from './ui';

const spName = (k: string) => (SPELLS[k] ? `${SPELLS[k].icon ?? '•'} ${SPELLS[k].name}` : k);
const fr = (n: number) => n.toLocaleString('fr-FR');
let clrArm = 0;

export function showStats(onBack: () => void) {
  const games = records();
  let body = '';
  if (!games.length) body = '<p class="sub">Aucune partie enregistrée pour l\'instant. Jouez une expédition : tout est enregistré automatiquement sur cet appareil.</p>';
  else {
    const A = analyze(games);
    const bar = (label: string, v: number, tot: number, txt: string, red = false) => `<div class="st-bar"><span>${label}</span><i><b style="width:${v / tot * 100}%${red ? ';background:linear-gradient(90deg,#b8281c,#ff6a5a)' : ''}"></b></i><em>${txt}</em></div>`;
    const tot = Object.values(A.spells).reduce((a, b) => a + b, 0) || 1, tb = Object.values(A.takenBy).reduce((a, b) => a + b, 0) || 1;
    const spells = Object.entries(A.spells).sort((a, b) => b[1] - a[1]).map(([k, v]) => bar(spName(k), v, tot, `${Math.round(v / tot * 100)} %`)).join('');
    const taken = Object.entries(A.takenBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => bar(kindName(k), v, tb, String(v), true)).join('');
    const combos = Object.entries(A.combos).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `<div class="st-bar"><span style="flex:1;width:auto">${k === '(aucun sort)' ? '🚶 Déplacement seul, aucun sort' : k.split('+').map(x => SPELLS[x]?.icon ?? x).join(' + ')}</span><em>${Math.round(v / A.nT * 100)} %</em></div>`).join('');
    const crafts = Object.entries(A.crafts).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const it = ITEMS.find(x => x.id === k); return `${it ? `${it.i} ${it.n}` : spName(k)} ×${v}`; }).join(' · ');
    const used = Object.entries(A.usedItems).map(([k, v]) => `${spName(k)} ×${v}`).join(' · ');
    const picks = Object.entries(A.picks).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const st = STAT_CHOICES.find(x => x.id === k); return `${st ? `${st.icon} ${st.n}` : spName(k)} ×${v}`; }).join(' · ');
    const res = (g: typeof games[0]) => (g.result === 'victoire' ? '🏆 Victoire' : g.result === 'abandon' ? 'Abandon' : g.victory ? '🏆 puis défaite (sans fin)' : 'Défaite');
    const list = games.slice(-8).reverse().map(g => `<tr><td>${new Date(g.date).toLocaleDateString('fr-FR')} ${new Date(g.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</td><td>${DUNGEONS[g.dungeon]?.icon ?? ''} salle ${g.wave}</td><td>${fr(g.score || 0)}</td><td>${res(g)}</td></tr>`).join('');
    body = `<div class="st-grid">
      <div><b>${A.nG}</b>parties</div><div><b>${fr(A.best)}</b>meilleur score</div>
      <div><b>${A.wave.toFixed(1)}</b>salle moyenne${A.nAb ? `<br><small>${A.nAb} abandon${A.nAb > 1 ? 's' : ''}</small>` : ''}</div><div><b>${A.turnsPerWave.toFixed(1)}</b>tours par salle</div>
      <div><b>${A.used.toFixed(1)} / ${A.en.toFixed(1)}</b>⚡ dépensés par tour</div><div><b>${A.casts.toFixed(1)}</b>sorts par tour</div>
      <div><b>${A.moves.toFixed(1)}</b>cases par tour</div><div><b>${A.dmg.toFixed(0)}</b>dégâts par tour</div></div>
      ${A.obs.length ? `<h3>Observations</h3><ul class="st-obs">${A.obs.map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
      <h3>Sorts utilisés</h3>${spells || '<p class="sub">Aucun sort lancé.</p>'}
      <h3>Tours les plus fréquents</h3>${combos}
      <h3>Dégâts subis par ennemi</h3>${taken || '<p class="sub">Aucun dégât subi.</p>'}
      ${crafts ? `<h3>Fabrication</h3><p class="sub" style="text-align:left">${crafts}</p>` : ''}
      ${used ? `<h3>Consommables utilisés</h3><p class="sub" style="text-align:left">${used}</p>` : ''}
      ${picks ? `<h3>Choix de niveau</h3><p class="sub" style="text-align:left">${picks}</p>` : ''}
      <h3>Dernières parties</h3><table class="st-list">${list}</table>`;
  }
  showScreen(`<h1>📊 Statistiques</h1><div class="list" style="max-width:720px">${body}</div>
    <div class="row"><button class="btn" data-default data-back data-act="back">↩ Retour</button>${games.length ? `<button class="btn alt" data-act="copy">📋 Copier les données</button><button class="btn alt" data-act="dl">💾 Télécharger</button><button class="btn alt" data-act="clr">${Date.now() - clrArm < 3000 ? '⚠️ Cliquez encore pour confirmer' : '🗑️ Effacer'}</button>` : ''}</div>`,
  async (act, el) => {
    if (act === 'back') { onBack(); return; }
    const txt = JSON.stringify(records());
    if (act === 'copy') { let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch { /* refusé */ } el.textContent = ok ? '✅ Copié !' : '❌ Copie impossible, utilisez Télécharger'; return; }
    if (act === 'dl') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(records(), null, 1)], { type: 'application/json' })); a.download = 'la-tour-parties.json'; document.body.appendChild(a); a.click(); a.remove(); return; }
    if (act === 'clr') { if (Date.now() - clrArm < 3000) { clearRecords(); clrArm = 0; } else clrArm = Date.now(); showStats(onBack); }
  });
}
