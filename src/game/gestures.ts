// Souris et écran tactile, pareil dans toutes les scènes :
// clic ou toucher bref = action ; glisser = déplacer la caméra ; clic droit ou appui long = fiche ;
// molette ou pincement à deux doigts = zoom.
import type { Input, Scene } from 'phaser';

export interface GestureHandlers {
  /** Clic ou toucher bref, en coordonnées du monde (`touch` : au doigt). */
  tap: (wx: number, wy: number, touch: boolean) => void;
  /** Survol (souris) ou doigt posé. */
  hover?: (wx: number, wy: number) => void;
  /** Clic droit ou appui long : coordonnées du monde, puis de la page. */
  info?: (wx: number, wy: number, cx: number, cy: number) => void;
  /** Zoom : +1 plus près, −1 plus loin (pas de 0,1). */
  zoom?: (step: number) => void;
  /** La caméra a été déplacée à la main. */
  panned?: () => void;
}

const DRAG = 10, LONG = 550;

export function attachGestures(scene: Scene, h: GestureHandlers) {
  const cam = scene.cameras.main, input = scene.input;
  input.addPointer(1);
  input.mouse?.disableContextMenu();
  let down: { id: number; x: number; y: number; sx: number; sy: number; moved: boolean; t: number } | null = null;
  let longTimer: ReturnType<typeof setTimeout> | null = null, longDone = false, pinch = 0;
  const clearLong = () => { if (longTimer) { clearTimeout(longTimer); longTimer = null; } };
  // Doigts réellement posés, d'après le navigateur. Phaser peut croire qu'un doigt est encore posé
  // s'il a été levé au-dessus d'un écran (pause, rapport…) : chaque toucher devenait alors un zoom à deux doigts.
  let live = 0;
  const upd = (ev: TouchEvent) => { live = ev.touches.length; if (live < 2) pinch = 0; };
  const opts = { capture: true, passive: true } as const;
  for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(t, upd, opts);
  scene.events.once('shutdown', () => { for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) window.removeEventListener(t, upd, opts); });
  const touches = () => live >= 2 ? [input.pointer1, input.pointer2].filter(p => p?.isDown) : [];
  const blocked = () => !!document.querySelector('#ui .screen');

  input.on('pointerdown', (p: Input.Pointer) => {
    if (blocked()) return;
    if (p.rightButtonDown()) { const ev = p.event as MouseEvent; h.info?.(p.worldX, p.worldY, ev.clientX, ev.clientY); return; }
    const t = touches();
    if (t.length >= 2) { clearLong(); down = null; pinch = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y); return; }
    down = { id: p.id, x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY, moved: false, t: Date.now() };
    longDone = false;
    h.hover?.(p.worldX, p.worldY);
    if (p.wasTouch) {
      const wx = p.worldX, wy = p.worldY, ev = p.event as TouchEvent, tt = ev.touches?.[0];
      longTimer = setTimeout(() => { if (down && !down.moved) { longDone = true; h.info?.(wx, wy, tt?.clientX ?? p.x, tt?.clientY ?? p.y); } }, LONG);
    }
  });

  input.on('pointermove', (p: Input.Pointer) => {
    const t = touches();
    if (t.length >= 2 && pinch && h.zoom) {
      const d = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y);
      if (Math.abs(d - pinch) > 40) { h.zoom(d > pinch ? 1 : -1); pinch = d; }
      return;
    }
    if (down && p.id === down.id && p.isDown) {
      const dx = p.x - down.x, dy = p.y - down.y;
      if (!down.moved && Math.hypot(dx, dy) > DRAG) { down.moved = true; clearLong(); }
      if (down.moved) { cam.scrollX = down.sx - dx / cam.zoom; cam.scrollY = down.sy - dy / cam.zoom; h.panned?.(); return; }
    }
    if (!p.isDown || !p.wasTouch) h.hover?.(p.worldX, p.worldY);
  });

  input.on('pointerup', (p: Input.Pointer) => {
    clearLong();
    if (touches().length < 2) pinch = 0;
    const d = down; down = null;
    if (!d || p.id !== d.id || d.moved || longDone || blocked()) return;
    h.tap(p.worldX, p.worldY, p.wasTouch);
  });

  input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => h.zoom?.(dy > 0 ? -1 : 1));
}
