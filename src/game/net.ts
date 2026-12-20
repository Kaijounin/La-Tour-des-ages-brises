// Coop en ligne (PeerJS / WebRTC), comme dans le prototype.
// L'hôte fait autorité : il valide chaque action (les siennes et celles de l'invité), lui donne
// un numéro d'ordre et la diffuse. Les deux ordinateurs rejouent les mêmes actions dans le même
// ordre avec la même graine de hasard : la partie est identique des deux côtés (empreinte vérifiée).
import Peer, { type DataConnection, type PeerOptions } from 'peerjs';

export type NetRole = 'off' | 'host' | 'guest';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type NetMsg = { t: string; [k: string]: any };

const PREFIX = 'la-tour-v1-';

/** Serveur de mise en relation : celui de PeerJS, ou un autre via ?peerhost=…&peerport=…&peerpath=…&peersecure=1 */
function peerOptions(): PeerOptions {
  const q = new URLSearchParams(location.search), o: PeerOptions = { debug: 0 };
  if (q.get('peerhost')) { o.host = q.get('peerhost')!; o.port = +(q.get('peerport') || 9000); o.path = q.get('peerpath') || '/'; o.secure = q.get('peersecure') === '1'; }
  return o;
}
const genCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 4; i++) c += A[(Math.random() * A.length) | 0]; return c; };
const ERRORS: Record<string, string> = {
  'peer-unavailable': 'Aucune partie ne correspond à ce code.', network: 'Problème de réseau.', 'server-error': 'Le serveur de mise en relation est injoignable.',
  'browser-incompatible': 'Ce navigateur ne gère pas WebRTC.', 'socket-error': 'Connexion au serveur de mise en relation impossible.', 'unavailable-id': 'Code déjà utilisé.'
};

class Net {
  role: NetRole = 'off';
  code = '';
  localPid = 0;
  peerGone = false;
  desync = false;
  status = '';
  /** Messages arrivés entre le lancement et l'ouverture de la partie. */
  pending: NetMsg[] = [];
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private lastRx = 0; private lastPing = 0; private timer = 0;
  /** Messages reçus (hors ping) : branché par l'écran en cours (salon, puis partie). */
  onMsg: (m: NetMsg) => void = () => {};
  /** Changement d'état (connexion, statut, déconnexion). */
  onChange: () => void = () => {};
  /** L'autre joueur est parti. */
  onGone: () => void = () => {};

  get on() { return this.role !== 'off'; }
  get connected() { return !!this.conn?.open && !this.peerGone; }

  private setStatus(s: string) { this.status = s; this.onChange(); }

  host() {
    this.reset(); this.role = 'host'; this.localPid = 0; this.code = genCode();
    this.setStatus('Connexion au serveur de mise en relation…');
    const p = this.peer = new Peer(PREFIX + this.code, peerOptions());
    p.on('open', () => this.setStatus('⏳ En attente de votre ami… Donnez-lui ce code.'));
    p.on('connection', c => {
      if (this.conn?.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      this.wire(c);
    });
    p.on('error', e => { if (e.type === 'unavailable-id') { this.host(); return; } this.setStatus(`❌ ${ERRORS[e.type] ?? e.message ?? 'erreur'}`); });
    this.startTick();
  }

  join(code: string) {
    code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 4) return false;
    this.reset(); this.role = 'guest'; this.localPid = 1; this.code = code;
    this.setStatus(`Connexion à la partie <b>${code}</b>…`);
    const p = this.peer = new Peer(peerOptions());
    p.on('open', () => this.wire(p.connect(PREFIX + code, { reliable: true })));
    p.on('error', e => this.setStatus(`❌ ${ERRORS[e.type] ?? e.message ?? 'erreur'}`));
    setTimeout(() => { if (this.role === 'guest' && !this.conn?.open) this.setStatus('❌ Pas de réponse. Vérifiez le code, et que l\'hôte a bien cliqué « Héberger ».'); }, 15000);
    this.startTick();
    return true;
  }

  private wire(c: DataConnection) {
    this.conn = c;
    c.on('open', () => {
      this.lastRx = Date.now(); this.peerGone = false;
      this.setStatus(this.role === 'host' ? '✅ <b>Joueur 2 connecté !</b> Répartissez les héros, choisissez le donjon, puis lancez.' : `✅ Connecté à la partie <b>${this.code}</b>. L'hôte prépare la partie…`);
    });
    c.on('data', d => {
      this.lastRx = Date.now();
      const m = d as NetMsg;
      if (!m || !m.t || m.t === 'ping') return;
      if (m.t === 'full') { this.setStatus('❌ Cette partie est déjà complète.'); return; }
      if (m.t === 'bye') { this.gone(); return; }
      this.onMsg(m);
    });
    c.on('close', () => this.gone());
    c.on('error', () => this.gone());
  }

  private gone() {
    if (this.role === 'off' || this.peerGone) return;
    this.peerGone = true;
    if (this.role === 'host') { this.conn = null; this.setStatus('⚠️ Votre ami s\'est déconnecté.'); }
    else this.setStatus('❌ L\'hôte a fermé la partie.');
    this.onGone();
  }

  /** Présence : un message toutes les 2 s ; 8 s de silence = déconnexion. */
  private startTick() {
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      if (!this.conn?.open || this.peerGone) return;
      const now = Date.now();
      if (now - this.lastPing > 2000) { this.lastPing = now; this.send({ t: 'ping' }); }
      if (this.lastRx && now - this.lastRx > 8000) { try { this.conn.close(); } catch { /* déjà fermée */ } this.gone(); }
    }, 500);
  }

  send(m: NetMsg) { try { if (this.conn?.open) this.conn.send(m); } catch { /* connexion perdue */ } }

  reset() {
    if (this.conn?.open) this.send({ t: 'bye' });
    try { this.conn?.close(); } catch { /* déjà fermée */ }
    try { this.peer?.destroy(); } catch { /* déjà détruit */ }
    clearInterval(this.timer);
    this.role = 'off'; this.code = ''; this.localPid = 0; this.peerGone = false; this.desync = false; this.status = '';
    this.peer = null; this.conn = null; this.lastRx = 0; this.pending = [];
    this.onMsg = () => {}; this.onGone = () => {};
  }
}

export const net = new Net();

/** Empreinte d'un état de partie (comparée entre l'hôte et l'invité). */
export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
